import type { LapSummary } from '../db/laps';
import { getLapById } from '../db/laps';
import type { CompletedLap } from './types';
import {
  buildSessionSummary,
  createLapSummaryCache,
  dedupeByLapNumber,
  parseMentionedLapNumbers,
} from './engineerSummary';

jest.mock('../db/laps', () => ({
  getLapById: jest.fn(),
}));

const mockedGetLapById = getLapById as jest.Mock;

function summary(overrides: Partial<LapSummary> = {}): LapSummary {
  return {
    id: 'lap-1',
    date: '2026-01-01T00:00:00.000Z',
    track: 0,
    timeMs: 90000,
    valid: true,
    sectorsMs: null,
    sessionUid: 's1',
    sessionType: 0,
    lapNumber: 1,
    ...overrides,
  };
}

function fullLap(overrides: Partial<CompletedLap> = {}): CompletedLap {
  return {
    id: 'lap-1',
    date: '2026-01-01T00:00:00.000Z',
    track: 0,
    timeMs: 90000,
    valid: true,
    sectorsMs: null,
    samples: [],
    sessionUid: 's1',
    sessionType: 0,
    lapNumber: 1,
    ...overrides,
  };
}

describe('parseMentionedLapNumbers', () => {
  it('picks up "vuelta N" and "lap N" in either language, ignoring everything else', () => {
    expect(parseMentionedLapNumbers('¿qué pasó en la vuelta 3?')).toEqual(new Set([3]));
    expect(parseMentionedLapNumbers('what happened on lap 12')).toEqual(new Set([12]));
    expect(parseMentionedLapNumbers('compare vuelta #2 and lap 7')).toEqual(new Set([2, 7]));
    expect(parseMentionedLapNumbers('how was my overall pace?')).toEqual(new Set());
  });
});

describe('dedupeByLapNumber', () => {
  it('keeps only the most recently saved record for a repeated lap number', () => {
    const older = summary({ id: 'a', lapNumber: 2, date: '2026-01-01T00:00:00.000Z' });
    const newer = summary({ id: 'b', lapNumber: 2, date: '2026-01-01T00:05:00.000Z' });
    const other = summary({ id: 'c', lapNumber: 1, date: '2026-01-01T00:00:00.000Z' });
    expect(dedupeByLapNumber([older, newer, other])).toEqual([other, newer]);
  });
});

describe('buildSessionSummary', () => {
  beforeEach(() => mockedGetLapById.mockReset());

  it('loads each lap one at a time, caches the result, and never calls getLapById again for it', async () => {
    mockedGetLapById.mockResolvedValue(fullLap());
    const cache = createLapSummaryCache();
    const laps = [summary()];

    const t = ((k: string) => k) as never;
    await buildSessionSummary(t, 0, 0, laps, null, null, new Set(), cache);
    expect(mockedGetLapById).toHaveBeenCalledTimes(1);

    await buildSessionSummary(t, 0, 0, laps, null, null, new Set(), cache);
    expect(mockedGetLapById).toHaveBeenCalledTimes(1); // second call served from cache
  });

  it('recomputes (and caches separately) when a lap moves from brief to detailed', async () => {
    mockedGetLapById.mockResolvedValue(fullLap());
    const cache = createLapSummaryCache();
    const laps = [summary()];
    const t = ((k: string) => k) as never;

    await buildSessionSummary(t, 0, 0, laps, null, null, new Set(), cache);
    expect(mockedGetLapById).toHaveBeenCalledTimes(1);

    await buildSessionSummary(t, 0, 0, laps, null, null, new Set([1]), cache);
    expect(mockedGetLapById).toHaveBeenCalledTimes(2);
  });
});
