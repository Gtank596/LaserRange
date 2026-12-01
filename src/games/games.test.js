import { describe, expect, it } from 'vitest';
import { TEN_RING_TARGET } from '../calibration/scoring.js';
import { summarizeSession } from '../sessions/metrics.js';
import { getTarget } from '../calibration/targets.js';
import {
  availableGames,
  averageCallMs,
  carryOverGame,
  callables,
  callAfter,
  callBanner,
  cleanGame,
  countdownLeft,
  defaultRing,
  describeJudged,
  downShapes,
  firstCall,
  gameLabel,
  gameRules,
  goalMarkLabel,
  goalShape,
  isOver,
  judgeHit,
  leftToDo,
  loadGame,
  neighbourRings,
  pickCall,
  ringRange,
  ringShort,
  ringWords,
  saveGame,
  scoreGame,
  spokenLine,
} from './games.js';

const T = TEN_RING_TARGET;
/** A point in the middle of a ring's band, straight to the right of the centre. */
const onRing = (ring) => ({ x: (T.ringCount - ring + 0.5) / T.ringCount, y: 0 });
const OFF = { x: 1.2, y: 0 };
const HUNT_5 = { id: 'ring', ring: 5 };

describe('cleanGame', () => {
  it('treats anything unknown as Bullseye, which is what an old session is', () => {
    expect(cleanGame(undefined)).toEqual({ id: 'bullseye' });
    expect(cleanGame({ id: 'darts' })).toEqual({ id: 'bullseye' });
    expect(cleanGame('ring')).toEqual({ id: 'bullseye' });
    expect(cleanGame({ id: 'bullseye', ring: 4 })).toEqual({ id: 'bullseye' });
  });

  it('keeps a ring on the target', () => {
    expect(cleanGame({ id: 'ring', ring: 7 })).toEqual({ id: 'ring', ring: 7 });
    expect(cleanGame({ id: 'ring', ring: 0 })).toEqual({ id: 'ring', ring: 1 });
    expect(cleanGame({ id: 'ring', ring: 99 })).toEqual({ id: 'ring', ring: 10 });
    expect(cleanGame({ id: 'ring', ring: 4.6 })).toEqual({ id: 'ring', ring: 5 });
    expect(cleanGame({ id: 'ring' })).toEqual({ id: 'ring', ring: defaultRing(T) });
    expect(cleanGame({ id: 'ring', ring: 9 }, { ringCount: 6 })).toEqual({ id: 'ring', ring: 6 });
  });
});

describe('judgeHit in Bullseye', () => {
  it('is the ring’s own value', () => {
    expect(judgeHit(onRing(10), T, { id: 'bullseye' })).toEqual({ ring: 10, zone: 'ring', points: 10, max: 10 });
    expect(judgeHit(onRing(3), T, undefined)).toMatchObject({ ring: 3, points: 3 });
    expect(judgeHit(OFF, T, { id: 'bullseye' })).toEqual({ ring: 0, zone: 'off', points: 0, max: 10 });
  });
});

describe('judgeHit in Ring hunt', () => {
  it('gives 10 on the chosen ring, 5 next to it, 3 elsewhere on the target and 0 off it', () => {
    expect(judgeHit(onRing(5), T, HUNT_5)).toEqual({ ring: 5, zone: 'on', points: 10, max: 10 });
    expect(judgeHit(onRing(4), T, HUNT_5)).toMatchObject({ zone: 'near', points: 5 });
    expect(judgeHit(onRing(6), T, HUNT_5)).toMatchObject({ zone: 'near', points: 5 });
    expect(judgeHit(onRing(7), T, HUNT_5)).toMatchObject({ zone: 'far', points: 3 });
    expect(judgeHit(onRing(1), T, HUNT_5)).toMatchObject({ zone: 'far', points: 3 });
    expect(judgeHit(OFF, T, HUNT_5)).toMatchObject({ ring: 0, zone: 'off', points: 0 });
  });

  it('makes the centre worth only 3 when the chosen ring is far from it', () => {
    expect(judgeHit({ x: 0, y: 0 }, T, HUNT_5)).toMatchObject({ ring: 10, zone: 'far', points: 3 });
  });

  it('works at the edges of the target, where a ring has one neighbour', () => {
    expect(judgeHit({ x: 0, y: 0 }, T, { id: 'ring', ring: 10 })).toMatchObject({ zone: 'on', points: 10 });
    expect(judgeHit(onRing(9), T, { id: 'ring', ring: 10 })).toMatchObject({ zone: 'near' });
    expect(judgeHit(onRing(1), T, { id: 'ring', ring: 1 })).toMatchObject({ zone: 'on' });
    expect(judgeHit(OFF, T, { id: 'ring', ring: 1 })).toMatchObject({ zone: 'off', points: 0 });
    expect(neighbourRings(10, T)).toEqual([9]);
    expect(neighbourRings(1, T)).toEqual([2]);
    expect(neighbourRings(5, T)).toEqual([4, 6]);
  });

  it('counts a hit exactly on a ring line for the higher ring, as Bullseye does', () => {
    // Ring 5 runs from 0.5 to 0.6 of the radius: 0.5 is the line shared with ring 6.
    expect(judgeHit({ x: 0.5, y: 0 }, T, HUNT_5).ring).toBe(6);
    expect(judgeHit({ x: 0.6, y: 0 }, T, HUNT_5)).toMatchObject({ ring: 5, zone: 'on' });
  });
});

