// F1 25 UDP telemetry (2026 season pack format), 24 cars, little-endian, no padding.
// Session/Lap/Telemetry offsets are verified against the real game (ported from the
// working web prototype). Motion offsets are a best-effort starting point from the
// f1-packets reference source and MUST be confirmed against the real game: if
// MOTION_PACKET_SIZE doesn't match what the game actually sends, adjust it and the
// car-block layout below.
//
// Car Telemetry, Car Status and Car Damage's *new* fields (everything beyond what
// was already verified: speed/throttle/brake/gear/engineRpm, and
// fuelInTank/fuelRemainingLaps/tyresAgeLaps) come from the PyPI `f1-packets==2026.1.0`
// reference package (f1/packets.py), the same source the project's own planning
// doc names as source of truth — not independently confirmed against this
// project's real game capture yet, but cross-checked: every offset that reference
// gives for the fields we'd already verified (brake@+10, gear@+15, engineRpm@+16
// in Car Telemetry; fuelInTank@+5, fuelRemainingLaps@+13, tyresAgeLaps@+27 in Car
// Status) matches exactly, which is strong corroboration for the rest of each
// struct's layout. It also corrected CAR_STATUS_CAR_BLOCK_SIZE, which had been a
// guess (47); the reference puts it at 59.
//
// Tyre-indexed arrays (brakesTemperature, tyresSurfaceTemperature,
// tyresInnerTemperature, tyresPressure, tyresWear, tyresDamage) are always
// [rearLeft, rearRight, frontLeft, frontRight], per the reference's own Tyre enum.
//
// Live positions (LapData.car_position @+32), Participants and FinalClassification
// also come from the f1-packets 2026.1.0 reference, same caveat as above: not yet
// confirmed against a real game capture.
//
// Car Telemetry's surfaceType (per wheel, @+55) and the whole Motion Ex packet
// (wheelSlipRatio, used for lockup detection) are the same reference, same caveat,
// plus one more: the reference itself has no enum mapping surface type values to
// tarmac/grass/gravel/etc. — ON_TRACK_SURFACE_TYPES in telemetryStore.ts is a
// best guess from community F1 UDP docs, not this project's own source, and needs
// checking against the real game (e.g. driving onto grass and confirming which
// value appears) before trusting the "off track" banner it drives.

export const HEADER_SIZE = 29;
export const CARS = 24;

export const LAP_CAR_BLOCK_SIZE = 57;
export const TELEMETRY_CAR_BLOCK_SIZE = 59;
export const MOTION_CAR_BLOCK_SIZE = 54;
export const CAR_STATUS_CAR_BLOCK_SIZE = 59;
export const CAR_DAMAGE_CAR_BLOCK_SIZE = 46;
export const PARTICIPANTS_CAR_BLOCK_SIZE = 60;
export const FINAL_CLASSIFICATION_CAR_BLOCK_SIZE = 46;

export const LAP_PACKET_SIZE = HEADER_SIZE + CARS * LAP_CAR_BLOCK_SIZE + 2;
export const TELEMETRY_PACKET_SIZE = HEADER_SIZE + CARS * TELEMETRY_CAR_BLOCK_SIZE + 3;
export const MOTION_PACKET_SIZE = HEADER_SIZE + CARS * MOTION_CAR_BLOCK_SIZE;
export const CAR_STATUS_PACKET_SIZE = HEADER_SIZE + CARS * CAR_STATUS_CAR_BLOCK_SIZE;
export const CAR_DAMAGE_PACKET_SIZE = HEADER_SIZE + CARS * CAR_DAMAGE_CAR_BLOCK_SIZE;
export const PARTICIPANTS_PACKET_SIZE = HEADER_SIZE + 1 + CARS * PARTICIPANTS_CAR_BLOCK_SIZE;
export const FINAL_CLASSIFICATION_PACKET_SIZE = HEADER_SIZE + 1 + CARS * FINAL_CLASSIFICATION_CAR_BLOCK_SIZE;
// 4-byte ASCII event code + the largest event-details union member (SpeedTrap, 12 bytes).
export const EVENT_PACKET_SIZE = HEADER_SIZE + 4 + 12;

// Session packet body offsets (relative to HEADER_SIZE), per the f1-packets 2026.1.0
// reference (f1/packets.py). weather/trackTemperature/airTemperature/totalLaps/
// trackLength/pitSpeedLimit and the forecast come from that same reference, same
// caveat as the rest of this file: not yet confirmed against a real game capture.
const SESSION_WEATHER_OFFSET = 0;
const SESSION_TRACK_TEMPERATURE_OFFSET = 1;
const SESSION_AIR_TEMPERATURE_OFFSET = 2;
const SESSION_TOTAL_LAPS_OFFSET = 3;
const SESSION_TRACK_LENGTH_OFFSET = 4;
const SESSION_SESSION_TIME_LEFT_OFFSET = 9;
const SESSION_SESSION_DURATION_OFFSET = 11;
const SESSION_PIT_SPEED_LIMIT_OFFSET = 13;
const SESSION_NUM_MARSHAL_ZONES_OFFSET = 18;
const SESSION_MARSHAL_ZONES_OFFSET = 19;
const MARSHAL_ZONE_SIZE = 5; // zoneStart (f32) + zoneFlag (i8)
const MAX_MARSHAL_ZONES = 21;
// Offset of m_safetyCarStatus within the Session packet body: after
// m_numMarshalZones (1) + 21 MarshalZone entries (5 bytes each) following the 19
// bytes of fields before them.
const SESSION_SAFETY_CAR_STATUS_OFFSET = 124;
const SESSION_NUM_WEATHER_FORECAST_OFFSET = 126;
const SESSION_WEATHER_FORECAST_OFFSET = 127;
const WEATHER_FORECAST_SAMPLE_SIZE = 8;
const MAX_WEATHER_FORECAST_SAMPLES = 64;
// Covers every field this app reads, through the last weather forecast sample
// (body offset 127 + 64*8 = 639); the real packet is actually quite a bit larger
// (many more fields follow), but matchesExpectedSize only enforces a minimum here.
export const SESSION_PACKET_MIN_SIZE = HEADER_SIZE + 640;
// Motion Ex carries only the player's own car (no 24-car array): header + a fixed
// 244-byte body, per the f1-packets 2026.1.0 reference.
export const MOTION_EX_PACKET_SIZE = HEADER_SIZE + 244;
// Offset of wheel_slip_ratio within that body: after suspension_position/velocity/
// acceleration and wheel_speed (4 wheels x 4 bytes, x4 fields = 64 bytes).
const MOTION_EX_WHEEL_SLIP_RATIO_OFFSET = 64;

