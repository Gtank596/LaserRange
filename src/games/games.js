import { scoreHit, TEN_RING_TARGET } from '../calibration/scoring.js';
import { shapeContains } from '../targets/shapes.js';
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
//   zones     "Free aim", the ordinary game on a target made of zones (a deer,
//             dots). Each zone is worth the points the target gives it.
//   call      "Called shot": the app calls one spot at a time, at random: a
//             ring on the ring target, a dot on Five dots, a marked spot on
//             Rescue. Hitting the called spot scores 10 and brings the next
//             call. Anything else scores 0 and the call stays, except that
//             something that must not be hit still costs what it costs.
//             Each hit remembers what was being called when it landed, so a
//             saved session can be scored again.
//   countdown "301", on the dartboard: start at 301 and each hit takes its
//             score off. A hit worth more than is left is a bust and takes
//             nothing off. Reaching exactly 0 finishes the game.
//   clear     "Clear the stall", on the carnival: every duck, bottle and can,
//             and the star, counts once. The first hit knocks it down and
//             scores its points; a hit on it after that scores nothing. The
//             game is finished when nothing is left standing.
//
// Ring hunt and Called shot are also played on a zone target that lists its
// rings (the silhouette): there a ring is named by what it scores, 7 to 10,
// and the X in the middle is ring 11.
//
// Called shot, 301 and Clear the stall are judged against where the game had
// got to when the hit landed. That is kept on each hit as `call`: the id of
// the spot being called, the points still left, or which things were already
// down. So any hit of a saved session can be judged again by itself.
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
  zones: Object.freeze({ id: 'zones', name: 'Free aim', tagline: 'Every part of the target has its own points.' }),
  call: Object.freeze({ id: 'call', name: 'Called shot', tagline: 'The app calls a spot. Hit it, and it calls the next.' }),
  countdown: Object.freeze({ id: 'countdown', name: '301', tagline: 'Count down from 301 to exactly zero, as in darts.' }),
  clear: Object.freeze({ id: 'clear', name: 'Clear the stall', tagline: 'Knock everything down once, in as few shots as you can.' }),
});

/** Where 301 starts. */
export const COUNTDOWN_START = 301;

/** The games that keep track of where they have got to, and can say each hit out loud. */
const STATEFUL = ['call', 'countdown', 'clear'];
export const isStateful = (game) => Boolean(game) && STATEFUL.includes(game.id);

/** What a hit on the called spot is worth in Called shot. */
export const CALL_POINTS = 10;

/** The games a target can play, the ordinary one first. */
export function availableGames(target = TEN_RING_TARGET) {
  if (target.kind === 'zones') {
    // Ring hunt needs rings, Called shot needs spots to call, and a target may bring a game of its own.
    return ['zones', ...(target.rings?.length ? ['ring'] : []), ...(target.calls?.length ? ['call'] : []), ...(target.games ?? [])];
  }
  return ['bullseye', 'ring', 'call'];
}

/** The lowest and highest ring Ring hunt can be set to. On a zone target a ring is named by what it scores. */
export function ringRange(target = TEN_RING_TARGET) {
  if (target.kind !== 'zones') return { min: 1, max: target.ringCount };
  const values = (target.rings ?? []).map((ring) => ring.value);
  return { min: Math.min(...values), max: Math.max(...values) };
}

const zoneRing = (ring, target) => (target.kind === 'zones' ? ((target.rings ?? []).find((item) => item.value === ring) ?? null) : null);

/** A ring in words, for the middle of a sentence: "ring 5", or "the X" on the silhouette. */
export const ringWords = (ring, target = TEN_RING_TARGET) => zoneRing(ring, target)?.name ?? `ring ${ring}`;

/** A ring as briefly as it can be written: "5", "X". */
export const ringShort = (ring, target = TEN_RING_TARGET) => zoneRing(ring, target)?.short ?? String(ring);

/** On a zone target, the shape of the ring Ring hunt is set to, for picking it out on the picture. Null otherwise. */
export function goalShape(target, game) {
  const rules = cleanGame(game, target);
  return rules.id === 'ring' ? (zoneRing(rules.ring, target)?.shape ?? null) : null;
}

/**
 * What Called shot can call on a target: every ring of the ring target, or the
 * spots a zone target lists for it.
 * @returns {{ id: string, name: string, ring: number | null, shape: object | null, weight: number }[]}
 */