describe('scoreGame', () => {
  const places = [onRing(5), onRing(5), onRing(6), onRing(10), OFF];

  it('adds up Ring hunt points and counts the hits on the chosen ring', () => {
    expect(scoreGame(places, T, HUNT_5)).toEqual({ hits: 5, score: 28, maxScore: 50, accuracyPct: 56, onGoal: 2, onTarget: 4, zoneCounts: { on: 2, near: 1, far: 1, off: 1 }, left: null, finished: null });
  });

  it('scores the same hits as Bullseye when that is the game', () => {
    expect(scoreGame(places, T, { id: 'bullseye' })).toEqual({ hits: 5, score: 26, maxScore: 50, accuracyPct: 52, onGoal: null, onTarget: 4, zoneCounts: { ring: 4, off: 1 }, left: null, finished: null });
  });

  it('has no accuracy with no hits', () => {
    expect(scoreGame([], T, HUNT_5)).toMatchObject({ hits: 0, score: 0, accuracyPct: null, onGoal: 0 });
  });
});

describe('a session’s totals', () => {
  const hits = [onRing(5), onRing(6), onRing(10)].map((place) => ({ targetX: place.x, targetY: place.y, score: 0 }));

  it('follow the session’s game', () => {
    const hunt = summarizeSession({ hits, scored: true, targetId: null, game: HUNT_5 });
    expect(hunt).toMatchObject({ score: 18, maxScore: 30, accuracyPct: 60, onGoal: 1, game: HUNT_5 });
  });

  it('are Bullseye totals for a session saved before games existed', () => {
    const old = summarizeSession({ hits, scored: true, targetId: null });
    expect(old).toMatchObject({ score: 21, maxScore: 30, accuracyPct: 70, onGoal: null, game: { id: 'bullseye' } });
  });

  it('carry no game when the session was not scored', () => {
    expect(summarizeSession({ hits, scored: false, targetId: null, game: HUNT_5 })).toMatchObject({ scored: false, score: null, game: null });
  });
});

describe('words', () => {
  it('names a game as set', () => {
    expect(gameLabel({ id: 'bullseye' })).toBe('Bullseye');
    expect(gameLabel(HUNT_5)).toBe('Ring hunt · ring 5');
    expect(gameLabel(undefined)).toBe('Bullseye');
  });

  it('states the rules, with one neighbour at the edges', () => {
    expect(gameRules(HUNT_5)).toBe('10 points on ring 5, 5 on rings 4 and 6, 3 anywhere else on the target.');
    expect(gameRules({ id: 'ring', ring: 10 })).toBe('10 points on ring 10, 5 on ring 9, 3 anywhere else on the target.');
    expect(gameRules({ id: 'bullseye' })).toBe('10 points in the centre, down to 1 on the outer ring.');
  });

  it('describes a hit', () => {
    expect(describeJudged(judgeHit(onRing(5), T, HUNT_5), HUNT_5)).toBe('on your ring · 10 points');
    expect(describeJudged(judgeHit(onRing(6), T, HUNT_5), HUNT_5)).toBe('ring 6, next to yours · 5 points');
    expect(describeJudged(judgeHit(onRing(9), T, HUNT_5), HUNT_5)).toBe('ring 9 · 3 points');
    expect(describeJudged(judgeHit(OFF, T, HUNT_5), HUNT_5)).toBe('off the target · 0 points');
    expect(describeJudged(judgeHit(onRing(9), T, null), null)).toBe('ring 9');
    expect(describeJudged(judgeHit(OFF, T, null), null)).toBe('outside the rings');
  });
});