// Car Setup, Tyre Sets and Session History, per the f1-packets 2026.1.0 reference,
// same caveat as the rest of this file. Car Setup is a 24-car array, like Car
// Telemetry/Status/Damage; Tyre Sets and Session History each carry just ONE car
// (identified by their own carIdx byte), not a 24-car array — the game sends them
// per car the UI is currently viewing, which for this app is always the player's.
export const CAR_SETUP_CAR_BLOCK_SIZE = 50;
export const CAR_SETUP_PACKET_SIZE = HEADER_SIZE + CARS * CAR_SETUP_CAR_BLOCK_SIZE + 4; // + nextFrontWingValue

const TYRE_SET_SIZE = 10;
export const TYRE_SETS_COUNT = 20;
export const TYRE_SETS_PACKET_SIZE = HEADER_SIZE + 1 + TYRE_SETS_COUNT * TYRE_SET_SIZE + 1; // carIdx + 20 sets + fittedIdx

const LAP_HISTORY_SIZE = 14;
const LAP_HISTORY_COUNT = 100;
const TYRE_STINT_HISTORY_SIZE = 3;
export const TYRE_STINT_HISTORY_COUNT = 8;
// carIdx + numLaps + numTyreStints + 4 best-lap/sector lap-number bytes = 7 bytes
// before the (unparsed, kept local instead - see readSessionHistoryData) lap array.
const SESSION_HISTORY_HEADER_FIELDS_SIZE = 7;
const SESSION_HISTORY_LAP_ARRAY_SIZE = LAP_HISTORY_COUNT * LAP_HISTORY_SIZE;
export const SESSION_HISTORY_PACKET_SIZE =
  HEADER_SIZE + SESSION_HISTORY_HEADER_FIELDS_SIZE + SESSION_HISTORY_LAP_ARRAY_SIZE + TYRE_STINT_HISTORY_COUNT * TYRE_STINT_HISTORY_SIZE;

// Time Trial, Lobby Info, Lap Positions and Car Telemetry 2, per the f1-packets
// 2026.1.0 reference, same caveat as the rest of this file. Time Trial carries 3
// fixed data sets (not a 24-car array); Lobby Info and Lap Positions are each a
// single flat array (24 players, and 50 laps x 24 cars respectively); Car
// Telemetry 2 is a 24-car array of the 2026 active-aero/overtake fields that
// don't fit in the original (pre-2026) Car Telemetry packet.
const TIME_TRIAL_DATA_SET_SIZE = 25;
export const TIME_TRIAL_PACKET_SIZE = HEADER_SIZE + 3 * TIME_TRIAL_DATA_SET_SIZE;

export const LOBBY_PLAYER_BLOCK_SIZE = 43;
export const LOBBY_INFO_PACKET_SIZE = HEADER_SIZE + 1 + CARS * LOBBY_PLAYER_BLOCK_SIZE;

export const LAP_POSITIONS_MAX_LAPS = 50;
export const LAP_POSITIONS_PACKET_SIZE = HEADER_SIZE + 2 + LAP_POSITIONS_MAX_LAPS * CARS;

export const CAR_TELEMETRY_2_CAR_BLOCK_SIZE = 10;
export const CAR_TELEMETRY_2_PACKET_SIZE = HEADER_SIZE + CARS * CAR_TELEMETRY_2_CAR_BLOCK_SIZE;

export enum PacketId {
  Motion = 0,
  Session = 1,
  Lap = 2,
  Event = 3,
  Participants = 4,
  CarSetup = 5,
  CarTelemetry = 6,
  CarStatus = 7,
  FinalClassification = 8,
  LobbyInfo = 9,
  CarDamage = 10,
  SessionHistory = 11,
  TyreSets = 12,
  MotionEx = 13,
  TimeTrial = 14,
  LapPositions = 15,
  CarTelemetry2 = 16,
}

/** RL, RR, FL, FR — the game's own wheel order for every 4-wide array below. */
export type WheelValues = [number, number, number, number];

export interface PacketHeader {
  packetFormat: number;
  packetId: number;
  sessionUid: bigint;
  playerCarIndex: number;
}

/** One zone of the track with its own flag status, read from the Session packet. */
export interface MarshalZoneEntry {
  /** Fraction of the lap (0-1) where this zone starts. */
  zoneStart: number;
  /** -1 = unknown, 0 = none, 1 = green, 2 = blue, 3 = yellow, 4 = red. */
  zoneFlag: number;
}

