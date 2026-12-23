import { useSyncExternalStore } from 'react';
import * as Crypto from 'expo-crypto';
import { getBestLap, lapExistsInSession, saveLap } from '../db/laps';
import { syncAll } from '../sync/lapSync';
import { computeDeltaMs, computeWorseningSegments, type LiveSample } from '../telemetry/analysis';
import { appendColoredPoint, buildColoredSegments, pointsToPath, type ColoredSegment } from '../telemetry/geometry';
import type {
  CarDamageData,
  CarSetupData,
  CarStatusData,
  CarTelemetry2Data,
  CarTelemetryData,
  EventPayload,
  FinalClassificationEntry,
  LapData,
  LapHistoryEntry,
  LapPositionEntry,
  LivePositionEntry,
  LobbyInfoPacket,
  LobbyPlayerEntry,
  MarshalZoneEntry,
  MotionData,
  MotionExData,
  ParticipantData,
  SessionHistoryData,
  SessionPacket,
  TimeTrialPacket,
  TyreSetEntry,
  TyreSetsData,
  TyreStintEntry,
  WeatherForecastSample,
  WheelValues,
} from '../telemetry/packets';
import { classifySector } from '../telemetry/sectors';
import type { CompletedLap, LapSample, SectorCategory, SessionLapSummary } from '../telemetry/types';

const SAMPLE_DISTANCE_M = 5;
const LAP_COMPLETE_MIN_SAMPLES = 20;
const LAP_COMPLETE_START_DISTANCE_M = 100;
const PUBLISH_INTERVAL_MS = 1000 / 18; // publish to React at ~18 Hz; ingestion itself is not throttled

// How often (in new samples, ~5 m apart) the "losing time" halo is recomputed.
// It's an O(lap length) scan, so it runs on a slower cadence than the colored
// path (appended in O(1) per new point) — a few samples of staleness on an
// already-approximate, trailing indicator isn't noticeable.
const HALO_RECOMPUTE_EVERY_SAMPLES = 10;

// How long a transient race event (red flag, safety car deployed...) stays on screen.
const FLAG_BANNER_DURATION_MS = 8000;

export type Warning =
  | { code: 'wrong-format' }
  | { code: 'size-mismatch'; packetId: number; size: number }
  | { code: 'db-save-failed' }
  | { code: 'no-relay-host' }
  | { code: 'relay-unreachable' };

export type FlagEvent =
  | { kind: 'red-flag' }
  | { kind: 'chequered-flag' }
  | { kind: 'safety-car-deployed' }
  | { kind: 'safety-car-ending' }
  | { kind: 'safety-car-ended' }
  | { kind: 'safety-car-resume' };