describe('remembering the game', () => {
  const memory = () => {
    const items = new Map();
    return { items, getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, value), removeItem: (key) => items.delete(key) };
  };
  const rings = getTarget('lr-10');
  const figure = getTarget('silhouette');
  const darts = getTarget('darts');

  it('starts on Bullseye and keeps what was chosen', () => {
    const storage = memory();
    expect(loadGame(storage)).toEqual({ id: 'bullseye' });
    expect(saveGame({ id: 'ring', ring: 3 }, storage)).toBe(true);
    expect(loadGame(storage)).toEqual({ id: 'ring', ring: 3 });
  });

  it('keeps a game for each target: choosing Ring hunt on the rings does not choose it on the silhouette', () => {
    const storage = memory();
    saveGame({ id: 'ring', ring: 3 }, storage, rings);
    expect(loadGame(storage, rings)).toEqual({ id: 'ring', ring: 3 });
    expect(loadGame(storage, figure)).toEqual({ id: 'zones' }); // its ordinary game, though it can play Ring hunt
    saveGame({ id: 'ring', ring: 11 }, storage, figure);
    saveGame({ id: 'countdown', voice: false }, storage, darts);
    expect(loadGame(storage, rings)).toEqual({ id: 'ring', ring: 3 });
    expect(loadGame(storage, figure)).toEqual({ id: 'ring', ring: 11 });
    expect(loadGame(storage, darts)).toEqual({ id: 'countdown', voice: false });
    expect(loadGame(storage, getTarget('carnival'))).toEqual({ id: 'zones' });
  });

  it('carries the one choice kept before over to the target it was last used on, once', () => {
    const storage = memory();
    storage.setItem('laserrange.game.v1', JSON.stringify({ id: 'call', voice: false }));
    carryOverGame(darts, storage);
    expect(loadGame(storage, darts)).toEqual({ id: 'call', voice: false });
    expect(loadGame(storage, rings)).toEqual({ id: 'bullseye' });
    expect(storage.items.has('laserrange.game.v1')).toBe(false);
    // Nothing left to carry: a later start changes nothing.
    saveGame({ id: 'zones' }, storage, darts);
    carryOverGame(darts, storage);
    expect(loadGame(storage, darts)).toEqual({ id: 'zones' });
  });

  it('does not let an old choice replace ones already kept by target', () => {
    const storage = memory();
    saveGame({ id: 'ring', ring: 3 }, storage, rings);
    storage.setItem('laserrange.game.v1', JSON.stringify({ id: 'bullseye' }));
    carryOverGame(rings, storage);
    expect(loadGame(storage, rings)).toEqual({ id: 'ring', ring: 3 });
  });

  it('falls back to the ordinary game for anything damaged, and says when it cannot store', () => {
    const storage = memory();
    storage.setItem('laserrange.games.v2', 'oops');
    expect(loadGame(storage)).toEqual({ id: 'bullseye' });
    storage.setItem('laserrange.games.v2', '[1, 2]');
    expect(loadGame(storage, darts)).toEqual({ id: 'zones' });
    storage.setItem('laserrange.game.v1', 'oops');
    expect(() => carryOverGame(darts, storage)).not.toThrow();
    expect(loadGame(null)).toEqual({ id: 'bullseye' });
    expect(saveGame(HUNT_5, null)).toBe(false);
    expect(() => carryOverGame(darts, null)).not.toThrow();
  });
});