/** One upcoming weather sample, read from the Session packet's forecast array. */
export interface WeatherForecastSample {
  sessionType: number;
  timeOffsetMin: number;
  weather: number;
  trackTemperature: number;
  airTemperature: number;
  rainPercentage: number;
}

export interface SessionPacket {
  track: number;
  sessionType: number;
  /** 0 = none, 1 = full safety car, 2 = virtual safety car, 3 = formation lap. */
  safetyCarStatus: number;
  /** 0 = clear, 1 = light cloud, 2 = overcast, 3 = light rain, 4 = heavy rain, 5 = storm. */
  weather: number;
  trackTemperature: number;
  airTemperature: number;
  totalLaps: number;
  /** Meters. */
  trackLength: number;
  /** km/h. */
  pitSpeedLimit: number;
  sessionTimeLeftS: number;
  sessionDurationS: number;
  marshalZones: MarshalZoneEntry[];
  weatherForecast: WeatherForecastSample[];
}

/** A session-wide race event worth surfacing to the engineer, parsed from the Event packet. */
export type EventPayload =
  | { kind: 'red-flag' }
  | { kind: 'chequered-flag' }
  | { kind: 'safety-car'; safetyCarType: number; eventType: number };

export interface LapData {
  lastLapTimeMs: number;
  currentLapTimeMs: number;
  sector1TimeMs: number;
  sector2TimeMs: number;
  lapDistance: number;
  currentLapNum: number;
  currentLapInvalid: boolean;
  /** 0 = none, 1 = pitting, 2 = in pit area. Confirmed against the real game (garage return). */
  pitStatus: number;
  /** 0 = in garage, 1 = flying lap, 2 = in lap, 3 = out lap, 4 = on track. 0, 1 and 3 confirmed against the real game. */
  driverStatus: number;
}

/** Current race standing for one car, read from the Lap packet. */
export interface LivePositionEntry {
  /** 1-based; 0 = not set yet. */
  position: number;
  /** Gap to the car ahead, in ms. 0 for the leader (no car ahead). */
  intervalMs: number;
  /** Gap to the race leader, in ms. 0 for the leader itself. */
  gapToLeaderMs: number;
}

export interface ParticipantData {
  aiControlled: boolean;
  teamId: number;
  raceNumber: number;
  name: string;
}

/** 0 = invalid, 1 = inactive, 2 = active, 3 = finished, 4 = DNF, 5 = DSQ, 6 = not classified, 7 = retired. */
export interface FinalClassificationEntry {
  position: number;
  points: number;
  numPitStops: number;
  resultStatus: number;
  bestLapTimeMs: number;
  totalRaceTimeS: number;
}

export interface CarTelemetryData {
  speed: number;
  throttle: number;
  steer: number;
  brake: number;
  clutch: number;
  gear: number;
  engineRpm: number;
  drs: boolean;
  revLightsPercent: number;
  brakesTemperature: WheelValues;
  tyresSurfaceTemperature: WheelValues;
  tyresInnerTemperature: WheelValues;
  engineTemperature: number;
  tyresPressure: WheelValues;
  /** Which surface each wheel is touching (0 = tarmac); used to detect leaving the track. */
  surfaceType: WheelValues;
  suggestedGear: number;
}

export interface MotionData {
  x: number;
  z: number;
}

export interface MotionExData {
  /** How fast each wheel is slipping relative to the car's speed; strongly negative under braking means that wheel is locked. */
  wheelSlipRatio: WheelValues;
}

export interface CarSetupData {
  frontWing: number;
  rearWing: number;
  onThrottle: number;
  offThrottle: number;
  frontCamber: number;
  rearCamber: number;
  frontToe: number;
  rearToe: number;
  frontSuspension: number;
  rearSuspension: number;
  frontAntiRollBar: number;
  rearAntiRollBar: number;
  frontSuspensionHeight: number;
  rearSuspensionHeight: number;
  brakePressure: number;
  brakeBias: number;
  engineBraking: number;
  /** PSI, RL/RR/FL/FR. */
  tyresPressure: WheelValues;
  ballast: number;
  /** kg. */
  fuelLoad: number;
}

/** One of a car's 20 available tyre sets, read from the Tyre Sets packet. */
export interface TyreSetEntry {
  actualCompound: number;
  visualCompound: number;
  /** 0-100, percentage worn. */
  wear: number;
  available: boolean;
  /** 0 = not recommended for this session, otherwise a session-type hint. */
  recommendedSession: number;
  /** Laps this set is expected to last. */
  lifeSpan: number;
  /** Laps left before it's unusable. */
  usableLife: number;
  /** Estimated lap time delta vs. the fastest available set, in ms. */
  lapDeltaTimeMs: number;
  fitted: boolean;
}

export interface TyreSetsData {
  carIndex: number;
  tyreSets: TyreSetEntry[];
  fittedIndex: number;
}

/** One stint of the session, read from the Session History packet's tyre stint array. */
export interface TyreStintEntry {
  /** Lap this stint ended on (or the current lap, while it's still ongoing). */
  endLap: number;
  actualCompound: number;
  visualCompound: number;
}

/**
 * One already-finished lap, read from the Session History packet's lap array.
 * Populated by the game shortly after each lap, independently of the Lap Data
 * packet's own `currentLapNum` transition — used as a backup for laps that
 * transition detection missed (the session's last lap, or a momentary 0 time).
 */
export interface LapHistoryEntry {
  lapTimeMs: number;
  sector1TimeMs: number;
  sector2TimeMs: number;
  sector3TimeMs: number;
  valid: boolean;
}

