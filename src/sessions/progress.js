import { getTarget } from '../calibration/targets.js';
import { COUNTDOWN_START, GAMES, ringShort } from '../games/games.js';
import { playerHeadline } from '../games/match.js';
import { formatDistance, sessionDistance } from './distance.js';
import { summarizeSession } from './metrics.js';
import { beats, performances, readRecordKey, recordKey } from './records.js';
import { MIN_TREND_POINTS, TREND_LIMIT } from './trends.js';

// What History shows besides the sessions themselves:
// - progress: for each game on each target, how it has gone from one session
//   to the next, by the measure that game is judged on (the same one its
//   personal best uses, see records.js), and for games scored by where the hits
//   land, group size as well;
// - bests: the record for every game on every target that has one;
// - a title and a one-line result for each session in the list.
//
// Rules, so a chart never says more than the sessions do:
// - Simulated sessions are left out, as they are from the records.
// - A session is on a game's chart only if it could have set that game's
//   record: at least 5 hits for a share of the points, at least 5 calls hit
//   for a time a call, a finished game for hits to finish.
// - In a match each player's part is a point of its own, with their name.
// - A chart needs at least two points, and only the latest are drawn.
// - A game on a target is charted for each distance by itself (distance.js).

/** What each measure is called, its unit, which way is better, and a line saying what it is. */
const MEASURES = Object.freeze({
  share: { key: 'share', title: 'Points', unit: '%', fixedMax: 100, lowerIsBetter: false, caption: 'Share of the points on offer, in sessions of at least 5 shots.' },
  finish: { key: 'finish', title: 'Shots to finish', unit: '', fixedMax: null, lowerIsBetter: true, caption: 'Finished games only. Fewer is better.' },
  callTime: { key: 'callTime', title: 'Seconds a call', unit: ' s', fixedMax: null, lowerIsBetter: true, caption: 'Average time from one call being hit to the next, with at least 5 calls hit. Shorter is better.' },
  group: { key: 'group', title: 'Group size', unit: ' mm', fixedMax: null, lowerIsBetter: true, caption: 'Widest distance between two shots. Smaller is tighter.' },
});

/** The measure a game is judged on. */
const kindOf = (gameId) => (gameId === 'countdown' || gameId === 'clear' ? 'finish' : gameId === 'call' ? 'callTime' : 'share');

const byStart = (a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt);

/** "Darts · 301", "Rings · Bullseye · 7 yd": a game on a target, and the distance when there is one, as History names it. */
export function comboLabel(targetId, gameId, distanceYd = null) {
  const distance = formatDistance(distanceYd);
  return `${getTarget(targetId).name} · ${GAMES[gameId]?.name ?? gameId}${distance ? ` · ${distance}` : ''}`;
}

/**
 * @typedef {object} ProgressMeasure
 * @property {'share' | 'finish' | 'callTime' | 'group'} key
 * @property {string} title
 * @property {string} unit           text placed after a value
 * @property {number | null} fixedMax  top of the scale when it is fixed (100 for a percentage)
 * @property {boolean} lowerIsBetter
 * @property {string} caption        what the number is, in a line
 * @property {{ id: string, startedAt: string, value: number, by: string | null }[]} points  oldest first
 */

/**
 * How each game on each target has gone, session by session.
 * @param {import('./metrics.js').SessionRecord[]} sessions in any order
 * @param {{ limit?: number }} [options]
 * @returns {{ series: { key: string, label: string, latestAt: string, measures: ProgressMeasure[] }[], simulatedLeftOut: number }}
 *   series: only games with something to draw, the one played most recently first
 */