describe('Called shot', () => {
  const dots = getTarget('dots');
  const rescue = getTarget('rescue');
  const deer = getTarget('deer');
  const CALL = { id: 'call' };
  // Saved hits are in target units: millimetres over the target's unitMm.
  const at = (target, xMm, yMm) => ({ x: xMm / target.unitMm, y: yMm / target.unitMm });

  it('is offered on the ring target, Rescue and Five dots, and not on the deer', () => {
    expect(availableGames(T)).toEqual(['bullseye', 'ring', 'call']);
    expect(availableGames(dots)).toEqual(['zones', 'call']);
    expect(availableGames(rescue)).toEqual(['zones', 'call']);
    expect(availableGames(deer)).toEqual(['zones']);
    expect(cleanGame(CALL, deer)).toEqual({ id: 'zones' });
    expect(cleanGame(CALL, dots)).toEqual({ id: 'call', voice: true });
    expect(cleanGame({ id: 'call', voice: false }, T)).toEqual({ id: 'call', voice: false });
  });

  it('can call every ring, every dot, and each marked spot on the threat', () => {
    expect(callables(T).map((call) => call.name)).toEqual(['Ring 1', 'Ring 2', 'Ring 3', 'Ring 4', 'Ring 5', 'Ring 6', 'Ring 7', 'Ring 8', 'Ring 9', 'Ring 10']);
    expect(callables(dots).map((call) => call.name)).toEqual(['Top left', 'Top right', 'Middle', 'Bottom left', 'Bottom right']);
    expect(callables(rescue).map((call) => call.name)).toEqual(['Head', 'Shoulder', 'Elbow', 'Hip']);
    expect(callables(deer)).toEqual([]);
  });

  it('never calls the same spot twice running', () => {
    let previous = null;
    let seed = 1;
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const seen = new Set();
    for (let i = 0; i < 200; i++) {
      const call = pickCall(dots, previous, random);
      expect(call.id).not.toBe(previous);
      seen.add(call.id);
      previous = call.id;
    }
    expect(seen.size).toBe(5);
    expect(pickCall(dots, null, () => 0.999999).id).toBe('dot-5');
    expect(pickCall(deer)).toBeNull();
  });

  it('gives 10 for the called ring and nothing for any other', () => {
    expect(judgeHit(onRing(7), T, CALL, 'ring-7')).toMatchObject({ ring: 7, zone: 'called', points: 10, max: 10 });
    expect(judgeHit(onRing(6), T, CALL, 'ring-7')).toMatchObject({ ring: 6, zone: 'wrong', points: 0 });
    expect(judgeHit({ x: 0, y: 0 }, T, CALL, 'ring-7')).toMatchObject({ zone: 'wrong', points: 0 }); // the centre is no better
    expect(judgeHit(OFF, T, CALL, 'ring-7')).toMatchObject({ zone: 'off', points: 0 });
  });

  it('gives 10 anywhere in the called dot, and nothing in another dot', () => {
    // dot-1 is top left, centred 45 mm left and 70 mm up, 22 mm in radius.
    expect(judgeHit(at(dots, -45, -70), dots, CALL, 'dot-1')).toMatchObject({ zone: 'called', points: 10 });
    expect(judgeHit(at(dots, -45, -50), dots, CALL, 'dot-1')).toMatchObject({ zone: 'called', points: 10 }); // near its edge
    expect(judgeHit(at(dots, 45, -70), dots, CALL, 'dot-1')).toMatchObject({ zone: 'wrong', points: 0 });
    expect(judgeHit(at(dots, 0, -35), dots, CALL, 'dot-1')).toMatchObject({ zone: 'off', points: 0 });
  });

  it('still takes points away for the friend on Rescue, whatever was called', () => {
    expect(judgeHit(at(rescue, -18, -78), rescue, CALL, 'spot-1')).toMatchObject({ zone: 'called', points: 10 });
    expect(judgeHit(at(rescue, -18, -78), rescue, CALL, 'spot-4')).toMatchObject({ zone: 'wrong', points: 0 }); // the head spot when the hip was called
    expect(judgeHit(at(rescue, 20, -58), rescue, CALL, 'spot-1')).toMatchObject({ zone: 'friend', points: -10 });
  });

  it('adds up a run of calls and counts the ones hit', () => {
    const run = [
      { ...onRing(7), call: 'ring-7' },
      { ...onRing(3), call: 'ring-2' },
      { ...onRing(2), call: 'ring-2' },
      { ...OFF, call: 'ring-9' },
    ];
    expect(scoreGame(run, T, CALL)).toMatchObject({ hits: 4, score: 20, maxScore: 40, accuracyPct: 50, onGoal: 2, onTarget: 3 });
  });

  it('works out the average time from one call being hit to the next', () => {
    const hit = (tMs, ring, call) => ({ tMs, targetX: onRing(ring).x, targetY: 0, call });
    const hits = [hit(3000, 7, 'ring-7'), hit(4000, 5, 'ring-2'), hit(6000, 2, 'ring-2'), hit(10000, 9, 'ring-9')];
    // Calls hit at 3 s, 6 s and 10 s: two gaps, 7 s in all.
    expect(averageCallMs(hits, T, CALL)).toBe(3500);
    expect(averageCallMs(hits.slice(0, 2), T, CALL)).toBeNull();
    expect(averageCallMs(hits, T, { id: 'bullseye' })).toBeNull();
    expect(summarizeSession({ hits, scored: true, targetId: 'lr-10', game: CALL })).toMatchObject({ score: 30, onGoal: 3, avgCallMs: 3500 });
  });

  it('names the game and states its rules', () => {
    expect(gameLabel(CALL, T)).toBe('Called shot');
    expect(gameLabel(CALL, dots)).toBe('Five dots · Called shot');
    expect(gameRules(CALL, T)).toBe('The app calls a ring. 10 points for hitting it; a shot anywhere else scores 0, and the call stays until it is hit.');
    expect(gameRules(CALL, rescue)).toBe('The app calls a spot. 10 points for hitting it; a shot anywhere else scores 0, and the call stays until it is hit. The friend still costs 10.');
  });

  it('describes a hit', () => {
    expect(describeJudged(judgeHit(onRing(7), T, CALL, 'ring-7'), CALL, T)).toBe('Ring 7, as called · 10 points');
    expect(describeJudged(judgeHit(onRing(6), T, CALL, 'ring-7'), CALL, T)).toBe('Ring 6, not the one called · 0 points');
    expect(describeJudged(judgeHit(OFF, T, CALL, 'ring-7'), CALL, T)).toBe('missed · 0 points');
    expect(describeJudged(judgeHit(at(rescue, 20, -58), rescue, CALL, 'spot-1'), CALL, rescue)).toBe('The friend · −10 points');
    expect(describeJudged(judgeHit(at(dots, 0, 0), dots, CALL, 'dot-3'), CALL, dots)).toBe('Middle, as called · 10 points');
  });
});

