import type { TFunction } from 'i18next';
import type { LapSummary } from '../db/laps';
import { getLapById } from '../db/laps';
import { computeDeltaMs, computeWorseningSegments, type LiveSample } from './analysis';
import { formatLapTime, formatSectorTime } from './format';
import { getSessionCategoryLabel } from './sessionType';
import { getTrackName } from './tracks';
import type { CompletedLap } from './types';

/** Per-lap text built for the AI engineer's prompt, kept across questions in one
 * chat visit so a session with many laps isn't re-summarized from scratch every
 * time — a lap never changes once saved, so caching by its id is always safe. */
export interface LapSummaryCache {
  oneLiners: Map<string, string>;
  detailBlocks: Map<string, string>;
}

export function createLapSummaryCache(): LapSummaryCache {
  return { oneLiners: new Map(), detailBlocks: new Map() };
}

/** Lap numbers the question mentions by number, e.g. "vuelta 3" or "lap 3". */
export function parseMentionedLapNumbers(question: string): Set<number> {
  const numbers = new Set<number>();
  const pattern = /\b(?:vuelta|lap)\s*#?\s*(\d+)/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(question)) !== null) {
    numbers.add(parseInt(match[1], 10));
  }
  return numbers;
}

/** Keeps only the most recently saved lap for each lap number — a session can
 * have the same lap number twice (e.g. recovered from Session History after
 * already being detected normally), and only the latest record should count. */
export function dedupeByLapNumber(laps: LapSummary[]): LapSummary[] {
  const byNumber = new Map<number, LapSummary>();
  for (const lap of laps) {
    const existing = byNumber.get(lap.lapNumber);
    if (!existing || new Date(lap.date) >= new Date(existing.date)) {
      byNumber.set(lap.lapNumber, lap);
    }
  }
  return Array.from(byNumber.values()).sort((a, b) => a.lapNumber - b.lapNumber);
}

function liveSamplesOf(lap: CompletedLap, bestLap: CompletedLap | null): LiveSample[] {
  const bestSamples = bestLap?.samples ?? null;
  return lap.samples.map((sample) => ({ ...sample, deltaMs: computeDeltaMs(bestSamples, sample) }));
}

/** One line: lap number, time, valid/invalid, and the single biggest lost spot vs the track's best lap. */
function buildOneLiner(t: TFunction, lap: CompletedLap, bestLap: CompletedLap | null): string {
  const invalidTag = lap.valid ? '' : ` (${t('history.invalid')})`;
  const base = `${t('engineer.summary.lap', { number: lap.lapNumber })}: ${formatLapTime(lap.timeMs)}${invalidTag}`;
  if (!bestLap) return base;
  const worstSegment = computeWorseningSegments(liveSamplesOf(lap, bestLap))[0];
  if (!worstSegment) return base;
  return `${base} — ${t('engineer.summary.worseningSegments')}: ${worstSegment.fromD}-${worstSegment.toD}m`;
}

/** Full breakdown for one lap: sectors with their delta, total delta, and top worsening segments — vs the track's best valid lap/sectors. */
function buildDetailBlock(
  t: TFunction,
  lap: CompletedLap,
  bestLap: CompletedLap | null,
  bestSectors: [number, number, number] | null
): string {
  const lines: string[] = [];
  const invalidTag = lap.valid ? '' : ` (${t('history.invalid')})`;
  lines.push(`${t('engineer.summary.lap', { number: lap.lapNumber })}: ${formatLapTime(lap.timeMs)}${invalidTag}`);

  if (lap.sectorsMs) {
    const sectorLines = lap.sectorsMs.map((ms, i) => {
      const bestMs = bestSectors?.[i];
      const delta = bestMs !== undefined && bestMs !== null ? ms - bestMs : null;
      const deltaText = delta === null ? '' : ` (${delta <= 0 ? '-' : '+'}${(Math.abs(delta) / 1000).toFixed(3)}s)`;
      return `S${i + 1} ${formatSectorTime(ms)}${deltaText}`;
    });
    lines.push(`  ${t('engineer.summary.sectors')}: ${sectorLines.join(', ')}`);
  }

  if (bestLap) {
    const liveSamples = liveSamplesOf(lap, bestLap);
    const totalDeltaMs = liveSamples.length > 0 ? liveSamples[liveSamples.length - 1].deltaMs : null;
    if (totalDeltaMs !== null) {
      const sign = totalDeltaMs <= 0 ? '-' : '+';
      lines.push(`  ${t('engineer.summary.totalDelta')}: ${sign}${(Math.abs(totalDeltaMs) / 1000).toFixed(3)}s`);
    }
    const worseningSegments = computeWorseningSegments(liveSamples).slice(0, 3);
    if (worseningSegments.length > 0) {
      const segmentText = worseningSegments.map((s) => `${s.fromD}-${s.toD}m`).join(', ');
      lines.push(`  ${t('engineer.summary.worseningSegments')}: ${segmentText}`);
    }
  }

  return lines.join('\n');
}

/**
 * A compact, plain-text summary of a whole session's laps, for the AI race
 * engineer's prompt: one line per lap, with a full breakdown only for the laps
 * in `detailedLapNumbers`. Always compares against the track's best valid lap,
 * never the session's own. Loads each lap's samples one at a time (never all
 * at once) and reuses `cache` so repeat questions in the same chat don't redo
 * the same work for laps that haven't changed.
 */
export async function buildSessionSummary(
  t: TFunction,
  track: number,
  sessionType: number,
  sessionLaps: LapSummary[],
  bestLap: CompletedLap | null,
  bestSectors: [number, number, number] | null,
  detailedLapNumbers: Set<number>,
  cache: LapSummaryCache
): Promise<string> {
  const lines: string[] = [
    `${t('engineer.summary.track')}: ${getTrackName(t, track)}`,
    `${t('engineer.summary.sessionType')}: ${getSessionCategoryLabel(t, sessionType)}`,
  ];

  for (const summary of dedupeByLapNumber(sessionLaps)) {
    const wantsDetail = detailedLapNumbers.has(summary.lapNumber);
    const targetCache = wantsDetail ? cache.detailBlocks : cache.oneLiners;
    let text = targetCache.get(summary.id);
    if (text === undefined) {
      const fullLap = await getLapById(summary.id);
      if (!fullLap) continue;
      text = wantsDetail ? buildDetailBlock(t, fullLap, bestLap, bestSectors) : buildOneLiner(t, fullLap, bestLap);
      targetCache.set(summary.id, text);
    }
    lines.push(text);
  }

  return lines.join('\n');
}
