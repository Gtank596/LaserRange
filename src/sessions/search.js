import { getTarget, TARGETS } from '../calibration/targets.js';
import { GAMES } from '../games/games.js';
import { matchSetup } from '../games/match.js';
import { formatDistance, sessionDistance } from './distance.js';
import { summarizeSession } from './metrics.js';
import { sessionResult, sessionTitle } from './progress.js';

// Searching and filtering History's list of sessions.
//
// A filter is words to look for, and a choice of target, game, number of
// players and how long ago; it can keep only the sessions that hold a best,
// and can put the oldest first. A session has to pass all of them. Nothing
// here is saved: the filter lasts while the app is open.

/** No filtering: every session, newest first. */
export const NO_FILTER = Object.freeze({ text: '', target: 'all', game: 'all', distance: 'all', players: 'any', when: 'any', bests: false, order: 'new' });

export const PLAYER_CHOICES = Object.freeze([
  { value: 'any', label: 'One or two' },
  { value: '1', label: 'One player' },
  { value: '2', label: 'Two players' },
]);

export const WHEN_CHOICES = Object.freeze([
  { value: 'any', label: 'Any time' },
  { value: 'today', label: 'Today' },
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
]);

export const ORDER_CHOICES = Object.freeze([
  { value: 'new', label: 'Newest first' },
  { value: 'old', label: 'Oldest first' },
]);

const DAY_MS = 24 * 60 * 60 * 1000;
const isOneOf = (choices, value) => choices.some((choice) => choice.value === value);

/** Any value in, a usable filter out. */
export function cleanFilter(value) {
  const from = value && typeof value === 'object' ? value : {};
  return {
    text: typeof from.text === 'string' ? from.text : '',
    target: typeof from.target === 'string' ? from.target : 'all',
    game: typeof from.game === 'string' ? from.game : 'all',
    // 'all', a number of yards as text ("7"), or 'none' for sessions that have no distance.
    distance: typeof from.distance === 'string' ? from.distance : 'all',
    players: isOneOf(PLAYER_CHOICES, from.players) ? from.players : 'any',
    when: isOneOf(WHEN_CHOICES, from.when) ? from.when : 'any',
    bests: from.bests === true,
    order: from.order === 'old' ? 'old' : 'new',
  };
}

/** How many things a filter narrows the list by. The order narrows nothing, so it does not count. */
export function activeFilters(filter) {
  const f = cleanFilter(filter);
  return [f.text.trim() !== '', f.target !== 'all', f.game !== 'all', f.distance !== 'all', f.players !== 'any', f.when !== 'any', f.bests].filter(Boolean).length;
}

/** The target and game a session is filed under: 'none' for a session with no target. */
function filedUnder(session) {
  if (!session.scored) return { target: 'none', game: 'none' };
  return { target: getTarget(session.targetId ?? undefined).id, game: summarizeSession(session).game.id };
}

/**
 * The targets and games there is anything to filter by: only those some
 * session used, in the app's own order.
 * @param {import('./metrics.js').SessionRecord[]} sessions
 * @returns {{ targets: { value: string, label: string }[], games: { value: string, label: string }[], distances: { value: string, label: string }[] }}
 *   distances: the ones sessions were shot from, nearest first, and "No distance" when some have one and some have none
 */
export function filterChoices(sessions) {
  const used = sessions.map(filedUnder);
  const targets = Object.values(TARGETS)
    .filter((target) => used.some((item) => item.target === target.id))
    .map((target) => ({ value: target.id, label: target.name }));
  if (used.some((item) => item.target === 'none')) targets.push({ value: 'none', label: 'No target' });
  const games = Object.values(GAMES)
    .filter((game) => used.some((item) => item.game === game.id))
    .map((game) => ({ value: game.id, label: game.name }));
  const yards = [...new Set(sessions.map(sessionDistance).filter((value) => value !== null))].sort((a, b) => a - b);
  const distances = yards.map((value) => ({ value: String(value), label: formatDistance(value) }));
  if (distances.length && sessions.some((session) => sessionDistance(session) === null)) distances.push({ value: 'none', label: 'No distance' });
  return { targets, games, distances };
}

/** Everything about a session that words can be looked for in: what it was, how it came out, who played, and the day. */
function searchText(session) {
  const names = matchSetup(session.players)?.names ?? [];
  const day = new Date(session.startedAt).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const yards = sessionDistance(session);
  const distance = yards === null ? '' : ` ${yards} yd ${yards} yards`;
  return `${sessionTitle(session)} ${sessionResult(session)} ${names.join(' ')} ${day}${distance}${session.simulated ? ' simulated' : ''}`.toLowerCase();
}

/**
 * The sessions a filter lets through, in the order it asks for.
 * @param {import('./metrics.js').SessionRecord[]} sessions newest first
 * @param {unknown} filter
 * @param {{ now?: Date, bestIds?: Set<string> }} [context] bestIds: the sessions that hold a best
 */
export function filterSessions(sessions, filter, { now = new Date(), bestIds = new Set() } = {}) {
  const f = cleanFilter(filter);
  const words = f.text.toLowerCase().split(/\s+/).filter(Boolean);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const since = f.when === 'today' ? startOfToday : f.when === 'any' ? -Infinity : now.getTime() - Number(f.when) * DAY_MS;
  const kept = sessions.filter((session) => {
    if (Date.parse(session.startedAt) < since) return false;
    if (f.bests && !bestIds.has(session.id)) return false;
    const two = Boolean(session.scored && matchSetup(session.players));
    if ((f.players === '1' && two) || (f.players === '2' && !two)) return false;
    if (f.distance !== 'all') {
      const yards = sessionDistance(session);
      if (f.distance === 'none' ? yards !== null : yards !== Number(f.distance)) return false;
    }
    if (f.target !== 'all' || f.game !== 'all') {
      const filed = filedUnder(session);
      if (f.target !== 'all' && filed.target !== f.target) return false;
      if (f.game !== 'all' && filed.game !== f.game) return false;
    }
    if (words.length) {
      const text = searchText(session);
      // Every word has to be there, in any order.
      if (!words.every((word) => text.includes(word))) return false;
    }
    return true;
  });
  return f.order === 'old' ? kept.reverse() : kept;
}