// Saved hits are in target units: millimetres over the target's unitMm.
const mm = (target, x, y) => ({ x: x / target.unitMm, y: y / target.unitMm });

/** Plays hits in order as a session does: each is judged against where the game had got to, which then moves on. */
function play(target, game, places) {
  let call = firstCall(target, game, () => 0);
  const hits = [];
  for (const place of places) {
    const judged = judgeHit(place, target, game, call);
    const next = callAfter(target, game, call, judged, () => 0);
    hits.push({ ...place, call, judged, said: spokenLine(target, game, judged, next) });
    call = next;
  }
  return { hits, call };
}

describe('Ring hunt and Called shot on the silhouette', () => {
  const figure = getTarget('silhouette');
  const at = (x, y) => mm(figure, x, y);
  const HUNT_9 = { id: 'ring', ring: 9 };

  it('offers them beside Free aim', () => {
    expect(availableGames(figure)).toEqual(['zones', 'ring', 'call']);
  });

  it('names a ring by what it scores, with the X as ring 11', () => {
    expect(ringRange(figure)).toEqual({ min: 7, max: 11 });
    expect(ringRange(T)).toEqual({ min: 1, max: 10 });
    expect(defaultRing(figure)).toBe(9);
    expect(defaultRing(T)).toBe(5);
    expect(ringWords(11, figure)).toBe('the X');
    expect(ringWords(9, figure)).toBe('ring 9');
    expect(ringShort(11, figure)).toBe('X');
    expect(ringWords(5, T)).toBe('ring 5');
    expect(neighbourRings(11, figure)).toEqual([10]);
    expect(neighbourRings(7, figure)).toEqual([8]);
    expect(cleanGame({ id: 'ring', ring: 3 }, figure)).toEqual({ id: 'ring', ring: 7 });
    expect(cleanGame({ id: 'ring', ring: 40 }, figure)).toEqual({ id: 'ring', ring: 11 });
    expect(cleanGame({ id: 'ring' }, figure)).toEqual({ id: 'ring', ring: 9 });
  });

  it('scores Ring hunt as on the ring target: 10 on the ring, 5 next to it, 3 elsewhere on the figure, 0 off it', () => {
    expect(judgeHit(at(20, 16), figure, HUNT_9)).toMatchObject({ ring: 9, zone: 'on', points: 10 });
    expect(judgeHit(at(10.5, 16), figure, HUNT_9)).toMatchObject({ ring: 10, zone: 'near', points: 5 });
    expect(judgeHit(at(32, 16), figure, HUNT_9)).toMatchObject({ ring: 8, zone: 'near', points: 5 });
    expect(judgeHit(at(0, 16), figure, HUNT_9)).toMatchObject({ ring: 11, zone: 'far', points: 3 });
    expect(judgeHit(at(0, -80), figure, HUNT_9)).toMatchObject({ ring: 0, zone: 'far', points: 3 }); // the head
    expect(judgeHit(at(80, -100), figure, HUNT_9)).toMatchObject({ ring: 0, zone: 'off', points: 0 });
    // Set to the X, the ring round it is next to it.
    expect(judgeHit(at(0, 16), figure, { id: 'ring', ring: 11 })).toMatchObject({ zone: 'on', points: 10 });
    expect(judgeHit(at(10.5, 16), figure, { id: 'ring', ring: 11 })).toMatchObject({ zone: 'near', points: 5 });
  });

  it('adds a Ring hunt session up', () => {
    const totals = scoreGame([at(20, 16), at(-20, 16), at(10.5, 16), at(0, -80), at(80, -100)], figure, HUNT_9);
    expect(totals).toMatchObject({ hits: 5, score: 28, maxScore: 50, accuracyPct: 56, onGoal: 2, onTarget: 4 });
  });

  it('says in words what each hit was, and what the game is', () => {
    const words = (x, y) => describeJudged(judgeHit(at(x, y), figure, HUNT_9), HUNT_9, figure);
    expect(words(20, 16)).toBe('on your ring · 10 points');
    expect(words(10.5, 16)).toBe('ring 10, next to yours · 5 points');
    expect(words(0, 16)).toBe('the X · 3 points');
    expect(words(0, -80)).toBe('rest of the figure · 3 points');
    expect(words(80, -100)).toBe('off the target · 0 points');
    expect(gameLabel(HUNT_9, figure)).toBe('Silhouette · Ring hunt 9');
    expect(gameLabel({ id: 'ring', ring: 11 }, figure)).toBe('Silhouette · Ring hunt X');
    expect(gameRules(HUNT_9, figure)).toBe('10 points on ring 9, 5 on rings 8 and 10, 3 anywhere else on the target.');
    expect(gameRules({ id: 'ring', ring: 10 }, figure)).toBe('10 points on ring 10, 5 on ring 9 and the X, 3 anywhere else on the target.');
    expect(gameRules(HUNT_5, T)).toBe('10 points on ring 5, 5 on rings 4 and 6, 3 anywhere else on the target.');
    expect(goalMarkLabel(HUNT_9, figure)).toBe('On ring 9');
    expect(goalMarkLabel({ id: 'ring', ring: 11 }, figure)).toBe('On the X');
    expect(goalMarkLabel(HUNT_5, T)).toBe('On ring 5');
  });

  it('picks the ring out as the ring itself, not what is inside it', () => {
    expect(goalShape(figure, HUNT_9)).toMatchObject({ type: 'band' });
    expect(goalShape(figure, { id: 'ring', ring: 11 })).toMatchObject({ type: 'ellipse' });
    expect(goalShape(figure, { id: 'zones' })).toBeNull();
    expect(goalShape(T, HUNT_5)).toBeNull(); // the ring target picks its ring out by number
  });

  it('calls the X or a ring in Called shot, and only the ring itself counts', () => {
    const CALL = { id: 'call' };
    expect(callables(figure).map((call) => call.name)).toEqual(['The X', 'Ring 10', 'Ring 9', 'Ring 8', 'Ring 7']);
    expect(judgeHit(at(20, 16), figure, CALL, 'ring-9')).toMatchObject({ zone: 'called', points: 10 });
    expect(judgeHit(at(0, 16 + 25), figure, CALL, 'ring-9')).toMatchObject({ zone: 'called' }); // the same ring, below the middle
    expect(judgeHit(at(10.5, 16), figure, CALL, 'ring-9')).toMatchObject({ zone: 'wrong', points: 0 }); // inside it
    expect(judgeHit(at(0, 16), figure, CALL, 'ring-11')).toMatchObject({ zone: 'called', zoneName: 'The X' });
    expect(judgeHit(at(0, 16), figure, CALL, 'ring-10')).toMatchObject({ zone: 'wrong' });
  });

  it('scores the X 11 in Free aim', () => {
    expect(judgeHit(at(0, 16), figure, null)).toMatchObject({ zone: 'x', points: 11, max: 11 });
    expect(judgeHit(at(10.5, 16), figure, null)).toMatchObject({ zone: 'ten', points: 10 });
  });
});

