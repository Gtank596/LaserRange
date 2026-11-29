import { averageCallMs, cleanGame, goalMarkLabel, scoreGame } from '../games/games.js';
import { matchSetup, matchStanding } from '../games/match.js';
import { safePrintScale } from '../calibration/printScale.js';
import { getTarget } from '../calibration/targets.js';

// What a saved session looks like, and the numbers worked out from its hits.
//
// A session is "scored" only when a target calibration was in use: then every
// hit has a position on the target (targetX/targetY, where 1 is the outer ring
// radius) and a ring score. Without a calibration hits are counted and their
// place in the picture is kept, but nothing about rings or millimetres is
// claimed.

/**
 * @typedef {object} SessionHit
 * @property {number} tMs        watching time since the session started (pauses left out)
 * @property {number} x          position in the picture, 0-1 across: where the spot first appeared
 * @property {number} y          position in the picture, 0-1 down
 * @property {number} [targetX]  position on the target (scored sessions only)
 * @property {number} [targetY]
 * @property {number} [score]    the ring it landed on (its Bullseye value), 0 when outside the rings (scored sessions only)
 * @property {number} [points]   what the hit was worth in the session's game, when that is not Bullseye
 * @property {string} [zone]     on a target made of zones: the zone it landed in, or 'off'
 * @property {string} [call]     where the game had got to when the hit landed: in Called shot the id of the spot being
 *                               called, in 301 the points left, in Clear the stall which things were down (games/games.js)
 * @property {number} [player]   in a session with two players: whose hit it was, 0 or 1
 * @property {number[]} [px]     its strongest pixel as the camera gave it: red, green, blue, 0-255 (from 2026-11-29)
 * @property {number} [bg]       how bright that pixel's background was, 0-255
 * @property {number} confidence 0-1 signal strength (a rough level, not a probability)
 * @property {number} frames     video frames the flash was seen in
 * @property {number} [durationMs]  from the first frame the flash was seen in to the last (absent before 2026-11-28)
 * @property {number} [travel]   how far the spot moved while lit, as a share of the picture (absent before 2026-11-28)
 */

/**
 * @typedef {object} SessionRecord
 * @property {string} id
 * @property {1} schema
 * @property {string} startedAt   ISO time
 * @property {string} endedAt     ISO time
 * @property {number} durationMs  time spent watching: pauses are left out
 * @property {number} [pausedMs]  total time paused (absent in sessions saved before pause existed)
 * @property {'environment' | 'synthetic'} source
 * @property {boolean} simulated  true for the test pattern: not a real camera session
 * @property {boolean} scored     a calibration was in use
 * @property {string | null} targetId
 * @property {'found' | 'saved'} [calibratedBy]  how a scored session was lined up: target found by the app, or corners placed by hand
 * @property {number} [printScale]  how big the sheet printed: 0.95 when its 50 mm bar measured 47.5 mm. Absent means 1
 * @property {'usual' | 'chosen'} [printScaleBy]  whether that is the size the app assumes (the bar at 1 7/8 in) or one
 *                                 chosen on the print screen. Absent before 2026-11-29: then it was entered, or 1
 * @property {{ id: string, ring?: number }} [game]  the game and how it was set (scored sessions; absent means Bullseye)
 * @property {{ redDelta: number, dotLimit: string }} settings
 * @property {number} [sheetsInView]  how many sheets were in the picture when the session lined up, when more than one
 * @property {{ x: number, y: number, w: number, h: number }} [view]  the part of the picture analysed, in shares of it, when not all of it
 * @property {Record<string, number>} [notCounted]  times something was seen and not counted, by reason (see sessions/skips.js)
 * @property {string} build
 * @property {SessionHit[]} hits
 */

/**
 * The widest distance between any two hits, in millimetres on the paper
 * ("extreme spread"). Null with fewer than two hits.
 * @param {{ targetX: number, targetY: number }[]} hits
 * @param {{ unitMm: number }} target
 * @param {number} [printScale] how big the sheet actually printed (1 = full size)
 */
export function groupSizeMm(hits, target, printScale = 1) {
  if (hits.length < 2) return null;
  let widest = 0;
  for (let i = 0; i < hits.length; i++) {
    for (let j = i + 1; j < hits.length; j++) {
      const d = Math.hypot(hits[i].targetX - hits[j].targetX, hits[i].targetY - hits[j].targetY);
      if (d > widest) widest = d;
    }
  }
  return widest * target.unitMm * printScale;
}

/**
 * Totals for a session. Score, accuracy and group size are null when the
 * session was not scored.
 * "Accuracy" is points scored out of points possible for the hits that were
 * detected; it cannot account for anything the camera did not see.
 * In a game the score and accuracy follow the game's rules (see games/games.js).
 * With two players (see games/match.js) each has totals of their own under
 * `players`, and `match` says how it was set, whether it was played out and who won.
 * @param {Pick<SessionRecord, 'hits' | 'scored' | 'targetId' | 'printScale' | 'game'> & { players?: unknown }} session
 */