export interface LiveState {
  track: number;
  sessionType: number;
  /** 0 = none, 1 = full safety car, 2 = virtual safety car, 3 = formation lap. */
  safetyCarStatus: number;
  /** Current weather, track/air temperature, lap count, pit limit, flags by zone and upcoming forecast, for the Clima/Carrera screens. */
  weather: number;
  trackTemperature: number;
  airTemperature: number;
  totalLaps: number;
  trackLength: number;
  pitSpeedLimit: number;
  sessionTimeLeftS: number;
  sessionDurationS: number;
  marshalZones: MarshalZoneEntry[];
  weatherForecast: WeatherForecastSample[];
  /** Most recent red/chequered flag or safety car event, cleared automatically after a few seconds. */
  flagEvent: FlagEvent | null;
  warning: Warning | null;
  currentSamples: LiveSample[];
  // Derived from currentSamples, kept up to date here (not in a component) so it
  // can be updated incrementally as samples arrive instead of being rebuilt from
  // scratch on every redraw.
  coloredSegments: ColoredSegment[];
  worseningHaloPath: string;
  bestLap: CompletedLap | null;
  lastLapTimeMs: number;
  /** This session's completed laps so far, most recent first (reset on a new session). */
  sessionLaps: SessionLapSummary[];
  /**
   * True once a fresh timed lap has started on track; false in the garage or
   * pits. The lap timer and delta are only shown while this is true.
   */
  lapInProgress: boolean;
  /** True once the lap currently in progress has been invalidated by the game (e.g. a track-limits violation), so it shows live instead of only after the lap is saved. */
  currentLapInvalid: boolean;
  /** The current lap's sector 1/2 time, read live off the Lap Data packet: 0 until that sector is actually completed. Sector 3 has no such field — it's only known once the lap finishes. */
  currentSector1Ms: number;
  currentSector2Ms: number;
  /**
   * The game's own session UID (as a string), published as soon as a session is
   * detected — even before any lap of it has been completed and saved — so the
   * live screen's "Ask engineer" entry point always has a session to open.
   * '' before any session has been seen.
   */
  currentSessionUid: string;
  /**
   * True once the car is in the pits/pit area or the garage, read directly from
   * pitStatus/driverStatus rather than derived from lapInProgress: a lap can, in
   * some cases, still read as "in progress" for a moment after physically
   * returning to the pits, which lapInProgress alone would miss.
   */
  carStopped: boolean;
  /** Latest telemetry reading, for screens that show it directly (e.g. Telemetría). */
  telemetry: CarTelemetryData;
  /** Latest car status reading (fuel, tyre age, ERS...), for the Carro screen. */
  carStatus: CarStatusData | null;
  /** Latest car damage reading, for the Carro and Neumáticos screens. */
  carDamage: CarDamageData | null;
  /** Latest car setup (wings, diff, suspension, brakes, tyre pressures...), for the Setup screen. */
  carSetup: CarSetupData | null;
  /** The player's 20 available tyre sets, for the Setup screen. */
  tyreSets: TyreSetEntry[];
  /** This session's tyre stints so far (compound used, lap it ended on), for the Setup screen. */
  tyreStints: TyreStintEntry[];
  /** Connected players, for the Carrera screen's Lobby section; empty outside an online pre-race lobby. */
  lobbyPlayers: LobbyPlayerEntry[];
  /** The player's own position on each lap seen so far, for the Carrera screen. */
  lapPositions: LapPositionEntry[];
  /** Session best / personal best / rival lap, for the Análisis screen during a Time Trial session. */
  timeTrial: TimeTrialPacket | null;
  /** Active aero and overtake (2026-spec systems), for the Carro screen. */
  carTelemetry2: CarTelemetry2Data | null;
  /** True while the game reports the player going the wrong way around the track. */
  drivingWrongWay: boolean;
  /** This device's own car, as reported in every packet's header. */
  playerCarIndex: number;
  /** Grid info (driver names...) for every car, indexed by car index. */
  participants: ParticipantData[] | null;
  /** Current race standing for every car, indexed by car index. */
  livePositions: LivePositionEntry[] | null;
  /** Final results, indexed by car index, once the session has finished. */
  finalClassification: FinalClassificationEntry[] | null;
  /** True for a few seconds right after car damage jumps (a crash/impact), then cleared automatically. */
  crashWarning: boolean;
  /** True while enough wheels are off a recognized track surface (grass, gravel...); clears as soon as back on track. */
  offTrackWarning: boolean;
  /** True for a couple seconds right after a wheel locks up under braking, then cleared automatically. */
  wheelLockupWarning: boolean;
}

const INITIAL_TELEMETRY: CarTelemetryData = {
  speed: 0,
  throttle: 0,
  steer: 0,
  brake: 0,
  clutch: 0,
  gear: 0,
  engineRpm: 0,
  drs: false,
  revLightsPercent: 0,
  brakesTemperature: [0, 0, 0, 0],
  tyresSurfaceTemperature: [0, 0, 0, 0],
  tyresInnerTemperature: [0, 0, 0, 0],
  engineTemperature: 0,
  tyresPressure: [0, 0, 0, 0],
  surfaceType: [0, 0, 0, 0],
  suggestedGear: 0,
};

const initialState: LiveState = {
  track: -1,
  sessionType: 0,
  safetyCarStatus: 0,
  weather: 0,
  trackTemperature: 0,
  airTemperature: 0,
  totalLaps: 0,
  trackLength: 0,
  pitSpeedLimit: 0,
  sessionTimeLeftS: 0,
  sessionDurationS: 0,
  marshalZones: [],
  weatherForecast: [],
  flagEvent: null,
  warning: null,
  currentSamples: [],
  coloredSegments: [],
  worseningHaloPath: '',
  bestLap: null,
  lastLapTimeMs: 0,
  sessionLaps: [],
  lapInProgress: false,
  currentLapInvalid: false,
  currentSector1Ms: 0,
  currentSector2Ms: 0,
  currentSessionUid: '',
  carStopped: true,
  telemetry: INITIAL_TELEMETRY,
  carStatus: null,
  carDamage: null,
  carSetup: null,
  tyreSets: [],
  tyreStints: [],
  lobbyPlayers: [],
  lapPositions: [],
  timeTrial: null,
  carTelemetry2: null,
  drivingWrongWay: false,
  playerCarIndex: 0,
  participants: null,
  livePositions: null,
  finalClassification: null,
  crashWarning: false,
  offTrackWarning: false,
  wheelLockupWarning: false,
};