export interface SessionHistoryData {
  carIndex: number;
  numLaps: number;
  numTyreStints: number;
  bestLapTimeLapNum: number;
  tyreStints: TyreStintEntry[];
  lapHistory: LapHistoryEntry[];
}

/** One lobby player, read from the Lobby Info packet (only populated pre-race, in an online lobby). */
export interface LobbyPlayerEntry {
  aiControlled: boolean;
  name: string;
  carNumber: number;
  /** 0 = not ready, 1 = ready, 2 = spectating. */
  readyStatus: number;
}

export interface LobbyInfoPacket {
  players: LobbyPlayerEntry[];
}

/** The player's own race position on each lap covered by the Lap Positions packet. */
export interface LapPositionEntry {
  lap: number;
  position: number;
}

/** One of the three data sets in the Time Trial packet. */
export interface TimeTrialDataSet {
  carIndex: number;
  lapTimeMs: number;
  sector1TimeMs: number;
  sector2TimeMs: number;
  sector3TimeMs: number;
  valid: boolean;
}

export interface TimeTrialPacket {
  playerSessionBest: TimeTrialDataSet;
  personalBest: TimeTrialDataSet;
  rival: TimeTrialDataSet;
}

/** The 2026-specific active-aero and overtake ("push to pass") systems, per car. */
export interface CarTelemetry2Data {
  activeAeroMode: number;
  activeAeroAvailable: boolean;
  /** Distance in meters until active aero can next be toggled. */
  activeAeroActivationDistance: number;
  overtakeAvailable: boolean;
  overtakeActive: boolean;
  /** Distance in meters until overtake can next be activated. */
  overtakeActivationDistance: number;
  drivingWrongWay: boolean;
}

export interface CarStatusData {
  tractionControl: number;
  antiLockBrakes: boolean;
  fuelMix: number;
  frontBrakeBias: number;
  pitLimiterStatus: boolean;
  fuelInTank: number;
  fuelRemainingLaps: number;
  maxRpm: number;
  drsAllowed: boolean;
  actualTyreCompound: number;
  visualTyreCompound: number;
  tyresAgeLaps: number;
  vehicleFiaFlags: number;
  enginePowerIce: number;
  enginePowerMguk: number;
  ersStoreEnergy: number;
  ersDeployMode: number;
  ersHarvestedThisLapMguk: number;
  ersHarvestedThisLapMguh: number;
  ersDeployedThisLap: number;
}

export interface CarDamageData {
  tyresWear: WheelValues;
  tyresDamage: WheelValues;
  tyresBlisters: WheelValues;
  brakesDamage: WheelValues;
  frontLeftWingDamage: number;
  frontRightWingDamage: number;
  rearWingDamage: number;
  floorDamage: number;
  diffuserDamage: number;
  sidepodDamage: number;
  drsFault: boolean;
  ersFault: boolean;
  gearBoxDamage: number;
  engineDamage: number;
  engineBlown: boolean;
  engineSeized: boolean;
}

export function readHeader(buf: Uint8Array | Buffer): PacketHeader {
  const view = toDataView(buf);
  return {
    packetFormat: view.getUint16(0, true),
    packetId: view.getUint8(6),
    sessionUid: view.getBigUint64(7, true),
    playerCarIndex: view.getUint8(27),
  };
}

export function expectedSize(packetId: number): number | { min: number } | null {
  switch (packetId) {
    case PacketId.Motion:
      return MOTION_PACKET_SIZE;
    case PacketId.Session:
      return { min: SESSION_PACKET_MIN_SIZE };
    case PacketId.Lap:
      return LAP_PACKET_SIZE;
    case PacketId.CarTelemetry:
      return TELEMETRY_PACKET_SIZE;
    case PacketId.CarStatus:
      return CAR_STATUS_PACKET_SIZE;
    case PacketId.CarDamage:
      return CAR_DAMAGE_PACKET_SIZE;
    case PacketId.Event:
      return EVENT_PACKET_SIZE;
    case PacketId.Participants:
      return PARTICIPANTS_PACKET_SIZE;
    case PacketId.FinalClassification:
      return FINAL_CLASSIFICATION_PACKET_SIZE;
    case PacketId.MotionEx:
      return MOTION_EX_PACKET_SIZE;
    case PacketId.CarSetup:
      return CAR_SETUP_PACKET_SIZE;
    case PacketId.TyreSets:
      return TYRE_SETS_PACKET_SIZE;
    case PacketId.SessionHistory:
      return SESSION_HISTORY_PACKET_SIZE;
    case PacketId.LobbyInfo:
      return LOBBY_INFO_PACKET_SIZE;
    case PacketId.TimeTrial:
      return TIME_TRIAL_PACKET_SIZE;
    case PacketId.LapPositions:
      return LAP_POSITIONS_PACKET_SIZE;
    case PacketId.CarTelemetry2:
      return CAR_TELEMETRY_2_PACKET_SIZE;
    default:
      return null;
  }
}

export function matchesExpectedSize(packetId: number, length: number): boolean {
  const expected = expectedSize(packetId);
  if (expected === null) return true; // unknown/unused packet id, nothing to validate
  if (typeof expected === 'number') return length === expected;
  return length >= expected.min;
}

