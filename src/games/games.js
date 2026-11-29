import { scoreHit, TEN_RING_TARGET } from '../calibration/scoring.js';
import { signedPoints, zoneAt } from '../targets/zones.js';

// Games: different ways of scoring the same hits on the same target.
//
// A game never changes what the camera detects or where a hit is placed. It
// takes the ring a hit landed on (calibration/scoring.js) and decides what
// that is worth. So a game works on any ring target, and a saved session can
// always be re-read: each hit keeps its place on the target, and the session
// keeps which game it was and how it was set.
//
// Games so far:
//   bullseye  the ordinary one: the ring's own value, 10 in the centre to 1.
//   ring      "Ring hunt": you pick a ring. That ring is worth 10, the rings
//             next to it 5, anywhere else on the target 3, off the target 0.
//
//   zones     not chosen: it is what a target made of zones (a deer, dots)
//             always plays. Each zone is worth the points the target gives it.
//
// A ring is named by its ordinary value: "ring 5" is the ring that scores 5
// in Bullseye. On the 10-ring target each ring is 8 mm wide on paper.
//
// UNVERIFIED: whether the app places a dot accurately enough to tell one ring
// from the next has not been measured against a known aim point.

/** What each zone is worth in Ring hunt. */
export const RING_HUNT_POINTS = Object.freeze({ on: 10, near: 5, far: 3, off: 0 });

export const GAMES = Object.freeze({
  bullseye: Object.freeze({ id: 'bullseye', name: 'Bullseye', tagline: 'Aim for the centre. 10 in the middle, down to 1 on the outer ring.' }),
  ring: Object.freeze({ id: 'ring', name: 'Ring hunt', tagline: 'Pick one ring and stay on it. The centre is not the goal.' }),
});

export const GAME_IDS = Object.freeze(Object.keys(GAMES));

/** The ring Ring hunt starts on: the middle of the target. */
export const defaultRing = (target = TEN_RING_TARGET) => Math.ceil(target.ringCount / 2);

/**
 * Any value in, a usable game setting out. An unknown game becomes Bullseye
 * (which is also what a session saved before games existed is), and a ring
 * outside the target is pulled back onto it.
 * @param {unknown} game
 * @param {{ ringCount: number }} [target]
 * @returns {{ id: 'bullseye' } | { id: 'ring', ring: number } | { id: 'zones' }}
 */
export function cleanGame(game, target = TEN_RING_TARGET) {
  // A target made of zones scores by its zones, whatever was chosen for the ring target.
  if (target.kind === 'zones') return { id: 'zones' };
  const id = game && typeof game === 'object' && GAME_IDS.includes(game.id) ? game.id : 'bullseye';
  if (id !== 'ring') return { id: 'bullseye' };
  const ring = Number.isFinite(game.ring) ? Math.round(game.ring) : defaultRing(target);
  return { id: 'ring', ring: Math.min(target.ringCount, Math.max(1, ring)) };
}

/** The rings next to a ring that exist on the target, lowest first. */
export function neighbourRings(ring, target = TEN_RING_TARGET) {
  return [ring - 1, ring + 1].filter((n) => n >= 1 && n <= target.ringCount);
}

/**
 * What one hit is worth in a game.
 * @param {{ x: number, y: number }} place position on the target (see calibration/scoring.js)
 * @param {{ ringCount: number }} target
 * @param {unknown} game
 * @returns {{ ring: number, zone: string, zoneName?: string | null, points: number, max: number }}
 *   ring: the ring it landed on, 0 when off the target (always 0 on a zone target). zone: for Ring hunt,
 *   'on' | 'near' | 'far' | 'off' compared with the chosen ring; for Bullseye, 'ring' or 'off'; on a zone
 *   target, the zone's id or 'off'. max: the most a hit can be worth.
 */
export function judgeHit(place, target, game) {
  if (target.kind === 'zones') {
    const zone = zoneAt(target, place.x * target.unitMm, place.y * target.unitMm);
    return { ring: 0, zone: zone ? zone.id : 'off', zoneName: zone ? zone.name : null, points: zone ? zone.points : 0, max: target.maxPoints };
  }
  const ring = scoreHit(place, target);
  const rules = cleanGame(game, target);
  if (rules.id === 'ring') {
    const zone = ring === 0 ? 'off' : ring === rules.ring ? 'on' : Math.abs(ring - rules.ring) === 1 ? 'near' : 'far';
    return { ring, zone, points: RING_HUNT_POINTS[zone], max: RING_HUNT_POINTS.on };
  }
  return { ring, zone: ring > 0 ? 'ring' : 'off', points: ring, max: target.ringCount };
}