let state: LiveState = initialState;
let snapshot: LiveState = state;
let dirty = false;
let publishTimer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

let sessionUid: bigint | null = null;
let currentLapNum: number | null = null;
let currentLapInvalid = false;
let latestTelemetry: CarTelemetryData = INITIAL_TELEMETRY;
let latestMotion: MotionData = { x: 0, z: 0 };
let haloSamplesSinceRecompute = 0;

// Sector 1/2 of the lap in progress, captured just before each new lap resets
// them to 0, so finishLap can still read the lap that just ended.
let latestSector1Ms = 0;
let latestSector2Ms = 0;
// This session's best time per sector so far, and the previous lap's sector
// times, for classifying each new lap's sectors as best/good/bad.
let sectorBests: [number, number, number] = [Infinity, Infinity, Infinity];
let previousLapSectors: [number, number, number] | null = null;
let flagEventTimer: ReturnType<typeof setTimeout> | null = null;

// Serializes saveLap calls: two laps finishing close together (e.g. a very
// short lap, or a replayed/accelerated telemetry feed) must not run their
// `withExclusiveTransactionAsync` calls concurrently, or one can fail.
let saveQueue: Promise<void> = Promise.resolve();
function queueSaveLap(lap: CompletedLap): Promise<void> {
  const result = saveQueue.then(() => saveLap(lap)).then(() => {
    console.log(`[lap] saved to SQLite at ${Date.now()}: lap ${lap.lapNumber}, timeMs=${lap.timeMs}`);
    syncAll().catch(() => {}); // fire-and-forget; no-ops without a session or network
  });
  saveQueue = result.catch(() => {});
  return result;
}

// reconcileLapHistory's own comment promises it's a no-op once a lap is
// already saved, but state.sessionLaps resets on every app reload (it's just
// in-memory), so that in-memory check alone lets a reload re-"recover" an
// already-saved lap as a sample-less duplicate. Checking the DB too makes
// that promise hold across reloads, not just within one running session.
function queueSaveRecoveredLap(lap: CompletedLap): Promise<void> {
  const result = saveQueue
    .then(() => (lap.sessionUid ? lapExistsInSession(lap.sessionUid, lap.lapNumber, lap.track) : false))
    .then((exists) => {
      if (exists) {
        console.log(`[lap] recovery skipped at ${Date.now()}, already saved: lap ${lap.lapNumber}, track=${lap.track}`);
        return;
      }
      return saveLap(lap).then(() => {
        console.log(`[lap] saved to SQLite at ${Date.now()}: lap ${lap.lapNumber}, timeMs=${lap.timeMs}`);
        syncAll().catch(() => {});
      });
    });
  saveQueue = result.catch(() => {});
  return result;
}

let previousCarDamage: CarDamageData | null = null;
let crashWarningTimer: ReturnType<typeof setTimeout> | null = null;
let wheelLockupTimer: ReturnType<typeof setTimeout> | null = null;
// Percentage points a single damage part has to jump by, in one Car Damage
// reading, to count as a new impact rather than gradual wear.
const CRASH_DAMAGE_THRESHOLD = 3;

function hasNewCrashDamage(previous: CarDamageData, next: CarDamageData): boolean {
  const parts: [number, number][] = [
    [previous.frontLeftWingDamage, next.frontLeftWingDamage],
    [previous.frontRightWingDamage, next.frontRightWingDamage],
    [previous.rearWingDamage, next.rearWingDamage],
    [previous.floorDamage, next.floorDamage],
    [previous.diffuserDamage, next.diffuserDamage],
    [previous.sidepodDamage, next.sidepodDamage],
    [previous.gearBoxDamage, next.gearBoxDamage],
    [previous.engineDamage, next.engineDamage],
  ];
  return parts.some(([before, after]) => after - before >= CRASH_DAMAGE_THRESHOLD);
}