export function callables(target = TEN_RING_TARGET) {
  // weight: how likely a spot is to be called, against the others. 1 unless the target says otherwise.
  if (target.kind === 'zones') return (target.calls ?? []).map((call) => ({ id: call.id, name: call.name, ring: null, shape: call.shape, weight: call.weight ?? 1 }));
  return Array.from({ length: target.ringCount }, (_, i) => ({ id: `ring-${i + 1}`, name: `Ring ${i + 1}`, ring: i + 1, shape: null, weight: 1 }));
}

/**
 * The next call: any of the target's, but never the same one twice running.
 * @param {object} target
 * @param {string | null} [previousId]
 * @param {() => number} [random] 0 to 1, as Math.random
 */
export function pickCall(target, previousId = null, random = Math.random) {
  const all = callables(target);
  const choices = all.length > 1 ? all.filter((call) => call.id !== previousId) : all;
  if (choices.length === 0) return null;
  // Each choice has a share of the line from 0 to 1 as long as its weight, and `random` picks a point on it.
  const total = choices.reduce((sum, call) => sum + call.weight, 0);
  let at = random() * total;
  for (const call of choices) {
    at -= call.weight;
    if (at < 0) return call;
  }
  return choices[choices.length - 1];
}

/** The ring Ring hunt starts on: the middle one. */
export const defaultRing = (target = TEN_RING_TARGET) => {
  const { min, max } = ringRange(target);
  return Math.floor((min + max) / 2);
};

/**
 * Any value in, a usable game setting out. An unknown game becomes the
 * target's ordinary one (Bullseye on the ring target, which is also what a
 * session saved before games existed is), and a ring outside the target is
 * pulled back onto it.
 * @param {unknown} game
 * @param {{ ringCount: number }} [target]
 * @returns {{ id: 'bullseye' } | { id: 'ring', ring: number } | { id: 'zones' } | { id: 'call' | 'countdown' | 'clear', voice: boolean }}
 */
export function cleanGame(game, target = TEN_RING_TARGET) {
  // A game the target cannot play (Ring hunt on the deer) becomes the target's ordinary one.
  const allowed = availableGames(target);
  const id = game && typeof game === 'object' && allowed.includes(game.id) ? game.id : allowed[0];
  if (id === 'ring') {
    const ring = Number.isFinite(game.ring) ? Math.round(game.ring) : defaultRing(target);
    const { min, max } = ringRange(target);
    return { id: 'ring', ring: Math.min(max, Math.max(min, ring)) };
  }
  // voice: whether each call, or each hit, is also said out loud.
  if (STATEFUL.includes(id)) return { id, voice: game.voice !== false };
  return { id };
}

/** The rings next to a ring that exist on the target, lowest first. */
export function neighbourRings(ring, target = TEN_RING_TARGET) {
  const { min, max } = ringRange(target);
  return [ring - 1, ring + 1].filter((n) => n >= min && n <= max);
}

// --- 301 ---

/** The points still left in 301, from a hit's `call`. Anything that is not a sensible number means the start. */
export function countdownLeft(call) {
  const left = typeof call === 'string' && call !== '' ? Number(call) : NaN;
  return Number.isInteger(left) && left >= 0 && left <= COUNTDOWN_START ? left : COUNTDOWN_START;
}

/** One hit in 301. zone: 'counted', 'bust' (worth more than was left), 'out' (reached exactly 0) or 'off'. */
function judgeCountdown(place, target, call) {
  const zone = zoneAt(target, place.x * target.unitMm, place.y * target.unitMm);
  if (!zone) return { ring: 0, zone: 'off', zoneName: null, points: 0, max: 0 };
  const left = countdownLeft(call);
  if (zone.points > left) return { ring: 0, zone: 'bust', zoneName: zone.name, points: 0, max: 0 };
  return { ring: 0, zone: zone.points === left ? 'out' : 'counted', zoneName: zone.name, points: zone.points, max: 0 };
}

// --- Clear the stall ---

/** Which things are down, from a hit's `call`: one character for each of the target's things, '1' for down. */
function clearState(call, target) {
  const count = (target.things ?? []).length;
  return typeof call === 'string' && call.length === count && /^[01]*$/.test(call) ? call : '0'.repeat(count);
}

/** One hit in Clear the stall. zone: 'down' (knocked one down), 'again' (it was down already) or 'off'. */
function judgeClear(place, target, call) {
  const x = place.x * target.unitMm;
  const y = place.y * target.unitMm;
  const things = target.things ?? [];
  const index = things.findIndex((thing) => shapeContains(thing.shape, x, y));
  if (index < 0) return { ring: 0, zone: 'off', zoneName: null, points: 0, max: 0 };
  const thing = things[index];
  const down = clearState(call, target)[index] === '1';
  return { ring: 0, zone: down ? 'again' : 'down', zoneName: thing.name, thing: thing.id, points: down ? 0 : thing.points, max: 0 };
}