export function readSessionPacket(buf: Uint8Array | Buffer): SessionPacket {
  const view = toDataView(buf);

  const numMarshalZones = Math.min(view.getUint8(HEADER_SIZE + SESSION_NUM_MARSHAL_ZONES_OFFSET), MAX_MARSHAL_ZONES);
  const marshalZones: MarshalZoneEntry[] = [];
  for (let i = 0; i < numMarshalZones; i++) {
    const offset = HEADER_SIZE + SESSION_MARSHAL_ZONES_OFFSET + i * MARSHAL_ZONE_SIZE;
    marshalZones.push({ zoneStart: view.getFloat32(offset, true), zoneFlag: view.getInt8(offset + 4) });
  }

  const numWeatherForecastSamples = Math.min(
    view.getUint8(HEADER_SIZE + SESSION_NUM_WEATHER_FORECAST_OFFSET),
    MAX_WEATHER_FORECAST_SAMPLES
  );
  const weatherForecast: WeatherForecastSample[] = [];
  for (let i = 0; i < numWeatherForecastSamples; i++) {
    const offset = HEADER_SIZE + SESSION_WEATHER_FORECAST_OFFSET + i * WEATHER_FORECAST_SAMPLE_SIZE;
    weatherForecast.push({
      sessionType: view.getUint8(offset + 0),
      timeOffsetMin: view.getUint8(offset + 1),
      weather: view.getUint8(offset + 2),
      trackTemperature: view.getInt8(offset + 3),
      airTemperature: view.getInt8(offset + 5),
      rainPercentage: view.getUint8(offset + 7),
    });
  }

  return {
    // Same already-verified Session struct as track (one byte earlier in it).
    sessionType: view.getUint8(HEADER_SIZE + 6),
    track: view.getInt8(HEADER_SIZE + 7),
    safetyCarStatus: view.getUint8(HEADER_SIZE + SESSION_SAFETY_CAR_STATUS_OFFSET),
    weather: view.getUint8(HEADER_SIZE + SESSION_WEATHER_OFFSET),
    trackTemperature: view.getInt8(HEADER_SIZE + SESSION_TRACK_TEMPERATURE_OFFSET),
    airTemperature: view.getInt8(HEADER_SIZE + SESSION_AIR_TEMPERATURE_OFFSET),
    totalLaps: view.getUint8(HEADER_SIZE + SESSION_TOTAL_LAPS_OFFSET),
    trackLength: view.getUint16(HEADER_SIZE + SESSION_TRACK_LENGTH_OFFSET, true),
    pitSpeedLimit: view.getUint8(HEADER_SIZE + SESSION_PIT_SPEED_LIMIT_OFFSET),
    sessionTimeLeftS: view.getUint16(HEADER_SIZE + SESSION_SESSION_TIME_LEFT_OFFSET, true),
    sessionDurationS: view.getUint16(HEADER_SIZE + SESSION_SESSION_DURATION_OFFSET, true),
    marshalZones,
    weatherForecast,
  };
}

/** Reads the 4-char event code and, for the codes this app surfaces, its details. */
export function readEventPacket(buf: Uint8Array | Buffer): EventPayload | null {
  const view = toDataView(buf);
  const code = String.fromCharCode(
    view.getUint8(HEADER_SIZE),
    view.getUint8(HEADER_SIZE + 1),
    view.getUint8(HEADER_SIZE + 2),
    view.getUint8(HEADER_SIZE + 3)
  );
  const detailsOffset = HEADER_SIZE + 4;
  switch (code) {
    case 'RDFL':
      return { kind: 'red-flag' };
    case 'CHQF':
      return { kind: 'chequered-flag' };
    case 'SCAR':
      return {
        kind: 'safety-car',
        safetyCarType: view.getUint8(detailsOffset),
        eventType: view.getUint8(detailsOffset + 1),
      };
    default:
      return null;
  }
}

export function readLapData(buf: Uint8Array | Buffer, playerCarIndex: number): LapData {
  const view = toDataView(buf);
  const offset = HEADER_SIZE + playerCarIndex * LAP_CAR_BLOCK_SIZE;
  return {
    lastLapTimeMs: view.getUint32(offset + 0, true),
    currentLapTimeMs: view.getUint32(offset + 4, true),
    // Same already-verified Lap struct as lapDistance/currentLapNum/currentLapInvalid
    // below (all at their documented offsets in this exact block): each sector time
    // is a ms part plus a minutes part, combined here into one millisecond value.
    sector1TimeMs: view.getUint16(offset + 8, true) + view.getUint8(offset + 10) * 60000,
    sector2TimeMs: view.getUint16(offset + 11, true) + view.getUint8(offset + 13) * 60000,
    lapDistance: view.getFloat32(offset + 20, true),
    currentLapNum: view.getUint8(offset + 33),
    currentLapInvalid: view.getUint8(offset + 37) === 1,
    pitStatus: view.getUint8(offset + 34),
    driverStatus: view.getUint8(offset + 44),
  };
}

/** Current race standing for every car, indexed by car index. */
export function readAllCarPositions(buf: Uint8Array | Buffer): LivePositionEntry[] {
  const view = toDataView(buf);
  const entries: LivePositionEntry[] = [];
  for (let i = 0; i < CARS; i++) {
    const offset = HEADER_SIZE + i * LAP_CAR_BLOCK_SIZE;
    entries.push({
      position: view.getUint8(offset + 32),
      intervalMs: view.getUint16(offset + 14, true) + view.getUint8(offset + 16) * 60000,
      gapToLeaderMs: view.getUint16(offset + 17, true) + view.getUint8(offset + 19) * 60000,
    });
  }
  return entries;
}