describe('301 on the dartboard', () => {
  const darts = getTarget('darts');
  const GAME = { id: 'countdown' };
  const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  /** A hit on a number, `r` mm out: 25 a single, 41 the treble, 66 the double. */
  const on = (n, r) => {
    const angle = (ORDER.indexOf(n) * 18 * Math.PI) / 180;
    return mm(darts, r * Math.sin(angle), -r * Math.cos(angle));
  };
  const MISS = mm(darts, 80, -100);

  it('is a game of the dartboard only', () => {
    expect(availableGames(darts)).toEqual(['zones', 'call', 'countdown']);
    expect(availableGames(getTarget('carnival'))).not.toContain('countdown');
    expect(cleanGame(GAME, T)).toEqual({ id: 'bullseye' });
    expect(cleanGame(GAME, darts)).toEqual({ id: 'countdown', voice: true });
    expect(gameLabel(GAME, darts)).toBe('Darts · 301');
  });

  it('starts at 301 and takes each hit off', () => {
    expect(firstCall(darts, GAME)).toBe('301');
    const { hits, call } = play(darts, GAME, [on(20, 41), on(19, 41), MISS, on(5, 25)]);
    expect(hits.map((hit) => hit.call)).toEqual(['301', '241', '184', '184']);
    expect(hits.map((hit) => hit.judged.zone)).toEqual(['counted', 'counted', 'off', 'counted']);
    expect(call).toBe('179');
    expect(leftToDo(darts, GAME, call)).toBe(179);
    expect(callBanner(darts, GAME, call)).toEqual({ label: 'Left', text: '179' });
    expect(isOver(darts, GAME, call)).toBe(false);
  });

  it('calls a hit worth more than is left a bust, and takes nothing off', () => {
    const bust = judgeHit(on(20, 41), darts, GAME, '31');
    expect(bust).toMatchObject({ zone: 'bust', zoneName: 'Treble 20', points: 0 });
    expect(callAfter(darts, GAME, '31', bust)).toBe('31');
    expect(describeJudged(bust, GAME, darts)).toBe('Treble 20, a bust: more than was left · 0 points');
    expect(spokenLine(darts, GAME, bust, '31')).toBe('Bust. 31 left');
  });

  it('finishes on exactly 0', () => {
    // Five trebles and a single: 60 + 57 + 54 + 51 + 60 = 282, then 19.
    const { hits, call } = play(darts, GAME, [on(20, 41), on(19, 41), on(18, 41), on(17, 41), on(20, 41), on(20, 66), on(19, 25)]);
    expect(hits.map((hit) => hit.judged.zone)).toEqual(['counted', 'counted', 'counted', 'counted', 'counted', 'bust', 'out']);
    expect(call).toBe('0');
    expect(isOver(darts, GAME, call)).toBe(true);
    expect(describeJudged(hits[6].judged, GAME, darts)).toBe('Single 19 · 19 points, and out');
    expect(hits.map((hit) => hit.said)).toEqual(['Treble 20. 241 left', 'Treble 19. 184 left', 'Treble 18. 130 left', 'Treble 17. 79 left', 'Treble 20. 19 left', 'Bust. 19 left', 'Single 19. Game!']);
    const totals = scoreGame(hits, darts, GAME);
    expect(totals).toMatchObject({ hits: 7, score: 301, maxScore: 301, accuracyPct: 100, left: 0, finished: true, onGoal: null });
    expect(totals.zoneCounts).toEqual({ counted: 5, bust: 1, out: 1 });
  });

  it('adds up an unfinished game as how far through it got', () => {
    const { hits } = play(darts, GAME, [on(20, 41), MISS, on(20, 25)]);
    expect(scoreGame(hits, darts, GAME)).toMatchObject({ score: 80, maxScore: 301, accuracyPct: 27, left: 221, finished: false, onTarget: 2 });
  });

  it('says a miss, and nothing before the first hit', () => {
    expect(spokenLine(darts, GAME, null, '301')).toBeNull();
    expect(spokenLine(darts, GAME, judgeHit(MISS, darts, GAME, '301'), '301')).toBe('Miss');
  });

  it('takes anything that is not a sensible number of points left as the start', () => {
    for (const call of [undefined, null, '', 'n20', '-5', '302', '12.5']) expect(countdownLeft(call), String(call)).toBe(301);
    expect(countdownLeft('0')).toBe(0);
    expect(countdownLeft('170')).toBe(170);
  });
});