/** The shapes of the things that are down, for drawing them as gone. */
export function downShapes(target, game, call) {
  if (cleanGame(game, target).id !== 'clear') return [];
  const state = clearState(call, target);
  return (target.things ?? []).filter((thing, i) => state[i] === '1').map((thing) => thing.shape);
}

// --- where a game has got to ---

/**
 * What the first hit of a session is judged against (see `call` at the top of
 * this file), or null for a game that does not keep track of anything.
 */
export function firstCall(target, game, random = Math.random) {
  const rules = cleanGame(game, target);
  if (rules.id === 'call') return pickCall(target, null, random)?.id ?? null;
  if (rules.id === 'countdown') return String(COUNTDOWN_START);
  if (rules.id === 'clear') return clearState(null, target);
  return null;
}

/**
 * What the next hit is judged against, after a hit.
 * @param {string | null} call what this hit was judged against
 * @param {{ zone: string, points: number, thing?: string }} judged this hit, from judgeHit
 */
export function callAfter(target, game, call, judged, random = Math.random) {
  const rules = cleanGame(game, target);
  if (rules.id === 'call') return judged.zone === 'called' ? (pickCall(target, call, random)?.id ?? call) : call;
  if (rules.id === 'countdown') return String(countdownLeft(call) - judged.points);
  if (rules.id === 'clear') {
    const state = clearState(call, target);
    if (judged.zone !== 'down') return state;
    const index = target.things.findIndex((thing) => thing.id === judged.thing);
    return state.slice(0, index) + '1' + state.slice(index + 1);
  }
  return null;
}

/** How much is left to do: points in 301, things standing in Clear the stall. Null in other games. */
export function leftToDo(target, game, call) {
  const rules = cleanGame(game, target);
  if (rules.id === 'countdown') return countdownLeft(call);
  if (rules.id === 'clear') return clearState(call, target).split('0').length - 1;
  return null;
}

/** Whether the game is finished: 301 has reached 0, or nothing on the stall is left standing. */
export function isOver(target, game, call) {
  const rules = cleanGame(game, target);
  if (rules.id === 'clear' && !(target.things ?? []).length) return false;
  return leftToDo(target, rules, call) === 0;
}

/** The big line on the session screen: what to hit, or how much is left. Null when the game has none. */
export function callBanner(target, game, call) {
  const rules = cleanGame(game, target);
  if (rules.id === 'call') {
    const called = callables(target).find((item) => item.id === call);
    return called ? { label: 'Hit', text: called.name } : null;
  }
  if (rules.id === 'countdown') return { label: 'Left', text: String(countdownLeft(call)) };
  if (rules.id === 'clear') return { label: 'Still standing', text: String(leftToDo(target, rules, call)) };
  return null;
}

/**
 * What to say out loud after a hit (or at the start, with no hit yet), or null
 * for nothing. Whoever is aiming is looking at the target, not at the phone.
 * @param {object | null} judged the hit just judged, or null at the start
 * @param {string | null} next what the next hit will be judged against
 */
export function spokenLine(target, game, judged, next) {
  const rules = cleanGame(game, target);
  if (rules.id === 'call') {
    // Only a new call is said: the first one, and the next after each call is hit.
    if (judged && judged.zone !== 'called') return null;
    return callBanner(target, rules, next)?.text ?? null;
  }
  if (!judged) return null;
  if (judged.zone === 'off') return 'Miss';
  const left = leftToDo(target, rules, next);
  if (rules.id === 'countdown') {
    if (judged.zone === 'bust') return `Bust. ${left} left`;
    if (judged.zone === 'out') return `${judged.zoneName}. Game!`;
    return `${judged.zoneName}. ${left} left`;
  }
  if (rules.id === 'clear') {
    if (judged.zone === 'again') return `That ${judged.zoneName.toLowerCase()} is already down`;
    return left === 0 ? `${judged.zoneName}. All clear!` : `${judged.zoneName}. ${left} left`;
  }
  return null;
}

/** What the diamond marker on the hit map stands for in a game, or null when the game has no such hit. */
export function goalMarkLabel(game, target = TEN_RING_TARGET) {
  const rules = cleanGame(game, target);
  if (rules.id === 'ring') return `On ${ringWords(rules.ring, target)}`;
  if (rules.id === 'call') return 'Called and hit';
  if (rules.id === 'clear') return 'Knocked one down';
  return null;
}