export function readParticipantsPacket(buf: Uint8Array | Buffer): ParticipantData[] {
  const view = toDataView(buf);
  const participants: ParticipantData[] = [];
  for (let i = 0; i < CARS; i++) {
    const offset = HEADER_SIZE + 1 + i * PARTICIPANTS_CAR_BLOCK_SIZE;
    participants.push({
      aiControlled: view.getUint8(offset) === 1,
      teamId: view.getUint16(offset + 5, true),
      raceNumber: view.getUint8(offset + 8),
      name: readCString(view, offset + 10, 32),
    });
  }
  return participants;
}

export function readFinalClassificationPacket(buf: Uint8Array | Buffer): FinalClassificationEntry[] {
  const view = toDataView(buf);
  const entries: FinalClassificationEntry[] = [];
  for (let i = 0; i < CARS; i++) {
    const offset = HEADER_SIZE + 1 + i * FINAL_CLASSIFICATION_CAR_BLOCK_SIZE;
    entries.push({
      position: view.getUint8(offset),
      points: view.getUint8(offset + 3),
      numPitStops: view.getUint8(offset + 4),
      resultStatus: view.getUint8(offset + 5),
      bestLapTimeMs: view.getUint32(offset + 7, true),
      totalRaceTimeS: view.getFloat64(offset + 11, true),
    });
  }
  return entries;
}

export function readCarTelemetryData(buf: Uint8Array | Buffer, playerCarIndex: number): CarTelemetryData {
  const view = toDataView(buf);
  const offset = HEADER_SIZE + playerCarIndex * TELEMETRY_CAR_BLOCK_SIZE;
  return {
    speed: view.getUint16(offset + 0, true),
    throttle: view.getFloat32(offset + 2, true),
    steer: view.getFloat32(offset + 6, true),
    brake: view.getFloat32(offset + 10, true),
    clutch: view.getUint8(offset + 14),
    gear: view.getInt8(offset + 15),
    // Same well-known layout as speed/throttle/brake/gear above; not independently
    // re-confirmed against this project's real game capture, but it's the same stable
    // struct used across F1 20-25, unchanged where the rest of it is already verified.
    engineRpm: view.getUint16(offset + 16, true),
    drs: view.getUint8(offset + 18) === 1,
    revLightsPercent: view.getUint8(offset + 19),
    brakesTemperature: [
      view.getUint16(offset + 22, true),
      view.getUint16(offset + 24, true),
      view.getUint16(offset + 26, true),
      view.getUint16(offset + 28, true),
    ],
    tyresSurfaceTemperature: [
      view.getUint8(offset + 30),
      view.getUint8(offset + 31),
      view.getUint8(offset + 32),
      view.getUint8(offset + 33),
    ],
    tyresInnerTemperature: [
      view.getUint8(offset + 34),
      view.getUint8(offset + 35),
      view.getUint8(offset + 36),
      view.getUint8(offset + 37),
    ],
    engineTemperature: view.getUint8(offset + 38),
    tyresPressure: [
      view.getFloat32(offset + 39, true),
      view.getFloat32(offset + 43, true),
      view.getFloat32(offset + 47, true),
      view.getFloat32(offset + 51, true),
    ],
    surfaceType: [
      view.getUint8(offset + 55),
      view.getUint8(offset + 56),
      view.getUint8(offset + 57),
      view.getUint8(offset + 58),
    ],
    // Packet-level tail field (after all 24 car blocks), not part of this car's
    // own block; only meaningful for the player's own car.
    suggestedGear: view.getInt8(HEADER_SIZE + CARS * TELEMETRY_CAR_BLOCK_SIZE + 2),
  };
}

export function readMotionExData(buf: Uint8Array | Buffer): MotionExData {
  const view = toDataView(buf);
  const offset = HEADER_SIZE + MOTION_EX_WHEEL_SLIP_RATIO_OFFSET;
  return {
    wheelSlipRatio: [
      view.getFloat32(offset + 0, true),
      view.getFloat32(offset + 4, true),
      view.getFloat32(offset + 8, true),
      view.getFloat32(offset + 12, true),
    ],
  };
}

export function readCarSetupData(buf: Uint8Array | Buffer, playerCarIndex: number): CarSetupData {
  const view = toDataView(buf);
  const offset = HEADER_SIZE + playerCarIndex * CAR_SETUP_CAR_BLOCK_SIZE;
  return {
    frontWing: view.getUint8(offset + 0),
    rearWing: view.getUint8(offset + 1),
    onThrottle: view.getUint8(offset + 2),
    offThrottle: view.getUint8(offset + 3),
    frontCamber: view.getFloat32(offset + 4, true),
    rearCamber: view.getFloat32(offset + 8, true),
    frontToe: view.getFloat32(offset + 12, true),
    rearToe: view.getFloat32(offset + 16, true),
    frontSuspension: view.getUint8(offset + 20),
    rearSuspension: view.getUint8(offset + 21),
    frontAntiRollBar: view.getUint8(offset + 22),
    rearAntiRollBar: view.getUint8(offset + 23),
    frontSuspensionHeight: view.getUint8(offset + 24),
    rearSuspensionHeight: view.getUint8(offset + 25),
    brakePressure: view.getUint8(offset + 26),
    brakeBias: view.getUint8(offset + 27),
    engineBraking: view.getUint8(offset + 28),
    tyresPressure: [
      view.getFloat32(offset + 29, true),
      view.getFloat32(offset + 33, true),
      view.getFloat32(offset + 37, true),
      view.getFloat32(offset + 41, true),
    ],
    ballast: view.getUint8(offset + 45),
    fuelLoad: view.getFloat32(offset + 46, true),
  };
}