export function summarizeSession({ hits, scored, targetId, printScale, game, players }) {
  if (!scored) {
    return {
      hits: hits.length, scored: false, score: null, maxScore: null, accuracyPct: null, groupMm: null, onTarget: null, onGoal: null, zoneCounts: null,
      avgCallMs: null, left: null, finished: null, goalName: null, players: null, match: null, game: null,
    };
  }
  const target = getTarget(targetId ?? undefined);
  const place = (hit) => ({ x: hit.targetX, y: hit.targetY, call: hit.call });
  const points = hits.map(place);
  // A session saved before games existed has no game: that is Bullseye.
  const rules = cleanGame(game, target);
  const totals = scoreGame(points, target, rules);
  // Two players: each one's hits, scored by themselves.
  const setup = matchSetup(players);
  const parts = setup
    ? setup.names.map((name, index) => {
        const own = hits.filter((hit) => (hit.player === 1 ? 1 : 0) === index);
        const mine = scoreGame(own.map(place), target, rules);
        return { name, hits: own.length, score: mine.score, maxScore: mine.maxScore, accuracyPct: mine.accuracyPct, onGoal: mine.onGoal, left: mine.left, finished: mine.finished, avgCallMs: averageCallMs(own, target, rules) };
      })
    : null;
  const standing = setup ? matchStanding(setup, rules, parts) : null;
  return {
    hits: hits.length,
    scored: true,
    score: totals.score,
    maxScore: totals.maxScore,
    accuracyPct: totals.accuracyPct,
    groupMm: groupSizeMm(hits, target, safePrintScale(printScale)),
    /** Hits that were not misses: inside the rings, or in any zone. */
    onTarget: totals.onTarget,
    /** Hits by zone (see games/games.js judgeHit), misses under 'off'. */
    zoneCounts: totals.zoneCounts,
    /** Hits on the chosen ring, in a game that has one; null otherwise. */
    onGoal: totals.onGoal,
    /** Called shot: average time from one call being hit to the next, ms; null otherwise or with too few. */
    avgCallMs: setup ? null : averageCallMs(hits, target, rules),
    /** What a hit on the goal is called, where the game has one: "On ring 5", "On the X", "Called and hit". */
    goalName: goalMarkLabel(rules, target),
    /** 301: points still to go. Clear the stall: things still standing. Null in other games. */
    left: setup ? null : totals.left,
    /** Whether a game with an end (301, Clear the stall) was finished; null in other games. With two players: whether the match was played out. */
    finished: setup ? standing.done : totals.finished,
    /** With two players: each one's totals, in the order they went. Null with one. */
    players: parts,
    /** With two players: how the match was set, whether it was played out (`done`) and who won (0, 1, 'draw', or null if not done). */
    match: setup ? { ...setup, ...standing } : null,
    /** The game the totals were worked out for. */
    game: rules,
  };
}

/**
 * How long the flashes of a session stayed lit, from the hits that recorded
 * it: shortest, middle and longest, in ms. Null when no hit recorded a length
 * (sessions saved before lengths were kept).
 * A length runs from the first video frame a flash was seen in to the last, so
 * the light was on for about one frame longer; a flash seen in one frame is 0.
 * @param {{ durationMs?: number }[]} hits
 */
export function flashLengths(hits) {
  const lengths = hits
    .map((hit) => hit.durationMs)
    .filter((ms) => Number.isFinite(ms) && ms >= 0)
    .sort((a, b) => a - b);
  if (!lengths.length) return null;
  const mid = lengths.length >> 1;
  const medianMs = lengths.length % 2 ? lengths[mid] : (lengths[mid - 1] + lengths[mid]) / 2;
  return { count: lengths.length, minMs: lengths[0], medianMs, maxMs: lengths[lengths.length - 1] };
}

/** "50 to 385 ms, typically 185 ms"; "about 20 ms" when they are all alike. */
export function describeFlashLengths(lengths) {
  if (!lengths) return '';
  const ms = (value) => Math.round(value / 5) * 5;
  const [low, mid, high] = [ms(lengths.minMs), ms(lengths.medianMs), ms(lengths.maxMs)];
  if (high === 0) return 'one video frame each';
  if (low === high) return `about ${high} ms`;
  return `${low === 0 ? 'one frame' : low} to ${high} ms, typically ${mid} ms`;
}

/** A new id for a session: unique on this device, and sorts roughly by time. */
export function newSessionId(now = Date.now(), random = Math.random) {
  return `${now.toString(36)}-${Math.floor(random() * 0xffffff).toString(36).padStart(4, '0')}`;
}

/**
 * Checks that a value read from storage is a usable session, so one damaged
 * record cannot break the history screen.
 * @returns {value is SessionRecord}
 */
export function isSessionRecord(value) {
  return Boolean(
    value &&
      typeof value.id === 'string' &&
      typeof value.startedAt === 'string' &&
      !Number.isNaN(Date.parse(value.startedAt)) &&
      Array.isArray(value.hits) &&
      value.hits.every((hit) => hit && Number.isFinite(hit.x) && Number.isFinite(hit.y)),
  );
}