/** The zones (see judgeHit) that count as hitting what the game asks for. */
export const GOAL_ZONES = Object.freeze(['on', 'called', 'down']);

/**
 * One hit in Called shot.
 * zone: 'called' when it is on the spot that was being called; 'wrong' when it
 * is on the target somewhere else; 'off' for a miss; or the id of a zone that
 * must not be hit, which costs its points whatever was called.
 */
function judgeCall(place, target, callId) {
  const called = callables(target).find((item) => item.id === callId) ?? null;
  if (target.kind === 'zones') {
    const x = place.x * target.unitMm;
    const y = place.y * target.unitMm;
    const zone = zoneAt(target, x, y);
    if (zone && zone.points < 0) return { ring: 0, zone: zone.id, zoneName: zone.name, points: zone.points, max: CALL_POINTS };
    if (called && shapeContains(called.shape, x, y)) return { ring: 0, zone: 'called', zoneName: called.name, points: CALL_POINTS, max: CALL_POINTS };
    return { ring: 0, zone: zone ? 'wrong' : 'off', zoneName: zone ? zone.name : null, points: 0, max: CALL_POINTS };
  }
  const ring = scoreHit(place, target);
  if (called && ring === called.ring) return { ring, zone: 'called', zoneName: called.name, points: CALL_POINTS, max: CALL_POINTS };
  return { ring, zone: ring > 0 ? 'wrong' : 'off', zoneName: ring > 0 ? `Ring ${ring}` : null, points: 0, max: CALL_POINTS };
}

/**
 * What one hit is worth in a game.
 * @param {{ x: number, y: number }} place position on the target (see calibration/scoring.js)
 * @param {{ ringCount: number }} target
 * @param {unknown} game
 * @param {string | null} [call] where the game had got to when the hit landed (see `call` at the top of this file)
 * @returns {{ ring: number, zone: string, zoneName?: string | null, points: number, max: number }}
 *   ring: the ring it landed on, 0 when off the target (always 0 on a zone target). zone: for Ring hunt,
 *   'on' | 'near' | 'far' | 'off' compared with the chosen ring; for Bullseye, 'ring' or 'off'; on a zone
 *   target, the zone's id or 'off'. max: the most a hit can be worth.
 */
export function judgeHit(place, target, game, call = null) {
  const rules = cleanGame(game, target);
  if (rules.id === 'call') return judgeCall(place, target, call);
  if (rules.id === 'countdown') return judgeCountdown(place, target, call);
  if (rules.id === 'clear') return judgeClear(place, target, call);
  if (target.kind === 'zones' && rules.id === 'ring') {
    // Ring hunt on a zone target: the rings are the zones it lists as rings; the rest of the target is "elsewhere".
    const here = zoneAt(target, place.x * target.unitMm, place.y * target.unitMm);
    const ring = here ? (target.rings.find((item) => item.zone === here.id)?.value ?? 0) : 0;
    const zone = !here ? 'off' : ring === rules.ring ? 'on' : ring && Math.abs(ring - rules.ring) === 1 ? 'near' : 'far';
    return { ring, zone, zoneName: here ? here.name : null, points: RING_HUNT_POINTS[zone], max: RING_HUNT_POINTS.on };
  }
  if (target.kind === 'zones') {
    const zone = zoneAt(target, place.x * target.unitMm, place.y * target.unitMm);
    return { ring: 0, zone: zone ? zone.id : 'off', zoneName: zone ? zone.name : null, points: zone ? zone.points : 0, max: target.maxPoints };
  }
  const ring = scoreHit(place, target);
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
 * @param {{ x: number, y: number, call?: string }[]} places call: in Called shot, what was being called (see judgeHit)
 * @param {{ ringCount: number }} target
 * @param {unknown} game
 * @returns {{ hits: number, score: number, maxScore: number, accuracyPct: number | null, onGoal: number | null, onTarget: number, zoneCounts: Record<string, number>, left: number | null, finished: boolean | null }}
 *   onGoal: hits on the chosen ring in Ring hunt, calls hit in Called shot, or things knocked down in Clear the stall; null otherwise.
 *   onTarget: hits that were not misses. zoneCounts: hits by zone (see judgeHit), misses under 'off'.
 *   left, finished: in 301 the points still to go, in Clear the stall the things still standing, and whether the game was finished; null otherwise.
 *   In those two games maxScore is the whole game (301, or everything on the stall), so accuracyPct is how far through it the session got.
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
    const judged = judgeHit(place, target, rules, place.call);
    score += judged.points;
    maxScore += judged.max;
    if (GOAL_ZONES.includes(judged.zone)) onGoal += 1;
    if (judged.zone !== 'off') onTarget += 1;
    zoneCounts[judged.zone] = (zoneCounts[judged.zone] ?? 0) + 1;
  }
  let left = null;
  let finished = null;
  if (rules.id === 'countdown') {
    maxScore = COUNTDOWN_START;
    left = Math.max(0, COUNTDOWN_START - score);
    finished = left === 0;
  }
  if (rules.id === 'clear') {
    const things = target.things ?? [];
    maxScore = things.reduce((sum, thing) => sum + thing.points, 0);
    left = things.length - onGoal;
    finished = things.length > 0 && left === 0;
  }
  return {
    hits: places.length,
    score,
    maxScore,
    // A score below zero (hits on something that must not be hit) reads as 0%.
    accuracyPct: maxScore === 0 ? null : Math.round((Math.max(0, score) / maxScore) * 100),
    onGoal: ['ring', 'call', 'clear'].includes(rules.id) ? onGoal : null,
    onTarget,
    zoneCounts,
    left,
    finished,
  };
}