export function readTyreSetsData(buf: Uint8Array | Buffer): TyreSetsData {
  const view = toDataView(buf);
  const carIndex = view.getUint8(HEADER_SIZE);
  const tyreSets: TyreSetEntry[] = [];
  for (let i = 0; i < TYRE_SETS_COUNT; i++) {
    const offset = HEADER_SIZE + 1 + i * TYRE_SET_SIZE;
    tyreSets.push({
      actualCompound: view.getUint8(offset + 0),
      visualCompound: view.getUint8(offset + 1),
      wear: view.getUint8(offset + 2),
      available: view.getUint8(offset + 3) === 1,
      recommendedSession: view.getUint8(offset + 4),
      lifeSpan: view.getUint8(offset + 5),
      usableLife: view.getUint8(offset + 6),
      lapDeltaTimeMs: view.getInt16(offset + 7, true),
      fitted: view.getUint8(offset + 9) === 1,
    });
  }
  return {
    carIndex,
    tyreSets,
    fittedIndex: view.getUint8(HEADER_SIZE + 1 + TYRE_SETS_COUNT * TYRE_SET_SIZE),
  };
}

export function readSessionHistoryData(buf: Uint8Array | Buffer): SessionHistoryData {
  const view = toDataView(buf);
  const carIndex = view.getUint8(HEADER_SIZE);
  const numLaps = view.getUint8(HEADER_SIZE + 1);
  const numTyreStints = view.getUint8(HEADER_SIZE + 2);
  const lapArrayOffset = HEADER_SIZE + SESSION_HISTORY_HEADER_FIELDS_SIZE;
  const tyreStintsOffset = lapArrayOffset + SESSION_HISTORY_LAP_ARRAY_SIZE;
  const tyreStints: TyreStintEntry[] = [];
  for (let i = 0; i < Math.min(numTyreStints, TYRE_STINT_HISTORY_COUNT); i++) {
    const offset = tyreStintsOffset + i * TYRE_STINT_HISTORY_SIZE;
    tyreStints.push({
      endLap: view.getUint8(offset + 0),
      actualCompound: view.getUint8(offset + 1),
      visualCompound: view.getUint8(offset + 2),
    });
  }
  const lapHistory: LapHistoryEntry[] = [];
  for (let i = 0; i < Math.min(numLaps, LAP_HISTORY_COUNT); i++) {
    const offset = lapArrayOffset + i * LAP_HISTORY_SIZE;
    lapHistory.push({
      lapTimeMs: view.getUint32(offset + 0, true),
      sector1TimeMs: view.getUint16(offset + 4, true) + view.getUint8(offset + 6) * 60000,
      sector2TimeMs: view.getUint16(offset + 7, true) + view.getUint8(offset + 9) * 60000,
      sector3TimeMs: view.getUint16(offset + 10, true) + view.getUint8(offset + 12) * 60000,
      valid: (view.getUint8(offset + 13) & 0x01) !== 0,
    });
  }
  return {
    carIndex,
    numLaps,
    numTyreStints,
    bestLapTimeLapNum: view.getUint8(HEADER_SIZE + 3),
    tyreStints,
    lapHistory,
  };
}

export function readLobbyInfoPacket(buf: Uint8Array | Buffer): LobbyInfoPacket {
  const view = toDataView(buf);
  const numPlayers = Math.min(view.getUint8(HEADER_SIZE), CARS);
  const players: LobbyPlayerEntry[] = [];
  for (let i = 0; i < numPlayers; i++) {
    const offset = HEADER_SIZE + 1 + i * LOBBY_PLAYER_BLOCK_SIZE;
    players.push({
      aiControlled: view.getUint8(offset + 0) === 1,
      name: readCString(view, offset + 5, 32),
      carNumber: view.getUint8(offset + 37),
      readyStatus: view.getUint8(offset + 42),
    });
  }
  return { players };
}

/** Reads just the player's own position on each lap this packet covers. */
export function readLapPositionsData(buf: Uint8Array | Buffer, playerCarIndex: number): LapPositionEntry[] {
  const view = toDataView(buf);
  const numLaps = Math.min(view.getUint8(HEADER_SIZE), LAP_POSITIONS_MAX_LAPS);
  const lapStart = view.getUint8(HEADER_SIZE + 1);
  const arrayOffset = HEADER_SIZE + 2;
  const entries: LapPositionEntry[] = [];
  for (let i = 0; i < numLaps; i++) {
    const position = view.getUint8(arrayOffset + i * CARS + playerCarIndex);
    if (position > 0) entries.push({ lap: lapStart + i, position });
  }
  return entries;
}

function readTimeTrialDataSet(view: DataView, offset: number): TimeTrialDataSet {
  return {
    carIndex: view.getUint8(offset + 0),
    lapTimeMs: view.getUint32(offset + 3, true),
    sector1TimeMs: view.getUint32(offset + 7, true),
    sector2TimeMs: view.getUint32(offset + 11, true),
    sector3TimeMs: view.getUint32(offset + 15, true),
    valid: view.getUint8(offset + 24) === 1,
  };
}

export function readTimeTrialPacket(buf: Uint8Array | Buffer): TimeTrialPacket {
  const view = toDataView(buf);
  return {
    playerSessionBest: readTimeTrialDataSet(view, HEADER_SIZE),
    personalBest: readTimeTrialDataSet(view, HEADER_SIZE + TIME_TRIAL_DATA_SET_SIZE),
    rival: readTimeTrialDataSet(view, HEADER_SIZE + 2 * TIME_TRIAL_DATA_SET_SIZE),
  };
}

