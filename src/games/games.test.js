import { describe, expect, it } from 'vitest';
import { TEN_RING_TARGET } from '../calibration/scoring.js';
import { summarizeSession } from '../sessions/metrics.js';
import { getTarget } from '../calibration/targets.js';
import { availableGames, averageCallMs, callables, cleanGame, defaultRing, describeJudged, gameLabel, gameRules, judgeHit, loadGame, neighbourRings, pickCall, saveGame, scoreGame } from './games.js';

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
    expect(scoreGame(places, T, HUNT_5)).toEqual({ hits: 5, score: 28, maxScore: 50, accuracyPct: 56, onGoal: 2, onTarget: 4, zoneCounts: { on: 2, near: 1, far: 1, off: 1 } });
  });

  it('scores the same hits as Bullseye when that is the game', () => {
    expect(scoreGame(places, T, { id: 'bullseye' })).toEqual({ hits: 5, score: 26, maxScore: 50, accuracyPct: 52, onGoal: null, onTarget: 4, zoneCounts: { ring: 4, off: 1 } });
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
    return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, value) };
  };

  it('starts on Bullseye and keeps what was chosen', () => {
    const storage = memory();
    expect(loadGame(storage)).toEqual({ id: 'bullseye' });
    expect(saveGame({ id: 'ring', ring: 3 }, storage)).toBe(true);
    expect(loadGame(storage)).toEqual({ id: 'ring', ring: 3 });
  });

  it('falls back to Bullseye for anything damaged, and says when it cannot store', () => {
    const storage = memory();
    storage.setItem('laserrange.game.v1', 'oops');
    expect(loadGame(storage)).toEqual({ id: 'bullseye' });
    expect(loadGame(null)).toEqual({ id: 'bullseye' });
    expect(saveGame(HUNT_5, null)).toBe(false);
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
    expect(gameRules(CALL, T)).toBe('The app calls a ring. 10 points for hitting it; a hit anywhere else scores 0, and the call stays until it is hit.');
    expect(gameRules(CALL, rescue)).toBe('The app calls a spot. 10 points for hitting it; a hit anywhere else scores 0, and the call stays until it is hit. The friend still costs 10.');
  });

  it('describes a hit', () => {
    expect(describeJudged(judgeHit(onRing(7), T, CALL, 'ring-7'), CALL, T)).toBe('Ring 7, as called · 10 points');
    expect(describeJudged(judgeHit(onRing(6), T, CALL, 'ring-7'), CALL, T)).toBe('Ring 6, not the one called · 0 points');
    expect(describeJudged(judgeHit(OFF, T, CALL, 'ring-7'), CALL, T)).toBe('missed · 0 points');
    expect(describeJudged(judgeHit(at(rescue, 20, -58), rescue, CALL, 'spot-1'), CALL, rescue)).toBe('The friend · −10 points');
    expect(describeJudged(judgeHit(at(dots, 0, 0), dots, CALL, 'dot-3'), CALL, dots)).toBe('Middle, as called · 10 points');
  });
});