// Best guess at which surfaceType values are still "the track" (tarmac, kerbs, the
// pit apron, cobblestone sections) vs. off it (grass, gravel, sand...) — the
// f1-packets reference this project otherwise relies on has no enum for these
// values, so this list comes from community F1 UDP documentation, not a source
// this project has independently confirmed. Needs checking against the real game
// (drive onto grass, see which value actually shows up) before trusting it.
const ON_TRACK_SURFACE_TYPES = new Set([0, 1, 2, 9]); // Tarmac, Rumble strip, Concrete, Cobblestone
// How many of the 4 wheels have to be off a recognized track surface before this
// counts as "off track" rather than just clipping a kerb with one or two wheels.
const OFF_TRACK_MIN_WHEELS = 2;
// Wheel lockup: wheel_slip_ratio (Motion Ex) this negative while braking means
// that wheel is turning much slower than the car's actual speed, i.e. locked.
const WHEEL_LOCKUP_SLIP_THRESHOLD = -0.3;
const WHEEL_LOCKUP_BRAKING_THRESHOLD = 0.05;
const WHEEL_LOCKUP_BANNER_DURATION_MS = 2500;

function countOffTrackWheels(surfaceType: WheelValues): number {
  return surfaceType.filter((s) => !ON_TRACK_SURFACE_TYPES.has(s)).length;
}

function setState(partial: Partial<LiveState>) {
  state = { ...state, ...partial };
  dirty = true;
}

// Marks the current state dirty without replacing any field, for callers that
// mutated `state.currentSamples` in place (push/pop) to avoid an O(n) copy per packet.
function markDirty() {
  state = { ...state };
  dirty = true;
}

function warningsEqual(a: Warning | null, b: Warning | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if (a.code !== b.code) return false;
  if (a.code === 'size-mismatch' && b.code === 'size-mismatch') {
    return a.packetId === b.packetId && a.size === b.size;
  }
  return true;
}

function recomputeHaloPath(samples: LiveSample[]): string {
  const segments = computeWorseningSegments(samples);
  if (segments.length === 0) return '';
  const flagged = samples.filter((sample) => segments.some((segment) => sample.d >= segment.fromD && sample.d <= segment.toD));
  return pointsToPath(flagged);
}

// Resets the current lap's samples and everything derived from them (colored
// path, halo). `extra` lets callers fold in other fields changing at the same time.
function resetCurrentLap(extra?: Partial<LiveState>) {
  setState({
    currentSamples: [],
    coloredSegments: [],
    worseningHaloPath: '',
    currentLapInvalid: false,
    currentSector1Ms: 0,
    currentSector2Ms: 0,
    ...extra,
  });
  haloSamplesSinceRecompute = 0;
}

function ensurePublishing() {
  if (publishTimer) return;
  publishTimer = setInterval(() => {
    if (!dirty) return;
    dirty = false;
    snapshot = state;
    listeners.forEach((listener) => listener());
  }, PUBLISH_INTERVAL_MS);
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  ensurePublishing();
  return () => listeners.delete(listener);
}

export function getSnapshot(): LiveState {
  return snapshot;
}

// A no-op subscribe short-circuits useSyncExternalStore's re-render trigger:
// with no listener ever added, a store publish can't schedule a render for
// this component, no matter how often it fires.
function noopSubscribe(): () => void {
  return () => {};
}

/**
 * Same live snapshot as calling useSyncExternalStore(subscribe, getSnapshot)
 * directly, except while `active` is false the component stops re-rendering
 * on every publish tick (still ~18 Hz) and just keeps showing its last
 * snapshot. The "En vivo" pager keeps all 5 panels (plus 2 clones for the
 * infinite swipe) mounted at once so swiping is instant; without this, every
 * one of those 7 — including two separate SVG track maps — was re-rendering
 * live on every tick regardless of which page was actually on screen, which
 * was the real cause of the real game's full telemetry load pegging the
 * tablet's CPU (switching transports, or throttling ingestion, didn't touch
 * this — the cost was in rendering, not receiving).
 */
export function useLiveSnapshot(active: boolean): LiveState {
  return useSyncExternalStore(active ? subscribe : noopSubscribe, getSnapshot);
}