export function readCarTelemetry2Data(buf: Uint8Array | Buffer, playerCarIndex: number): CarTelemetry2Data {
  const view = toDataView(buf);
  const offset = HEADER_SIZE + playerCarIndex * CAR_TELEMETRY_2_CAR_BLOCK_SIZE;
  return {
    activeAeroMode: view.getUint8(offset + 0),
    activeAeroAvailable: view.getUint8(offset + 1) === 1,
    activeAeroActivationDistance: view.getUint16(offset + 2, true),
    overtakeAvailable: view.getUint8(offset + 4) === 1,
    overtakeActive: view.getUint8(offset + 5) === 1,
    overtakeActivationDistance: view.getUint16(offset + 6, true),
    drivingWrongWay: view.getUint8(offset + 9) === 1,
  };
}

export function readMotionData(buf: Uint8Array | Buffer, playerCarIndex: number): MotionData {
  const view = toDataView(buf);
  const offset = HEADER_SIZE + playerCarIndex * MOTION_CAR_BLOCK_SIZE;
  return {
    x: view.getFloat32(offset + 0, true),
    z: view.getFloat32(offset + 8, true),
  };
}

export function readCarStatusData(buf: Uint8Array | Buffer, playerCarIndex: number): CarStatusData {
  const view = toDataView(buf);
  const offset = HEADER_SIZE + playerCarIndex * CAR_STATUS_CAR_BLOCK_SIZE;
  return {
    tractionControl: view.getUint8(offset + 0),
    antiLockBrakes: view.getUint8(offset + 1) === 1,
    fuelMix: view.getUint8(offset + 2),
    frontBrakeBias: view.getUint8(offset + 3),
    pitLimiterStatus: view.getUint8(offset + 4) === 1,
    fuelInTank: view.getFloat32(offset + 5, true),
    fuelRemainingLaps: view.getFloat32(offset + 13, true),
    maxRpm: view.getUint16(offset + 17, true),
    drsAllowed: view.getUint8(offset + 22) === 1,
    actualTyreCompound: view.getUint8(offset + 25),
    visualTyreCompound: view.getUint8(offset + 26),
    tyresAgeLaps: view.getUint8(offset + 27),
    vehicleFiaFlags: view.getInt8(offset + 28),
    enginePowerIce: view.getFloat32(offset + 29, true),
    enginePowerMguk: view.getFloat32(offset + 33, true),
    ersStoreEnergy: view.getFloat32(offset + 37, true),
    ersDeployMode: view.getUint8(offset + 41),
    ersHarvestedThisLapMguk: view.getFloat32(offset + 42, true),
    ersHarvestedThisLapMguh: view.getFloat32(offset + 46, true),
    ersDeployedThisLap: view.getFloat32(offset + 54, true),
  };
}

export function readCarDamageData(buf: Uint8Array | Buffer, playerCarIndex: number): CarDamageData {
  const view = toDataView(buf);
  const offset = HEADER_SIZE + playerCarIndex * CAR_DAMAGE_CAR_BLOCK_SIZE;
  return {
    tyresWear: [
      view.getFloat32(offset + 0, true),
      view.getFloat32(offset + 4, true),
      view.getFloat32(offset + 8, true),
      view.getFloat32(offset + 12, true),
    ],
    tyresDamage: [view.getUint8(offset + 16), view.getUint8(offset + 17), view.getUint8(offset + 18), view.getUint8(offset + 19)],
    brakesDamage: [view.getUint8(offset + 20), view.getUint8(offset + 21), view.getUint8(offset + 22), view.getUint8(offset + 23)],
    tyresBlisters: [view.getUint8(offset + 24), view.getUint8(offset + 25), view.getUint8(offset + 26), view.getUint8(offset + 27)],
    frontLeftWingDamage: view.getUint8(offset + 28),
    frontRightWingDamage: view.getUint8(offset + 29),
    rearWingDamage: view.getUint8(offset + 30),
    floorDamage: view.getUint8(offset + 31),
    diffuserDamage: view.getUint8(offset + 32),
    sidepodDamage: view.getUint8(offset + 33),
    drsFault: view.getUint8(offset + 34) === 1,
    ersFault: view.getUint8(offset + 35) === 1,
    gearBoxDamage: view.getUint8(offset + 36),
    engineDamage: view.getUint8(offset + 37),
    engineBlown: view.getUint8(offset + 44) === 1,
    engineSeized: view.getUint8(offset + 45) === 1,
  };
}

function toDataView(buf: Uint8Array | Buffer): DataView {
  return new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
}

/** Reads a NUL-terminated, UTF-8 fixed-size char array (driver names). */
function readCString(view: DataView, offset: number, maxLen: number): string {
  const bytes: number[] = [];
  for (let i = 0; i < maxLen; i++) {
    const byte = view.getUint8(offset + i);
    if (byte === 0) break;
    bytes.push(byte);
  }
  return decodeUtf8(bytes);
}

function decodeUtf8(bytes: number[]): string {
  let result = '';
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i];
    if (b0 < 0x80) {
      result += String.fromCharCode(b0);
      i += 1;
    } else if ((b0 & 0xe0) === 0xc0 && i + 1 < bytes.length) {
      result += String.fromCharCode(((b0 & 0x1f) << 6) | (bytes[i + 1] & 0x3f));
      i += 2;
    } else if ((b0 & 0xf0) === 0xe0 && i + 2 < bytes.length) {
      result += String.fromCharCode(((b0 & 0x0f) << 12) | ((bytes[i + 1] & 0x3f) << 6) | (bytes[i + 2] & 0x3f));
      i += 3;
    } else {
      i += 1;
    }
  }
  return result;
}
