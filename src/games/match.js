import { callAfter, callBanner, firstCall, isOver } from './games.js';

// Two players taking turns in one session.
//
// Each player plays their own game: their own score, and in a game that keeps
// track of where it has got to, their own 301 to count down, their own stall
// to clear, their own calls. They share the sheet and take turns at it. A turn
// is a number of hits (3, 5 or 10), or "the whole go": everything a player has
// to do, in one turn.
//
// How a match ends, and who wins:
// - A game with an end (301, Clear the stall): whoever finishes in fewer hits.
//   Once one player has finished, the other plays on until they finish too or
//   have had as many hits, so going first is no advantage. The same number of
//   hits is a draw.
// - Any other game: each player has a set number of hits (10 to 30). When both
//   have had them, the higher score wins.
//
// A turn counts the hits the app sees. A shot that misses the sheet altogether
// is not seen and cannot be counted, so a turn can also be passed by hand.
//
// A session saves its players as { names, turn, hitsEach }, and each hit saves
// whose it was (`player`: 0 or 1). Everything else here is worked out again
// from the hits when a session is read.

/** What a turn can be: a number of hits, or 'all' for the whole go. */
export const TURN_CHOICES = Object.freeze([3, 5, 10, 'all']);
/** How many hits each player has, in a game without an end. */
export const HITS_EACH_CHOICES = Object.freeze([10, 15, 20, 30]);
export const DEFAULT_NAMES = Object.freeze(['Player 1', 'Player 2']);
const NAME_LENGTH = 14;

/** Whether a game finishes by itself. */
export const hasEnd = (game) => game?.id === 'countdown' || game?.id === 'clear';

const cleanName = (value, fallback) => {
  const name = typeof value === 'string' ? value.replace(/[<>&"]/g, '').trim().slice(0, NAME_LENGTH) : '';
  return name || fallback;
};

/**
 * Any value in, usable player settings out (what the session screen's Players card holds).
 * @returns {{ count: 1 | 2, names: [string, string], turn: 3 | 5 | 10 | 'all', hitsEach: number, voice: boolean }}
 *   voice: whether a change of turn is said out loud.
 */
export function cleanPlayers(value) {
  const from = value && typeof value === 'object' ? value : {};
  return {
    count: from.count === 2 ? 2 : 1,
    names: [cleanName(from.names?.[0], DEFAULT_NAMES[0]), cleanName(from.names?.[1], DEFAULT_NAMES[1])],
    turn: TURN_CHOICES.includes(from.turn) ? from.turn : 5,
    hitsEach: HITS_EACH_CHOICES.includes(from.hitsEach) ? from.hitsEach : 15,
    voice: from.voice !== false,
  };
}

/**
 * What a session saves about its players, or null for one player.
 * Also reads it back: a saved session's `players` goes in, the same comes out.
 * @returns {null | { names: [string, string], turn: 3 | 5 | 10 | 'all', hitsEach: number }}
 */
export function matchSetup(value) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.names) || (value.count !== undefined && value.count !== 2)) return null;
  const { names, turn, hitsEach } = cleanPlayers({ ...value, count: 2 });
  return { names, turn, hitsEach };
}

/**
 * A match that is about to start.
 * @returns {{ now: 0 | 1, inTurn: number, over: boolean, per: { hits: number, call: string | null, finishedIn: number | null }[] }}
 *   now: whose turn it is. inTurn: hits so far in this turn. per: each player's hits, where their game has got to
 *   (see `call` in games.js), and how many hits they finished in.
 */
export function newMatch(target, game, random = Math.random) {
  return { now: 0, inTurn: 0, over: false, per: [0, 1].map(() => ({ hits: 0, call: firstCall(target, game, random), finishedIn: null })) };
}

/** Whether a player still has something to do. */
export function canShoot(match, setup, game, index) {
  const me = match.per[index];
  const other = match.per[1 - index];
  if (hasEnd(game)) {
    if (me.finishedIn !== null) return false;
    // Once the other has finished, there is only a point in playing on while this player could still do as well.
    return other.finishedIn === null || me.hits < other.finishedIn;
  }
  return me.hits < setup.hitsEach;
}

/** Hands the turn over if it should be, and says whether it was and whether the match is over. */
function settle(match, setup, game, turnDone) {
  const index = match.now;
  const meCan = canShoot(match, setup, game, index);
  const otherCan = canShoot(match, setup, game, 1 - index);
  if (!meCan && !otherCan) {
    match.over = true;
    return { changed: false, over: true };
  }
  if ((turnDone || !meCan) && otherCan) {
    match.now = 1 - index;
    match.inTurn = 0;
    return { changed: true, over: false };
  }
  // The other player has nothing left to do: this one starts another turn.
  if (turnDone) match.inTurn = 0;
  return { changed: false, over: false };
}