/** "Bullseye", "Ring hunt · ring 5", or the target's own name when it is made of zones. */
export function gameLabel(game, target = TEN_RING_TARGET) {
  const rules = cleanGame(game, target);
  if (rules.id === 'call') return target.kind === 'zones' ? `${target.name} · ${GAMES.call.name}` : GAMES.call.name;
  if (rules.id === 'countdown' || rules.id === 'clear') return `${target.name} · ${GAMES[rules.id].name}`;
  if (target.kind === 'zones' && rules.id === 'ring') return `${target.name} · ${GAMES.ring.name} ${ringShort(rules.ring, target)}`;
  if (target.kind === 'zones') return target.name;
  return rules.id === 'ring' ? `${GAMES.ring.name} · ring ${rules.ring}` : GAMES.bullseye.name;
}

/** The rules of a game as set, in one line. */
export function gameRules(game, target = TEN_RING_TARGET) {
  if (cleanGame(game, target).id === 'call') {
    const avoid = (target.zones ?? []).filter((zone) => zone.points < 0);
    const cost = avoid.length ? ` ${avoid.map((zone) => zone.name).join(', ')} still costs ${-avoid[0].points}.` : '';
    return `The app calls ${target.kind === 'zones' ? 'a spot' : 'a ring'}. ${CALL_POINTS} points for hitting it; a shot anywhere else scores 0, and the call stays until it is hit.${cost}`;
  }
  const set = cleanGame(game, target);
  if (set.id === 'countdown') {
    return `Start at ${COUNTDOWN_START}. Each shot takes its score off, doubles and trebles included. A shot worth more than is left is a bust and takes nothing off. Reach exactly 0 to finish.`;
  }
  if (set.id === 'clear') {
    const worth = target.zones.map((zone) => `${zone.name.toLowerCase()} ${zone.points}`).join(', ');
    return `Everything on the stall counts once: the first hit knocks it down and scores its points (${worth}), and hitting it again scores nothing. Knock all ${target.things.length} down to finish.`;
  }
  if (target.kind === 'zones' && set.id !== 'ring') {
    // A target with many pieces states its rules itself, in a sentence.
    if (target.rules) return target.rules;
    return `${target.zones.map((zone) => `${zone.name} ${signedPoints(zone.points)}`).join(', ')}. A miss scores 0.${target.decorNote ? ` ${target.decorNote}` : ''}`;
  }
  const rules = cleanGame(game, target);
  if (rules.id !== 'ring') return `${target.ringCount} points in the centre, down to 1 on the outer ring.`;
  const near = neighbourRings(rules.ring, target);
  const nearText = near.map((ring) => ringWords(ring, target)).join(' and ').replace(/^ring (\d+) and ring (\d+)$/, 'rings $1 and $2');
  const p = RING_HUNT_POINTS;
  return `${p.on} points on ${ringWords(rules.ring, target)}, ${p.near} on ${nearText}, ${p.far} anywhere else on the target.`;
}

/**
 * One hit in words, for the live line and the hit list.
 * "on your ring · 10 points", "ring 6, next to yours · 5 points", "ring 9 · 9 points".
 */
