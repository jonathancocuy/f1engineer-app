import { saveLap } from '../db/laps';
import type { LapData, LapHistoryEntry } from '../telemetry/packets';
import { getSnapshot, ingestLap, ingestSessionHistory, resetSessionIfChanged, subscribe } from './telemetryStore';

jest.mock('../db/laps', () => ({
  saveLap: jest.fn().mockResolvedValue(undefined),
  getBestLap: jest.fn().mockResolvedValue(null),
}));
jest.mock('../sync/lapSync', () => ({
  syncAll: jest.fn().mockResolvedValue(undefined),
}));

const mockedSaveLap = saveLap as jest.Mock;

// getSnapshot() only reflects state once the store's publish timer has ticked
// (it publishes on an interval, decoupled from ingestion); start that timer
// under fake timers and advance it after each test's packets before asserting.
beforeAll(() => {
  jest.useFakeTimers();
  subscribe(() => {});
});

function flush() {
  jest.advanceTimersByTime(200);
}

function baseLap(overrides: Partial<LapData> = {}): LapData {
  return {
    lastLapTimeMs: 0,
    currentLapTimeMs: 0,
    sector1TimeMs: 0,
    sector2TimeMs: 0,
    lapDistance: 0,
    currentLapNum: 1,
    currentLapInvalid: false,
    pitStatus: 0,
    driverStatus: 1, // flying lap
    ...overrides,
  };
}

// Drives a full, "complete" lap 1 (enough 5 m-spaced samples starting near the
// line) without ever finishing it, so the store is left mid-lap-1, in progress.
function driveLap1() {
  for (let d = 0; d <= 110; d += 5) {
    ingestLap(baseLap({ currentLapNum: 1, currentLapTimeMs: d * 40, lapDistance: d }));
  }
}

let nextSessionUid = 1n;
function freshSession() {
  resetSessionIfChanged(nextSessionUid++);
}

beforeEach(() => {
  mockedSaveLap.mockClear();
});

describe('ingestLap — garage/pit gating (bug 4) and lapInProgress (bug 3)', () => {
  it('is not in progress before any on-track packet arrives', () => {
    freshSession();
    flush();
    expect(getSnapshot().lapInProgress).toBe(false);
  });

  it('starts a fresh lap once on track, then drops it without saving on garage return', () => {
    freshSession();
    driveLap1();
    flush();
    expect(getSnapshot().lapInProgress).toBe(true);
    expect(getSnapshot().currentSamples.length).toBeGreaterThan(0);

    // Returns to the garage mid-lap: discard immediately, don't save anything.
    ingestLap(baseLap({ currentLapNum: 1, driverStatus: 0, lapDistance: 115 }));
    flush();

    expect(getSnapshot().lapInProgress).toBe(false);
    expect(getSnapshot().currentSamples).toHaveLength(0);
    expect(mockedSaveLap).not.toHaveBeenCalled();
  });

  it('drops the in-progress lap when pitting even if driverStatus still reads as a flying lap', () => {
    freshSession();
    driveLap1();

    ingestLap(baseLap({ currentLapNum: 1, pitStatus: 2, driverStatus: 1, lapDistance: 115 }));
    flush();

    expect(getSnapshot().lapInProgress).toBe(false);
    expect(getSnapshot().currentSamples).toHaveLength(0);
  });

  it('resumes with a clean slate once back on track', () => {
    freshSession();
    driveLap1();
    ingestLap(baseLap({ currentLapNum: 1, driverStatus: 0, lapDistance: 115 })); // garage
    flush();
    expect(getSnapshot().lapInProgress).toBe(false);

    ingestLap(baseLap({ currentLapNum: 1, driverStatus: 1, lapDistance: 0 })); // back on track, flying lap
    flush();

    expect(getSnapshot().lapInProgress).toBe(true);
    expect(getSnapshot().currentSamples).toHaveLength(1);
  });

  it('does not start the map trace during the out-lap, only once the flying lap begins', () => {
    freshSession();
    // Out-lap: driverStatus 3, not a flying lap yet — should not accumulate samples.
    for (let d = 0; d <= 3000; d += 500) {
      ingestLap(baseLap({ currentLapNum: 4, driverStatus: 3, lapDistance: d }));
    }
    flush();
    expect(getSnapshot().lapInProgress).toBe(false);
    expect(getSnapshot().currentSamples).toHaveLength(0);

    // Crossing the line starts the flying lap: driverStatus flips to 1, distance resets near 0.
    ingestLap(baseLap({ currentLapNum: 4, driverStatus: 1, lapDistance: 4 }));
    flush();
    expect(getSnapshot().lapInProgress).toBe(true);
    expect(getSnapshot().currentSamples).toHaveLength(1);
    expect(getSnapshot().currentSamples[0].d).toBe(4);
  });

  it('shows the lap as invalid live, as soon as the game flags it, and clears it on the next lap', () => {
    freshSession();
    driveLap1();
    flush();
    expect(getSnapshot().currentLapInvalid).toBe(false);

    ingestLap(baseLap({ currentLapNum: 1, currentLapInvalid: true, lapDistance: 115 }));
    flush();
    expect(getSnapshot().currentLapInvalid).toBe(true);

    // A new lap number arriving (lap 1 -> 2) resets it for the fresh attempt.
    ingestLap(baseLap({ currentLapNum: 2, currentLapInvalid: false, lapDistance: 0 }));
    flush();
    expect(getSnapshot().currentLapInvalid).toBe(false);
  });

  it('does not keep calling resetCurrentLap on every packet while parked (no-op once already out of progress)', () => {
    freshSession();
    ingestLap(baseLap({ currentLapNum: 1, driverStatus: 0, lapDistance: 0 }));
    flush();
    const afterFirst = getSnapshot();
    ingestLap(baseLap({ currentLapNum: 1, driverStatus: 0, lapDistance: 0 }));
    flush();
    const afterSecond = getSnapshot();
    // Same object identity: the second call found nothing to change and didn't touch state.
    expect(afterSecond).toBe(afterFirst);
  });

  it('reports carStopped from pitStatus/driverStatus directly, even while lapInProgress is still true', () => {
    freshSession();
    driveLap1();
    flush();
    expect(getSnapshot().lapInProgress).toBe(true);
    expect(getSnapshot().carStopped).toBe(false);

    // Physically back in the pit area: pitStatus flips first. carStopped must
    // reflect that immediately, not wait for lapInProgress to catch up.
    ingestLap(baseLap({ currentLapNum: 1, pitStatus: 2, driverStatus: 1, lapDistance: 115 }));
    flush();
    expect(getSnapshot().carStopped).toBe(true);

    // Garage, via driverStatus alone, also counts as stopped.
    ingestLap(baseLap({ currentLapNum: 1, pitStatus: 0, driverStatus: 0, lapDistance: 115 }));
    flush();
    expect(getSnapshot().carStopped).toBe(true);

    // Back on a flying lap: no longer stopped.
    ingestLap(baseLap({ currentLapNum: 1, pitStatus: 0, driverStatus: 1, lapDistance: 0 }));
    flush();
    expect(getSnapshot().carStopped).toBe(false);
  });
});