/**
 * A hit by the player whose turn it is. Changes `match`.
 * @param {{ zone: string, points: number, thing?: string }} judged the hit, from judgeHit
 * @returns {{ changed: boolean, over: boolean }} whether the turn went to the other player, and whether the match is over
 */
export function matchAfterHit(match, setup, target, game, judged, random = Math.random) {
  const me = match.per[match.now];
  me.call = callAfter(target, game, me.call, judged, random);
  me.hits += 1;
  if (hasEnd(game) && isOver(target, game, me.call)) me.finishedIn = me.hits;
  match.inTurn += 1;
  return settle(match, setup, game, setup.turn !== 'all' && match.inTurn >= setup.turn);
}

/** Hands the turn over by hand, if the other player has anything left to do. Changes `match`. */
export function passTurn(match, setup, game) {
  if (match.over) return { changed: false, over: true };
  return settle(match, setup, game, true);
}

/** Hits left in the turn being played, or null when a turn has no fixed length (the whole go, in a game with an end). */
export function turnLeft(match, setup, game) {
  const me = match.per[match.now];
  const ofGo = hasEnd(game) ? Infinity : setup.hitsEach - me.hits;
  const ofTurn = setup.turn === 'all' ? Infinity : setup.turn - match.inTurn;
  const left = Math.min(ofGo, ofTurn);
  return Number.isFinite(left) ? Math.max(0, left) : null;
}

/** What is said when a turn begins: whose it is, and what they are faced with. */
export function turnLine(match, setup, target, game) {
  const banner = callBanner(target, game, match.per[match.now].call);
  const hint = !banner ? '' : game.id === 'call' ? ` ${banner.text}.` : game.id === 'countdown' ? ` ${banner.text} left.` : ` ${banner.text} standing.`;
  return `${setup.names[match.now]}’s turn.${hint}`;
}

/**
 * Where a match stands, from each player's totals.
 * @param {{ hits: number, score: number, finished: boolean | null }[]} per
 * @returns {{ done: boolean, winner: 0 | 1 | 'draw' | null }} winner is null until the match is done
 */
export function matchStanding(setup, game, per) {
  const [a, b] = per;
  if (hasEnd(game)) {
    if (a.finished && b.finished) return { done: true, winner: a.hits === b.hits ? 'draw' : a.hits < b.hits ? 0 : 1 };
    if (a.finished && b.hits >= a.hits) return { done: true, winner: 0 };
    if (b.finished && a.hits >= b.hits) return { done: true, winner: 1 };
    return { done: false, winner: null };
  }
  if (a.hits < setup.hitsEach || b.hits < setup.hitsEach) return { done: false, winner: null };
  return { done: true, winner: a.score === b.score ? 'draw' : a.score > b.score ? 0 : 1 };
}

/**
 * The one number that says how a player is doing, and what it is a number of.
 * @param {{ hits: number, score: number, onGoal: number | null, left: number | null, finished: boolean | null }} part
 * @returns {{ value: string, unit: string }}
 */
export function playerHeadline(part, game) {
  if (game.id === 'countdown') return part.finished ? { value: String(part.hits), unit: 'shots to finish' } : { value: String(part.left), unit: 'left' };
  if (game.id === 'clear') return part.finished ? { value: String(part.hits), unit: 'shots to clear' } : { value: String(part.onGoal), unit: 'down' };
  if (game.id === 'call') return { value: String(part.onGoal), unit: part.onGoal === 1 ? 'call hit' : 'calls hit' };
  return { value: String(part.score), unit: Math.abs(part.score) === 1 ? 'point' : 'points' };
}

/** How a match is decided, in a sentence, for the setup card and the result. */
export function matchRules(setup, game) {
  if (hasEnd(game)) {
    const own = game.id === 'countdown' ? 'counts down their own 301' : 'clears their own stall';
    return `Each player ${own}. Whoever finishes in fewer shots wins: once one has finished, the other plays on until they finish too or have had as many shots.`;
  }
  const turns = setup.turn === 'all' ? 'all in one go' : `${setup.turn} at a time`;
  return `Each player has ${setup.hitsEach} shots, ${turns}. The higher score wins.`;
}

// --- remembering the players on this device ---

const KEY = 'laserrange.players.v1';

function defaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** The players as set last time on this device, or one player. */
export function loadPlayers(storage = defaultStorage()) {
  try {
    const raw = storage?.getItem(KEY);
    return cleanPlayers(raw ? JSON.parse(raw) : null);
  } catch {
    return cleanPlayers(null);
  }
}

/** Returns false when the browser would not store it. */
export function savePlayers(players, storage = defaultStorage()) {
  try {
    if (!storage) return false;
    storage.setItem(KEY, JSON.stringify(cleanPlayers(players)));
    return true;
  } catch {
    return false;
  }
}