export function describeJudged(judged, game, target = TEN_RING_TARGET) {
  const rules = cleanGame(game, target);
  const points = `${signedPoints(judged.points)} point${Math.abs(judged.points) === 1 ? '' : 's'}`;
  if (rules.id === 'call') {
    if (judged.zone === 'called') return `${judged.zoneName}, as called · ${points}`;
    if (judged.zone === 'wrong') return `${judged.zoneName}, not the one called · ${points}`;
    if (judged.zone === 'off') return `missed · ${points}`;
    return `${judged.zoneName} · ${points}`;
  }
  if (rules.id === 'countdown') {
    if (judged.zone === 'off') return `missed · ${points}`;
    if (judged.zone === 'bust') return `${judged.zoneName}, a bust: more than was left · ${points}`;
    return `${judged.zoneName} · ${points}${judged.zone === 'out' ? ', and out' : ''}`;
  }
  if (rules.id === 'clear') {
    if (judged.zone === 'off') return `missed · ${points}`;
    return judged.zone === 'again' ? `${judged.zoneName}, already down · ${points}` : `${judged.zoneName} down · ${points}`;
  }
  if (rules.id === 'zones') return judged.zone === 'off' ? `missed · ${points}` : `${judged.zoneName} · ${points}`;
  if (judged.zone === 'off') return rules.id === 'ring' ? `off the target · ${points}` : 'outside the rings';
  if (rules.id !== 'ring') return `ring ${judged.ring}`;
  if (judged.zone === 'on') return `on your ring · ${points}`;
  // On a zone target, a hit that is on no ring at all is named by where it is ("rest of the figure").
  const here = judged.ring ? ringWords(judged.ring, target) : (judged.zoneName ?? 'the target').toLowerCase();
  if (judged.zone === 'near') return `${here}, next to yours · ${points}`;
  return `${here} · ${points}`;
}

/**
 * How long a call took to hit, on average, in milliseconds: the time from one
 * called spot being hit to the next one being hit. Null with fewer than two
 * calls hit. The first call is left out, since its clock starts while the
 * session is still settling.
 * @param {{ tMs: number, targetX: number, targetY: number, call?: string }[]} hits in order
 */
export function averageCallMs(hits, target, game) {
  if (cleanGame(game, target).id !== 'call') return null;
  const times = hits.filter((hit) => judgeHit({ x: hit.targetX, y: hit.targetY }, target, game, hit.call).zone === 'called').map((hit) => hit.tMs);
  if (times.length < 2) return null;
  return (times[times.length - 1] - times[0]) / (times.length - 1);
}

// --- remembering the choice on this device ---
//
// Each target remembers its own game, and how that game is set. Choosing Ring
// hunt on the ring target says nothing about the silhouette, though both can
// play it. (Until 2026-11-29 there was one choice for every target: it
// followed whoever changed target, wherever the new target could play it.)

const KEY = 'laserrange.games.v2';
/** The one choice for every target, as it was kept before. */
const OLD_KEY = 'laserrange.game.v1';

function defaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** Every target's remembered game, by the target's id. Empty when nothing is kept or it cannot be read. */
function readChoices(storage) {
  try {
    const kept = JSON.parse(storage?.getItem(KEY) ?? 'null');
    return kept && typeof kept === 'object' && !Array.isArray(kept) ? kept : {};
  } catch {
    return {};
  }
}

/** The game chosen for this target last time on this device, or the target's ordinary one. */
export function loadGame(storage = defaultStorage(), target = TEN_RING_TARGET) {
  return cleanGame(readChoices(storage)[target.id], target);
}

/** Remembers the game for this target only. Returns false when the browser would not store it (the choice still holds until the app is closed). */
export function saveGame(game, storage = defaultStorage(), target = TEN_RING_TARGET) {
  try {
    if (!storage) return false;
    storage.setItem(KEY, JSON.stringify({ ...readChoices(storage), [target.id]: cleanGame(game, target) }));
    return true;
  } catch {
    return false;
  }
}

/**
 * Carries the one choice kept before over to the target it was last used on,
 * once. Other targets start on their ordinary game.
 * @param {object} target the target chosen on this device when the app starts
 */
export function carryOverGame(target, storage = defaultStorage()) {
  try {
    const old = storage?.getItem(OLD_KEY);
    if (old === null || old === undefined) return;
    if (storage.getItem(KEY) === null) saveGame(JSON.parse(old), storage, target);
    storage.removeItem?.(OLD_KEY);
  } catch {
    // An old choice that cannot be read is not worth carrying over.
  }
}