/** Whether a track session is currently detected, for the live screen's own empty state — a plain boolean, so unlike useLiveSnapshot it doesn't re-render on the ~18 Hz publish tick unless this actually flips. */
export function useHasLiveSession(): boolean {
  return useSyncExternalStore(subscribe, () => snapshot.track !== -1);
}

let engineerAvailability: { carStopped: boolean; sessionUid: string } = { carStopped: true, sessionUid: '' };

/**
 * Just the two fields the live screen's "Ask engineer" button needs, as a
 * stable object that only changes identity when one of them actually does —
 * unlike useLiveSnapshot, this never re-renders on the ~18 Hz publish tick for
 * every other field (telemetry, samples...) that this button doesn't care about.
 */
export function useEngineerAvailability(): { carStopped: boolean; sessionUid: string } {
  return useSyncExternalStore(subscribe, () => {
    if (engineerAvailability.carStopped !== snapshot.carStopped || engineerAvailability.sessionUid !== snapshot.currentSessionUid) {
      engineerAvailability = { carStopped: snapshot.carStopped, sessionUid: snapshot.currentSessionUid };
    }
    return engineerAvailability;
  });
}

export function setWarning(warning: Warning | null) {
  if (warningsEqual(state.warning, warning)) return;
  setState({ warning });
}

export function ingestSession(session: SessionPacket) {
  setState({
    sessionType: session.sessionType,
    safetyCarStatus: session.safetyCarStatus,
    weather: session.weather,
    trackTemperature: session.trackTemperature,
    airTemperature: session.airTemperature,
    totalLaps: session.totalLaps,
    trackLength: session.trackLength,
    pitSpeedLimit: session.pitSpeedLimit,
    sessionTimeLeftS: session.sessionTimeLeftS,
    sessionDurationS: session.sessionDurationS,
    marshalZones: session.marshalZones,
    weatherForecast: session.weatherForecast,
  });
  if (session.track === state.track) return;
  resetCurrentLap({ track: session.track });
  getBestLap(session.track)
    .then((bestLap) => setState({ bestLap }))
    .catch(() => setState({ bestLap: null }));
}

export function ingestEvent(event: EventPayload) {
  const kind: FlagEvent['kind'] = (() => {
    if (event.kind === 'red-flag') return 'red-flag';
    if (event.kind === 'chequered-flag') return 'chequered-flag';
    // eventType: 0 = deployed, 1 = returning, 2 = returned, 3 = resume race.
    if (event.eventType === 1) return 'safety-car-ending';
    if (event.eventType === 2) return 'safety-car-ended';
    if (event.eventType === 3) return 'safety-car-resume';
    return 'safety-car-deployed';
  })();

  if (flagEventTimer) clearTimeout(flagEventTimer);
  setState({ flagEvent: { kind } });
  flagEventTimer = setTimeout(() => setState({ flagEvent: null }), FLAG_BANNER_DURATION_MS);
}

export function ingestTelemetry(data: CarTelemetryData) {
  latestTelemetry = data;
  setState({ telemetry: data, offTrackWarning: countOffTrackWheels(data.surfaceType) >= OFF_TRACK_MIN_WHEELS });
}

export function ingestMotion(data: MotionData) {
  latestMotion = data;
}

export function ingestMotionEx(data: MotionExData) {
  const locked =
    latestTelemetry.brake > WHEEL_LOCKUP_BRAKING_THRESHOLD &&
    data.wheelSlipRatio.some((ratio) => ratio <= WHEEL_LOCKUP_SLIP_THRESHOLD);
  if (!locked) return;
  if (wheelLockupTimer) clearTimeout(wheelLockupTimer);
  setState({ wheelLockupWarning: true });
  wheelLockupTimer = setTimeout(() => setState({ wheelLockupWarning: false }), WHEEL_LOCKUP_BANNER_DURATION_MS);
}

export function ingestCarStatus(data: CarStatusData) {
  setState({ carStatus: data });
}

export function ingestCarDamage(data: CarDamageData) {
  if (previousCarDamage && hasNewCrashDamage(previousCarDamage, data)) {
    if (crashWarningTimer) clearTimeout(crashWarningTimer);
    setState({ crashWarning: true });
    crashWarningTimer = setTimeout(() => setState({ crashWarning: false }), FLAG_BANNER_DURATION_MS);
  }
  previousCarDamage = data;
  setState({ carDamage: data });
}

export function ingestCarSetup(data: CarSetupData) {
  setState({ carSetup: data });
}