describe('Clear the stall on the carnival', () => {
  const stall = getTarget('carnival');
  const GAME = { id: 'clear' };
  const at = (x, y) => mm(stall, x, y);
  // The middle of each thing, in the order the stall lists them: ducks, the star, bottles, cans.
  const SPOTS = [
    [-54, -67], [-2, -67], [50, -67], [0, -22], [-60, 4], [-34, 4], [34, 4], [60, 4],
    [-22, 88], [0, 88], [22, 88], [-11, 64], [11, 64], [0, 40], [-58, 88], [58, 88],
  ].map(([x, y]) => at(x, y));
  const MISS = at(40, 50);

  it('is a game of the carnival only, with sixteen things to knock down', () => {
    expect(availableGames(stall)).toEqual(['zones', 'call', 'clear']);
    expect(cleanGame(GAME, getTarget('darts'))).toEqual({ id: 'zones' });
    expect(stall.things).toHaveLength(16);
    expect(new Set(stall.things.map((thing) => thing.id)).size).toBe(16);
    expect(gameLabel(GAME, stall)).toBe('Carnival · Clear the stall');
    expect(firstCall(stall, GAME)).toBe('0'.repeat(16));
    expect(goalMarkLabel(GAME, stall)).toBe('Knocked one down');
  });

  it('gives every thing the points of its kind, and puts every one where a hit can find it', () => {
    SPOTS.forEach((spot, i) => {
      const judged = judgeHit(spot, stall, GAME, firstCall(stall, GAME));
      expect(judged, `thing ${i + 1}`).toMatchObject({ zone: 'down', thing: stall.things[i].id, points: stall.things[i].points });
    });
    expect(stall.things.reduce((sum, thing) => sum + thing.points, 0)).toBe(92);
  });

  it('counts a thing once: a second hit on it scores nothing', () => {
    const { hits, call } = play(stall, GAME, [SPOTS[0], SPOTS[0], MISS, SPOTS[3]]);
    expect(hits.map((hit) => hit.judged.zone)).toEqual(['down', 'again', 'off', 'down']);
    expect(hits.map((hit) => hit.judged.points)).toEqual([6, 0, 0, 10]);
    expect(call).toBe('1001000000000000');
    expect(leftToDo(stall, GAME, call)).toBe(14);
    expect(callBanner(stall, GAME, call)).toEqual({ label: 'Still standing', text: '14' });
    expect(downShapes(stall, GAME, call)).toEqual([stall.things[0].shape, stall.things[3].shape]);
    expect(hits.map((hit) => hit.said)).toEqual(['Duck. 15 left', 'That duck is already down', 'Miss', 'Star. 14 left']);
    expect(describeJudged(hits[0].judged, GAME, stall)).toBe('Duck down · 6 points');
    expect(describeJudged(hits[1].judged, GAME, stall)).toBe('Duck, already down · 0 points');
    expect(scoreGame(hits, stall, GAME)).toMatchObject({ hits: 4, score: 16, maxScore: 92, onGoal: 2, left: 14, finished: false, zoneCounts: { down: 2, again: 1, off: 1 } });
  });

  it('is finished when nothing is left standing', () => {
    const { hits, call } = play(stall, GAME, [...SPOTS.slice(0, 8), MISS, ...SPOTS.slice(8)]);
    expect(call).toBe('1'.repeat(16));
    expect(isOver(stall, GAME, call)).toBe(true);
    expect(isOver(stall, GAME, hits[16].call)).toBe(false); // not until the last one is down
    expect(hits[16].said).toBe('Can. All clear!');
    expect(scoreGame(hits, stall, GAME)).toMatchObject({ hits: 17, score: 92, maxScore: 92, accuracyPct: 100, onGoal: 16, left: 0, finished: true });
  });

  it('shows nothing as down in another game, and is never over there', () => {
    expect(downShapes(stall, { id: 'zones' }, '1'.repeat(16))).toEqual([]);
    expect(isOver(stall, { id: 'zones' }, null)).toBe(false);
    expect(isOver(stall, { id: 'call' }, 'duck-1')).toBe(false);
    expect(firstCall(stall, { id: 'zones' })).toBeNull();
  });
});

describe('Called shot, played shot by shot', () => {
  const dots = getTarget('dots');
  const CALL = { id: 'call', voice: true };

  it('says the first call, then each new one, and nothing for a hit that was not on the call', () => {
    const first = firstCall(dots, CALL, () => 0);
    expect(first).toBe('dot-1');
    expect(spokenLine(dots, CALL, null, first)).toBe('Top left');
    const wrong = judgeHit(mm(dots, 0, 0), dots, CALL, first); // the middle dot
    expect(callAfter(dots, CALL, first, wrong, () => 0)).toBe(first);
    expect(spokenLine(dots, CALL, wrong, first)).toBeNull();
    const right = judgeHit(mm(dots, -45, -70), dots, CALL, first);
    const next = callAfter(dots, CALL, first, right, () => 0);
    expect(next).toBe('dot-2');
    expect(spokenLine(dots, CALL, right, next)).toBe('Top right');
    expect(callBanner(dots, CALL, next)).toEqual({ label: 'Hit', text: 'Top right' });
  });
});