export function buildProgress(sessions, { limit = TREND_LIMIT } = {}) {
  const real = sessions.filter((session) => !session.simulated && session.scored).sort(byStart);
  const combos = new Map();
  for (const session of real) {
    const summary = summarizeSession(session);
    const targetId = getTarget(session.targetId ?? undefined).id;
    const gameId = summary.game.id;
    // Each distance is a chart of its own: three yards and ten do not belong on one line.
    const distanceYd = sessionDistance(session);
    const key = recordKey(targetId, gameId, distanceYd);
    if (!combos.has(key)) combos.set(key, { key, label: comboLabel(targetId, gameId, distanceYd), gameId, latestAt: session.startedAt, main: [], group: [] });
    const combo = combos.get(key);
    combo.latestAt = session.startedAt;
    for (const done of performances(session)) {
      // A time a call is kept in milliseconds; a tenth of a second is as fine as it is worth showing.
      const value = done.kind === 'callTime' ? Math.round(done.value / 100) / 10 : done.value;
      combo.main.push({ id: session.id, startedAt: session.startedAt, value, by: done.by });
    }
    // Group size belongs to one person's hits, in a game scored by where they land.
    if (kindOf(gameId) === 'share' && !summary.players && summary.groupMm !== null) {
      combo.group.push({ id: session.id, startedAt: session.startedAt, value: Math.round(summary.groupMm), by: null });
    }
  }
  const series = [...combos.values()]
    .map((combo) => {
      const measures = [];
      if (combo.main.length >= MIN_TREND_POINTS) measures.push({ ...MEASURES[kindOf(combo.gameId)], points: combo.main.slice(-limit) });
      if (combo.group.length >= MIN_TREND_POINTS) measures.push({ ...MEASURES.group, points: combo.group.slice(-limit) });
      return { key: combo.key, label: combo.label, latestAt: combo.latestAt, measures };
    })
    .filter((item) => item.measures.length > 0)
    .sort((a, b) => Date.parse(b.latestAt) - Date.parse(a.latestAt));
  return { series, simulatedLeftOut: sessions.filter((session) => session.simulated).length };
}

/** The best and the latest of a measure's points, for the words above its chart. */
export function describeProgress(measure) {
  const values = measure.points.map((point) => point.value);
  return { best: measure.lowerIsBetter ? Math.min(...values) : Math.max(...values), latest: values[values.length - 1], count: values.length };
}

/**
 * The record for every game on every target that has one, the one set most
 * recently first. Each is a performance from records.js with the game's label.
 * @param {import('./metrics.js').SessionRecord[]} sessions
 */
export function allBests(sessions) {
  const best = new Map();
  for (const done of sessions.flatMap(performances)) {
    const held = best.get(done.key);
    // Equal does not beat: the first to do it keeps the record.
    if (!held || beats(done, held) || (!beats(held, done) && done.startedAt < held.startedAt)) best.set(done.key, done);
  }
  return [...best.values()]
    .map((done) => {
      const { targetId, gameId, distanceYd } = readRecordKey(done.key);
      return { ...done, label: comboLabel(targetId, gameId, distanceYd) };
    })
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
}

/**
 * What a session was, for its row in the list: the target and the game, or
 * that it had no target.
 * @param {import('./metrics.js').SessionRecord} session
 */
export function sessionTitle(session) {
  if (!session.scored) return 'No target: shots counted';
  const target = getTarget(session.targetId ?? undefined);
  const game = summarizeSession(session).game;
  return `${comboLabel(target.id, game.id)}${game.id === 'ring' ? ` ${ringShort(game.ring, target)}` : ''}`;
}

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

/**
 * How a session came out, in a few words, by what its game is about.
 * @param {import('./metrics.js').SessionRecord} session
 */
export function sessionResult(session) {
  const summary = summarizeSession(session);
  if (!summary.scored) return plural(summary.hits, 'shot');
  const game = summary.game;
  if (summary.players) {
    const { winner, done } = summary.match;
    const outcome = !done ? 'Not played out' : winner === 'draw' ? 'A draw' : `${summary.players[winner].name} won`;
    const each = summary.players.map((part) => {
      const headline = playerHeadline(part, game);
      return `${part.name} ${headline.value} ${headline.unit}`;
    });
    return `${outcome} · ${each.join(', ')}`;
  }
  if (game.id === 'countdown') return summary.finished ? `Finished in ${plural(summary.hits, 'shot')}` : `${summary.left} left of ${COUNTDOWN_START}`;
  if (game.id === 'clear') return summary.finished ? `Cleared in ${plural(summary.hits, 'shot')}` : `${summary.onGoal} of ${summary.onGoal + summary.left} down`;
  if (game.id === 'call') return `${plural(summary.onGoal, 'call')} hit in ${plural(summary.hits, 'shot')}`;
  return `${summary.score} of ${summary.maxScore} points`;
}