export function ingestTyreSets(data: TyreSetsData, playerCarIndex: number) {
  // The game sends Tyre Sets for whichever car the UI is viewing; only the
  // player's own car is relevant here.
  if (data.carIndex !== playerCarIndex) return;
  setState({ tyreSets: data.tyreSets });
}

export function ingestSessionHistory(data: SessionHistoryData, playerCarIndex: number) {
  if (data.carIndex !== playerCarIndex) return;
  setState({ tyreStints: data.tyreStints });
  reconcileLapHistory(data.lapHistory);
}

/**
 * Session History reports each finished lap independently of the Lap Data
 * packet's own `currentLapNum` transition that `ingestLap` relies on. Used as
 * a backup for laps that transition missed entirely — most importantly the
 * session's very last lap, which has no "next lap" packet to detect it with —
 * or recorded with a momentarily-stale `lastLapTimeMs` of 0. A no-op once a
 * lap is already correctly in `sessionLaps`, so it's safe to call every time
 * Session History arrives (about once a second).
 */
function reconcileLapHistory(lapHistory: LapHistoryEntry[]) {
  for (let i = 0; i < lapHistory.length; i++) {
    const lapNumber = i + 1;
    const entry = lapHistory[i];
    if (entry.lapTimeMs <= 0) continue; // not finished yet, nothing to recover

    const existing = state.sessionLaps.find((lap) => lap.lapNumber === lapNumber);
    if (existing && existing.timeMs > 0) continue; // already recorded correctly

    console.log(`[lap] recovered from Session History at ${Date.now()}: lap ${lapNumber}, timeMs=${entry.lapTimeMs}`);
    const sectorsMs: [number, number, number] = [entry.sector1TimeMs, entry.sector2TimeMs, entry.sector3TimeMs];
    const sectorCategories = sectorsMs.map((sectorMs, idx) =>
      classifySector(sectorMs, sectorBests[idx], previousLapSectors ? previousLapSectors[idx] : null)
    ) as [SectorCategory, SectorCategory, SectorCategory];
    sectorBests = [
      Math.min(sectorBests[0], sectorsMs[0]),
      Math.min(sectorBests[1], sectorsMs[1]),
      Math.min(sectorBests[2], sectorsMs[2]),
    ];
    previousLapSectors = sectorsMs;

    const summary: SessionLapSummary = { lapNumber, timeMs: entry.lapTimeMs, valid: entry.valid, sectorsMs, sectorCategories };
    setState({
      sessionLaps: existing
        ? state.sessionLaps.map((lap) => (lap.lapNumber === lapNumber ? summary : lap))
        : [summary, ...state.sessionLaps],
    });

    const completedLap: CompletedLap = {
      id: Crypto.randomUUID(),
      date: new Date().toISOString(),
      track: state.track,
      timeMs: entry.lapTimeMs,
      valid: entry.valid,
      sectorsMs,
      samples: [], // no live trace: recovered from Session History, not the live packet stream
      sessionUid: sessionUid !== null ? sessionUid.toString() : '',
      sessionType: state.sessionType,
      lapNumber,
    };
    queueSaveRecoveredLap(completedLap).catch(() => setWarning({ code: 'db-save-failed' }));
  }
}

export function ingestLobbyInfo(data: LobbyInfoPacket) {
  setState({ lobbyPlayers: data.players });
}

export function ingestLapPositionsHistory(entries: LapPositionEntry[]) {
  setState({ lapPositions: entries });
}

export function ingestTimeTrial(data: TimeTrialPacket) {
  setState({ timeTrial: data });
}

export function ingestCarTelemetry2(data: CarTelemetry2Data) {
  setState({ carTelemetry2: data, drivingWrongWay: data.drivingWrongWay });
}

export function ingestPlayerCarIndex(index: number) {
  if (index === state.playerCarIndex) return;
  setState({ playerCarIndex: index });
}

export function ingestParticipants(participants: ParticipantData[]) {
  setState({ participants });
}

export function ingestLapPositions(positions: LivePositionEntry[]) {
  setState({ livePositions: positions });
}

export function ingestFinalClassification(entries: FinalClassificationEntry[]) {
  setState({ finalClassification: entries });
}