/**
 * Totals for a list of hits in a game. "Accuracy" is points scored out of the
 * most those hits could have scored; it cannot account for anything the
 * camera did not see.
 * @param {{ x: number, y: number }[]} places
 * @param {{ ringCount: number }} target
 * @param {unknown} game
 * @returns {{ hits: number, score: number, maxScore: number, accuracyPct: number | null, onGoal: number | null, onTarget: number, zoneCounts: Record<string, number> }}
 *   onGoal: hits on the chosen ring in Ring hunt; null otherwise. onTarget: hits that were not misses.
 *   zoneCounts: hits by zone (see judgeHit), misses under 'off'.
 */
export function scoreGame(places, target, game) {
  const rules = cleanGame(game, target);
  let score = 0;
  let maxScore = 0;
  let onGoal = 0;
  let onTarget = 0;
  /** @type {Record<string, number>} */
  const zoneCounts = {};
  for (const place of places) {
    const judged = judgeHit(place, target, rules);
    score += judged.points;
    maxScore += judged.max;
    if (judged.zone === 'on') onGoal += 1;
    if (judged.zone !== 'off') onTarget += 1;
    zoneCounts[judged.zone] = (zoneCounts[judged.zone] ?? 0) + 1;
  }
  return {
    hits: places.length,
    score,
    maxScore,
    // A score below zero (hits on something that must not be hit) reads as 0%.
    accuracyPct: maxScore === 0 ? null : Math.round((Math.max(0, score) / maxScore) * 100),
    onGoal: rules.id === 'ring' ? onGoal : null,
    onTarget,
    zoneCounts,
  };
}

/** "Bullseye", "Ring hunt · ring 5", or the target's own name when it is made of zones. */
export function gameLabel(game, target = TEN_RING_TARGET) {
  if (target.kind === 'zones') return target.name;
  const rules = cleanGame(game, target);
  return rules.id === 'ring' ? `${GAMES.ring.name} · ring ${rules.ring}` : GAMES.bullseye.name;
}

/** The rules of a game as set, in one line. */
export function gameRules(game, target = TEN_RING_TARGET) {
  if (target.kind === 'zones') {
    return `${target.zones.map((zone) => `${zone.name} ${signedPoints(zone.points)}`).join(', ')}. A miss scores 0.${target.decorNote ? ` ${target.decorNote}` : ''}`;
  }
  const rules = cleanGame(game, target);
  if (rules.id !== 'ring') return `${target.ringCount} points in the centre, down to 1 on the outer ring.`;
  const near = neighbourRings(rules.ring, target);
  const nearText = near.length === 2 ? `rings ${near[0]} and ${near[1]}` : `ring ${near[0]}`;
  const p = RING_HUNT_POINTS;
  return `${p.on} points on ring ${rules.ring}, ${p.near} on ${nearText}, ${p.far} anywhere else on the target.`;
}

/**
 * One hit in words, for the live line and the hit list.
 * "on your ring · 10 points", "ring 6, next to yours · 5 points", "ring 9 · 9 points".
 */
export function describeJudged(judged, game, target = TEN_RING_TARGET) {
  const rules = cleanGame(game, target);
  const points = `${signedPoints(judged.points)} point${Math.abs(judged.points) === 1 ? '' : 's'}`;
  if (rules.id === 'zones') return judged.zone === 'off' ? `missed · ${points}` : `${judged.zoneName} · ${points}`;
  if (judged.zone === 'off') return rules.id === 'ring' ? `off the target · ${points}` : 'outside the rings';
  if (rules.id !== 'ring') return `ring ${judged.ring}`;
  if (judged.zone === 'on') return `on your ring · ${points}`;
  if (judged.zone === 'near') return `ring ${judged.ring}, next to yours · ${points}`;
  return `ring ${judged.ring} · ${points}`;
}

// --- remembering the choice on this device ---

const KEY = 'laserrange.game.v1';

function defaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** The game chosen last time on this device, or Bullseye. */
export function loadGame(storage = defaultStorage(), target = TEN_RING_TARGET) {
  try {
    const raw = storage?.getItem(KEY);
    return cleanGame(raw ? JSON.parse(raw) : null, target);
  } catch {
    return cleanGame(null, target);
  }
}

/** Returns false when the browser would not store it (the choice still holds until the app is closed). */
export function saveGame(game, storage = defaultStorage()) {
  try {
    if (!storage) return false;
    storage.setItem(KEY, JSON.stringify(cleanGame(game)));
    return true;
  } catch {
    return false;
  }
}