describe('currentSessionUid', () => {
  it('publishes the session UID as soon as the session is detected, before any lap is completed', () => {
    resetSessionIfChanged(424242n);
    flush();
    expect(getSnapshot().currentSessionUid).toBe('424242');
  });
});

describe('Session History reconciliation (bug 1 — late/missing laps)', () => {
  function historyWithLap(lapNumber: number, entry: Partial<LapHistoryEntry>) {
    const lapHistory: LapHistoryEntry[] = [];
    for (let i = 0; i < lapNumber; i++) {
      lapHistory.push({ lapTimeMs: 0, sector1TimeMs: 0, sector2TimeMs: 0, sector3TimeMs: 0, valid: false, ...(i === lapNumber - 1 ? entry : {}) });
    }
    return lapHistory;
  }

  it('recovers a lap that never got a "next lap" transition (e.g. the session\'s last lap)', () => {
    freshSession();
    driveLap1(); // lap 1 in progress, never completes via ingestLap's own +1 detection
    flush();
    expect(getSnapshot().sessionLaps).toHaveLength(0);

    ingestSessionHistory(
      {
        carIndex: 0,
        numLaps: 1,
        numTyreStints: 0,
        bestLapTimeLapNum: 1,
        tyreStints: [],
        lapHistory: historyWithLap(1, { lapTimeMs: 83456, sector1TimeMs: 28000, sector2TimeMs: 27000, sector3TimeMs: 28456, valid: true }),
      },
      0
    );
    flush();

    const laps = getSnapshot().sessionLaps;
    expect(laps).toHaveLength(1);
    expect(laps[0]).toMatchObject({ lapNumber: 1, timeMs: 83456, valid: true, sectorsMs: [28000, 27000, 28456] });
  });

  it('does not duplicate a lap that was already recorded correctly', () => {
    freshSession();
    driveLap1();
    ingestLap(baseLap({ currentLapNum: 2, lastLapTimeMs: 90000 })); // normal completion of lap 1
    flush();
    expect(getSnapshot().sessionLaps).toHaveLength(1);

    ingestSessionHistory(
      {
        carIndex: 0,
        numLaps: 1,
        numTyreStints: 0,
        bestLapTimeLapNum: 1,
        tyreStints: [],
        lapHistory: historyWithLap(1, { lapTimeMs: 90000, sector1TimeMs: 30000, sector2TimeMs: 30000, sector3TimeMs: 30000, valid: true }),
      },
      0
    );
    flush();

    expect(getSnapshot().sessionLaps).toHaveLength(1); // still just one entry, not duplicated
  });

  it('ignores a lap that has not finished yet (lapTimeMs still 0)', () => {
    freshSession();
    driveLap1();

    ingestSessionHistory(
      { carIndex: 0, numLaps: 1, numTyreStints: 0, bestLapTimeLapNum: 0, tyreStints: [], lapHistory: historyWithLap(1, { lapTimeMs: 0 }) },
      0
    );
    flush();

    expect(getSnapshot().sessionLaps).toHaveLength(0);
  });

  it('ignores Session History for a different car', () => {
    freshSession();
    driveLap1();

    ingestSessionHistory(
      {
        carIndex: 3, // not the player
        numLaps: 1,
        numTyreStints: 0,
        bestLapTimeLapNum: 1,
        tyreStints: [],
        lapHistory: historyWithLap(1, { lapTimeMs: 83456, valid: true }),
      },
      0
    );
    flush();

    expect(getSnapshot().sessionLaps).toHaveLength(0);
  });
});