export function resetSessionIfChanged(uid: bigint) {
  if (sessionUid === uid) return;
  sessionUid = uid;
  currentLapNum = null;
  currentLapInvalid = false;
  latestSector1Ms = 0;
  latestSector2Ms = 0;
  sectorBests = [Infinity, Infinity, Infinity];
  previousLapSectors = null;
  if (flagEventTimer) clearTimeout(flagEventTimer);
  flagEventTimer = null;
  previousCarDamage = null;
  if (crashWarningTimer) clearTimeout(crashWarningTimer);
  crashWarningTimer = null;
  if (wheelLockupTimer) clearTimeout(wheelLockupTimer);
  wheelLockupTimer = null;
  resetCurrentLap({
    lastLapTimeMs: 0,
    sessionLaps: [],
    lapInProgress: false,
    currentSessionUid: uid.toString(),
    flagEvent: null,
    safetyCarStatus: 0,
    participants: null,
    livePositions: null,
    finalClassification: null,
    crashWarning: false,
    offTrackWarning: false,
    wheelLockupWarning: false,
    tyreSets: [],
    tyreStints: [],
    lobbyPlayers: [],
    lapPositions: [],
    timeTrial: null,
    drivingWrongWay: false,
  });
}

// Diagnostics only (bug 1 investigation): logs pitStatus/driverStatus only when
// either changes, so we can see from real telemetry whether these fields read
// sensibly (e.g. 4 while driving, 0/2 in the pits) or flicker mid-lap — their
// byte offsets are a best guess, not yet confirmed against the real game.
let lastLoggedPitStatus: number | null = null;
let lastLoggedDriverStatus: number | null = null;

export function ingestLap(lap: LapData) {
  if (lap.pitStatus !== lastLoggedPitStatus || lap.driverStatus !== lastLoggedDriverStatus) {
    console.log(
      `[lap] status changed at ${Date.now()}: pitStatus ${lastLoggedPitStatus} -> ${lap.pitStatus}, driverStatus ${lastLoggedDriverStatus} -> ${lap.driverStatus}, lapDistance=${Math.round(lap.lapDistance)}`
    );
    lastLoggedPitStatus = lap.pitStatus;
    lastLoggedDriverStatus = lap.driverStatus;
  }

  if (currentLapNum !== null && lap.currentLapNum === currentLapNum + 1) {
    console.log(`[lap] line crossed at ${Date.now()}: lap ${currentLapNum} -> ${lap.currentLapNum}, lastLapTimeMs=${lap.lastLapTimeMs}`);
    finishLap(lap.lastLapTimeMs, latestSector1Ms, latestSector2Ms);
  } else if (currentLapNum !== null && lap.currentLapNum !== currentLapNum) {
    resetCurrentLap();
    currentLapInvalid = false;
  }
  currentLapNum = lap.currentLapNum;
  currentLapInvalid = lap.currentLapInvalid;
  if (lap.currentLapInvalid !== state.currentLapInvalid) {
    setState({ currentLapInvalid: lap.currentLapInvalid });
  }
  latestSector1Ms = lap.sector1TimeMs;
  latestSector2Ms = lap.sector2TimeMs;
  if (latestSector1Ms !== state.currentSector1Ms || latestSector2Ms !== state.currentSector2Ms) {
    setState({ currentSector1Ms: latestSector1Ms, currentSector2Ms: latestSector2Ms });
  }

  // Read directly off pitStatus/driverStatus (not derived from lapInProgress
  // below): returning to the pits can leave lapInProgress reading true for a
  // moment, which would hide the live "Ask engineer" entry point exactly when
  // it's safe to use it.
  const carStopped = lap.pitStatus !== 0 || lap.driverStatus === 0;
  if (carStopped !== state.carStopped) {
    setState({ carStopped });
  }

  // Only a genuine flying lap counts as "a lap in progress" here: the garage,
  // the pits, the out-lap and the in-lap are all excluded, so the map's
  // current-lap trace (and the timer/delta tied to the same samples) start
  // exactly at the start/finish line instead of partway through the out-lap.
  const onTrack = lap.driverStatus === 1 && lap.pitStatus === 0;
  if (!onTrack) {
    if (state.lapInProgress || state.currentSamples.length > 0) {
      resetCurrentLap({ lapInProgress: false });
    }
    return;
  }
  if (!state.lapInProgress) {
    resetCurrentLap({ lapInProgress: true }); // fresh attempt, clean slate
  }

  if (lap.lapDistance < 0) return;
  const point: LapSample = {
    d: Math.round(lap.lapDistance),
    x: latestMotion.x,
    z: latestMotion.z,
    timeMs: lap.currentLapTimeMs,
    speed: latestTelemetry.speed,
    throttle: latestTelemetry.throttle,
    brake: latestTelemetry.brake,
    gear: latestTelemetry.gear,
  };

  // Mutate the samples array (and the derived colored path) in place, and only
  // touch React when something actually changes, instead of copying the whole
  // (growing) array on every single packet — most packets arrive between two
  // 5 m samples and add nothing.
  const samples = state.currentSamples;
  let rewound = false;
  while (samples.length && samples[samples.length - 1].d > point.d) {
    samples.pop();
    rewound = true;
  }
  if (rewound) {
    // Rare (flashback/restart): cheaper to rebuild the derived map state from
    // scratch than to patch the colored path and halo incrementally.
    state.coloredSegments = buildColoredSegments(samples);
    state.worseningHaloPath = recomputeHaloPath(samples);
    haloSamplesSinceRecompute = 0;
  }

  const last = samples[samples.length - 1];
  let added = false;
  if (!last || point.d - last.d >= SAMPLE_DISTANCE_M) {
    const sample: LiveSample = { ...point, deltaMs: computeDeltaMs(state.bestLap?.samples ?? null, point) };
    samples.push(sample);
    appendColoredPoint(state.coloredSegments, { x: sample.x, z: sample.z }, sample.throttle, sample.brake);
    haloSamplesSinceRecompute += 1;
    if (haloSamplesSinceRecompute >= HALO_RECOMPUTE_EVERY_SAMPLES) {
      state.worseningHaloPath = recomputeHaloPath(samples);
      haloSamplesSinceRecompute = 0;
    }
    added = true;
  }

  if (rewound || added) markDirty();
}

