import { getTarget } from '../calibration/targets.js';
import { summarizeSession } from './metrics.js';

// Personal bests: the best that has been done in each game on each target, on
// this device. Worked out from the saved sessions every time, never stored, so
// deleting a session takes its record with it.
//
// What counts as "best" depends on the game:
// - 301 and Clear the stall: finishing in the fewest hits. An unfinished game
//   sets no record.
// - Called shot: the shortest average time from one call being hit to the
//   next, with at least 5 calls hit.
// - Every other game (Bullseye, Ring hunt, Free aim): the highest share of the
//   points on offer, with at least 5 hits. A share and not a total, so a long
//   session does not beat a good one. Ring hunt is one record whichever ring
//   was picked.
//
// Simulated sessions set no records. In a session with two players each
// player's part counts by itself, and the record remembers whose it was.
//
// UNVERIFIED: a record rests on what the camera saw. A flash it missed is not
// a shot, so "finished in 14 shots" means 14 shots the app counted.

export const MIN_HITS_FOR_BEST = 5;
export const MIN_CALLS_FOR_BEST = 5;

/**
 * What one player did in a session, as something that can be compared with
 * other sessions of the same game, or null when it sets no record.
 * @param {{ hits: number, accuracyPct: number | null, onGoal: number | null, avgCallMs: number | null, finished: boolean | null }} part
 * @returns {null | { kind: 'finish' | 'callTime' | 'share', value: number, hits: number }}
 */
function measure(part, game) {
  if (game.id === 'countdown' || game.id === 'clear') return part.finished ? { kind: 'finish', value: part.hits, hits: part.hits } : null;
  if (game.id === 'call') {
    return part.onGoal >= MIN_CALLS_FOR_BEST && part.avgCallMs !== null ? { kind: 'callTime', value: part.avgCallMs, hits: part.hits } : null;
  }
  return part.hits >= MIN_HITS_FOR_BEST && part.accuracyPct !== null ? { kind: 'share', value: part.accuracyPct, hits: part.hits } : null;
}

/**
 * Everything in a session that could be a record: one entry for a session with
 * one player, up to two for a match.
 * @param {import('./metrics.js').SessionRecord} session
 * @returns {{ key: string, kind: string, value: number, hits: number, by: string | null, sessionId: string, startedAt: string }[]}
 */
export function performances(session) {
  if (!session.scored || session.simulated) return [];
  const summary = summarizeSession(session);
  // The target as it is known now: a session saved under an old id still counts for its target.
  const key = `${getTarget(session.targetId ?? undefined).id}|${summary.game.id}`;
  const entry = (part, by) => {
    const measured = measure(part, summary.game);
    return measured ? [{ key, ...measured, by, sessionId: session.id, startedAt: session.startedAt }] : [];
  };
  if (summary.players) return summary.players.flatMap((part) => entry(part, part.name));
  return entry(summary, null);
}

/** Whether performance `a` beats `b`. Equal is not better: the first to do it keeps the record. */
export function beats(a, b) {
  if (a.kind === 'share') return a.value > b.value || (a.value === b.value && a.hits > b.hits);
  return a.value < b.value;
}

/** The best of a list of performances, the earliest of equals. */
const bestOf = (list) => list.reduce((best, item) => (best === null || beats(item, best) || (!beats(best, item) && item.startedAt < best.startedAt) ? item : best), null);

/**
 * The record for a game on a target, or null when there is none yet.
 * @param {import('./metrics.js').SessionRecord[]} sessions
 */
export function bestFor(sessions, targetId, gameId) {
  const key = `${targetId}|${gameId}`;
  return bestOf(sessions.flatMap(performances).filter((item) => item.key === key));
}

/**
 * The records a session set: each of its performances that beats everything
 * before it, with what it beat (null when it is the first on record).
 * @param {import('./metrics.js').SessionRecord} session
 * @param {import('./metrics.js').SessionRecord[]} earlier the other saved sessions
 */
export function newBests(session, earlier) {
  const others = earlier.filter((item) => item.id !== session.id).flatMap(performances);
  const mine = performances(session);
  if (!mine.length) return [];
  const previous = bestOf(others.filter((item) => item.key === mine[0].key));
  // In a match only the better of the two can have set the record.
  const top = bestOf(mine);
  return previous === null || beats(top, previous) ? [{ performance: top, previous }] : [];
}

/** A performance in words: "finished in 14 shots", "3.2 s a call", "78% of the points, over 12 shots". */
export function describePerformance(performance) {
  if (performance.kind === 'finish') return `finished in ${performance.value} shot${performance.value === 1 ? '' : 's'}`;
  if (performance.kind === 'callTime') return `${(performance.value / 1000).toFixed(1)} s a call`;
  return `${performance.value}% of the points, over ${performance.hits} shots`;
}