function finishLap(timeMs: number, sector1Ms: number, sector2Ms: number) {
  const samples = state.currentSamples;
  const complete = samples.length > LAP_COMPLETE_MIN_SAMPLES && samples[0].d < LAP_COMPLETE_START_DISTANCE_M;
  setState({ lastLapTimeMs: timeMs });

  if (!complete || timeMs <= 0) {
    console.log(
      `[lap] NOT added to table at ${Date.now()}: complete=${complete}, timeMs=${timeMs}, samples=${samples.length}, firstSampleD=${samples[0]?.d}`
    );
  }

  if (complete && timeMs > 0) {
    const sectorsMs: [number, number, number] = [sector1Ms, sector2Ms, Math.max(0, timeMs - sector1Ms - sector2Ms)];
    const sectorCategories = sectorsMs.map((sectorMs, i) =>
      classifySector(sectorMs, sectorBests[i], previousLapSectors ? previousLapSectors[i] : null)
    ) as [SectorCategory, SectorCategory, SectorCategory];
    sectorBests = [
      Math.min(sectorBests[0], sectorsMs[0]),
      Math.min(sectorBests[1], sectorsMs[1]),
      Math.min(sectorBests[2], sectorsMs[2]),
    ];
    previousLapSectors = sectorsMs;

    const summary: SessionLapSummary = { lapNumber: currentLapNum ?? 0, timeMs, valid: !currentLapInvalid, sectorsMs, sectorCategories };
    setState({ sessionLaps: [summary, ...state.sessionLaps] });
    console.log(`[lap] table refreshed at ${Date.now()}: lap ${summary.lapNumber}, timeMs=${timeMs}, sectors=${sectorsMs.join(',')}`);

    const completedLap: CompletedLap = {
      id: Crypto.randomUUID(),
      date: new Date().toISOString(),
      track: state.track,
      timeMs,
      valid: !currentLapInvalid,
      sectorsMs,
      samples: samples.map(({ deltaMs: _deltaMs, ...sample }) => sample),
      sessionUid: sessionUid !== null ? sessionUid.toString() : '',
      sessionType: state.sessionType,
      lapNumber: currentLapNum ?? 0,
    };
    queueSaveLap(completedLap)
      .then(() => {
        if (!completedLap.valid) return;
        if (state.bestLap && state.bestLap.timeMs <= completedLap.timeMs) return;
        setState({ bestLap: completedLap });
      })
      .catch(() => setWarning({ code: 'db-save-failed' }));
  }

  resetCurrentLap();
}
