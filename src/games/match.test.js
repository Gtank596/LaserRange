import { describe, expect, it } from 'vitest';
import { getTarget } from '../calibration/targets.js';
import { TEN_RING_TARGET } from '../calibration/scoring.js';
import { summarizeSession } from '../sessions/metrics.js';
import { beats, bestFor, describePerformance, newBests, performances } from '../sessions/records.js';
import { judgeHit } from './games.js';
import { canShoot, cleanPlayers, hasEnd, loadPlayers, matchAfterHit, matchRules, matchSetup, matchStanding, newMatch, passTurn, playerHeadline, savePlayers, turnLeft, turnLine } from './match.js';

const T = TEN_RING_TARGET;
const BULLSEYE = { id: 'bullseye' };
const darts = getTarget('darts');
const stall = getTarget('carnival');
const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
/** A hit on the dartboard: on a number, `r` mm out (25 a single, 41 the treble, 66 the double). */
const dart = (n, r) => {
  const angle = (ORDER.indexOf(n) * 18 * Math.PI) / 180;
  return { x: (r * Math.sin(angle)) / 100, y: (-r * Math.cos(angle)) / 100 };
};
const onRing = (ring) => ({ x: (T.ringCount - ring + 0.5) / T.ringCount, y: 0 });
const OFF = { x: 0.95, y: 0.95 };

/**
 * Plays a match as the session screen does: each place is a hit by whoever's
 * turn it is. Returns the hits as a session would save them, and the match.
 */
function playMatch(setup, target, game, places) {
  const match = newMatch(target, game, () => 0);
  const hits = [];
  const turns = [];
  places.forEach((place, i) => {
    if (match.over) return;
    const shooter = match.now;
    const call = match.per[shooter].call;
    const judged = judgeHit(place, target, game, call);
    hits.push({ tMs: i * 1000, targetX: place.x, targetY: place.y, player: shooter, ...(call !== null ? { call } : {}) });
    turns.push(shooter);
    matchAfterHit(match, setup, target, game, judged, () => 0);
  });
  return { match, hits, turns };
}

const session = (target, game, hits, players, extra = {}) => ({ id: `s-${Math.random()}`, startedAt: '2026-11-29T10:00:00.000Z', scored: true, simulated: false, targetId: target.id, game, hits, ...(players ? { players } : {}), ...extra });

describe('player settings', () => {
  it('start as one player, with turns of 5 and 15 hits each ready for two', () => {
    expect(cleanPlayers(null)).toEqual({ count: 1, names: ['Player 1', 'Player 2'], turn: 5, hitsEach: 15, voice: true });
  });

  it('keep what is usable and replace what is not', () => {
    expect(cleanPlayers({ count: 2, names: ['  Gabriel ', ''], turn: 'all', hitsEach: 30, voice: false })).toEqual({ count: 2, names: ['Gabriel', 'Player 2'], turn: 'all', hitsEach: 30, voice: false });
    expect(cleanPlayers({ count: 3, names: ['<b>Dad</b>', 'A name far too long to fit'], turn: 4, hitsEach: 12 })).toEqual({ count: 1, names: ['bDad/b', 'A name far too'], turn: 5, hitsEach: 15, voice: true });
  });

  it('are saved with a session only when there are two players', () => {
    expect(matchSetup(cleanPlayers({ count: 1 }))).toBeNull();
    expect(matchSetup(null)).toBeNull();
    expect(matchSetup(cleanPlayers({ count: 2, names: ['Gabriel', 'Dad'], turn: 3 }))).toEqual({ names: ['Gabriel', 'Dad'], turn: 3, hitsEach: 15 });
    // Read back from a saved session, which has no count.
    expect(matchSetup({ names: ['Gabriel', 'Dad'], turn: 'all', hitsEach: 10 })).toEqual({ names: ['Gabriel', 'Dad'], turn: 'all', hitsEach: 10 });
  });

  it('are remembered on the device', () => {
    const kept = new Map();
    const storage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
    expect(loadPlayers(storage).count).toBe(1);
    expect(savePlayers({ count: 2, names: ['Gabriel', 'Dad'], turn: 10 }, storage)).toBe(true);
    expect(loadPlayers(storage)).toMatchObject({ count: 2, names: ['Gabriel', 'Dad'], turn: 10 });
    expect(loadPlayers({ getItem: () => '{not json' }).count).toBe(1);
    expect(savePlayers({}, null)).toBe(false);
  });
});

describe('turns in a game without an end', () => {
  const setup = { names: ['Gabriel', 'Dad'], turn: 5, hitsEach: 10 };

  it('gives each player five hits at a time, not one', () => {
    const { turns, match } = playMatch(setup, T, BULLSEYE, Array(20).fill(onRing(8)));
    expect(turns.join('')).toBe('00000111110000011111');
    expect(match.over).toBe(true);
  });

  it('counts down the hits left in the turn', () => {
    const match = newMatch(T, BULLSEYE);
    expect(turnLeft(match, setup, BULLSEYE)).toBe(5);
    matchAfterHit(match, setup, T, BULLSEYE, judgeHit(onRing(8), T, BULLSEYE));
    expect(turnLeft(match, setup, BULLSEYE)).toBe(4);
    expect(match.now).toBe(0);
  });

  it('plays the whole go in one turn when a turn is "all"', () => {
    const whole = { ...setup, turn: 'all' };
    const { turns } = playMatch(whole, T, BULLSEYE, Array(20).fill(onRing(8)));
    expect(turns.join('')).toBe('00000000001111111111');
    expect(turnLeft(newMatch(T, BULLSEYE), whole, BULLSEYE)).toBe(10);
  });

  it('does not end a turn early: the last turn is as long as the hits left', () => {
    const odd = { ...setup, turn: 3, hitsEach: 10 };
    const { turns } = playMatch(odd, T, BULLSEYE, Array(20).fill(onRing(8)));
    expect(turns.join('')).toBe('00011100011100011101');
  });

  it('can be passed by hand, and the hits not taken are still to come', () => {
    const match = newMatch(T, BULLSEYE);
    const hit = () => matchAfterHit(match, setup, T, BULLSEYE, judgeHit(onRing(8), T, BULLSEYE));
    hit();
    hit();
    expect(passTurn(match, setup, BULLSEYE)).toEqual({ changed: true, over: false });
    expect(match.now).toBe(1);
    expect(match.inTurn).toBe(0);
    for (let i = 0; i < 5; i++) hit();
    expect(match.now).toBe(0);
    expect(match.per[0].hits).toBe(2);
    expect(canShoot(match, setup, BULLSEYE, 0)).toBe(true);
  });

  it('stays with a player when the other has nothing left to do', () => {
    const match = newMatch(T, BULLSEYE);
    match.per[1].hits = 10;
    expect(passTurn(match, setup, BULLSEYE)).toEqual({ changed: false, over: false });
    expect(match.now).toBe(0);
  });

  it('is won by the higher score once both have had their hits', () => {
    const places = [...Array(5).fill(onRing(10)), ...Array(5).fill(onRing(7)), ...Array(5).fill(onRing(9)), ...Array(5).fill(onRing(8))];
    const { hits } = playMatch(setup, T, BULLSEYE, places);
    const summary = summarizeSession(session(T, BULLSEYE, hits, setup));
    expect(summary.players).toMatchObject([
      { name: 'Gabriel', hits: 10, score: 95, accuracyPct: 95 },
      { name: 'Dad', hits: 10, score: 75, accuracyPct: 75 },
    ]);
    expect(summary.match).toMatchObject({ done: true, winner: 0, turn: 5, hitsEach: 10 });
    expect(summary.finished).toBe(true);
    expect(summary.score).toBe(170);
  });

  it('has no winner until it is played out, and can be drawn', () => {
    expect(matchStanding(setup, BULLSEYE, [{ hits: 10, score: 90 }, { hits: 7, score: 20 }])).toEqual({ done: false, winner: null });
    expect(matchStanding(setup, BULLSEYE, [{ hits: 10, score: 80 }, { hits: 10, score: 80 }])).toEqual({ done: true, winner: 'draw' });
    expect(matchStanding(setup, BULLSEYE, [{ hits: 10, score: 60 }, { hits: 10, score: 80 }])).toEqual({ done: true, winner: 1 });
  });
});

describe('a match of 301', () => {
  const setup = { names: ['Gabriel', 'Dad'], turn: 3, hitsEach: 15 };
  const GAME = { id: 'countdown' };
  // 301 in six hits: 60 + 57 + 54 + 51 + 60 + 19.
  const SIX = [dart(20, 41), dart(19, 41), dart(18, 41), dart(17, 41), dart(20, 41), dart(19, 25)];
  const POOR = dart(1, 25); // a single 1

  it('gives each player their own 301', () => {
    const { match, hits } = playMatch(setup, darts, GAME, [dart(20, 41), dart(20, 41), dart(20, 41), POOR, POOR, POOR]);
    expect(match.per.map((player) => player.call)).toEqual(['121', '298']);
    expect(hits.map((hit) => hit.call)).toEqual(['301', '241', '181', '301', '300', '299']);
    expect(hits.map((hit) => hit.player)).toEqual([0, 0, 0, 1, 1, 1]);
  });

  it('lets the second player play on after the first has finished, until they cannot do as well', () => {
    // Gabriel finishes in 6; Dad is nowhere near and gets his 6 hits, no more.
    const places = [SIX[0], SIX[1], SIX[2], POOR, POOR, POOR, SIX[3], SIX[4], SIX[5], ...Array(10).fill(POOR)];
    const { match, turns, hits } = playMatch(setup, darts, GAME, places);
    expect(turns.join('')).toBe('000111000111');
    expect(match.over).toBe(true);
    expect(match.per[0].finishedIn).toBe(6);
    const summary = summarizeSession(session(darts, GAME, hits, setup));
    expect(summary.players).toMatchObject([
      { name: 'Gabriel', hits: 6, left: 0, finished: true },
      { name: 'Dad', hits: 6, left: 295, finished: false },
    ]);
    expect(summary.match).toMatchObject({ done: true, winner: 0 });
    expect(summary.left).toBeNull(); // one number for two countdowns would mean nothing
  });

  it('is won by the second player if they finish in fewer hits, and drawn on the same number', () => {
    expect(matchStanding(setup, GAME, [{ hits: 9, finished: true }, { hits: 7, finished: true }])).toEqual({ done: true, winner: 1 });
    expect(matchStanding(setup, GAME, [{ hits: 9, finished: true }, { hits: 9, finished: true }])).toEqual({ done: true, winner: 'draw' });
    expect(matchStanding(setup, GAME, [{ hits: 9, finished: true }, { hits: 8, finished: false }])).toEqual({ done: false, winner: null });
    expect(matchStanding(setup, GAME, [{ hits: 4, finished: false }, { hits: 3, finished: false }])).toEqual({ done: false, winner: null });
  });

  it('plays a whole go each when a turn is "all"', () => {
    const whole = { ...setup, turn: 'all' };
    const { turns, match } = playMatch(whole, darts, GAME, [...SIX, ...SIX.slice(0, 5), POOR, POOR]);
    expect(turns.join('')).toBe('000000111111');
    expect(match.over).toBe(true); // Dad has had six hits and is not finished
    expect(turnLeft(newMatch(darts, GAME), whole, GAME)).toBeNull();
  });

  it('says whose turn it is and what they have left', () => {
    const match = newMatch(darts, GAME);
    expect(turnLine(match, setup, darts, GAME)).toBe('Gabriel’s turn. 301 left.');
    expect(turnLine(newMatch(T, BULLSEYE), setup, T, BULLSEYE)).toBe('Gabriel’s turn.');
    expect(turnLine(newMatch(stall, { id: 'clear' }), setup, stall, { id: 'clear' })).toBe('Gabriel’s turn. 16 standing.');
    expect(turnLine(newMatch(getTarget('dots'), { id: 'call' }, () => 0), setup, getTarget('dots'), { id: 'call' })).toBe('Gabriel’s turn. Top left.');
  });
});

describe('how a player is doing, in one number', () => {
  it('is what the game is about', () => {
    expect(playerHeadline({ hits: 4, score: 31, onGoal: null, left: null, finished: null }, BULLSEYE)).toEqual({ value: '31', unit: 'points' });
    expect(playerHeadline({ hits: 4, score: 1, onGoal: null }, BULLSEYE)).toEqual({ value: '1', unit: 'point' });
    expect(playerHeadline({ hits: 4, score: 180, left: 121, finished: false }, { id: 'countdown' })).toEqual({ value: '121', unit: 'left' });
    expect(playerHeadline({ hits: 9, score: 301, left: 0, finished: true }, { id: 'countdown' })).toEqual({ value: '9', unit: 'shots to finish' });
    expect(playerHeadline({ hits: 9, score: 40, onGoal: 7, left: 9, finished: false }, { id: 'clear' })).toEqual({ value: '7', unit: 'down' });
    expect(playerHeadline({ hits: 9, score: 40, onGoal: 4 }, { id: 'call' })).toEqual({ value: '4', unit: 'calls hit' });
  });

  it('comes with the rules of the match in a sentence', () => {
    expect(hasEnd({ id: 'clear' })).toBe(true);
    expect(hasEnd(BULLSEYE)).toBe(false);
    expect(matchRules({ turn: 5, hitsEach: 15 }, BULLSEYE)).toBe('Each player has 15 shots, 5 at a time. The higher score wins.');
    expect(matchRules({ turn: 'all', hitsEach: 10 }, BULLSEYE)).toBe('Each player has 10 shots, all in one go. The higher score wins.');
    expect(matchRules({ turn: 3, hitsEach: 15 }, { id: 'countdown' })).toContain('counts down their own 301');
  });
});

describe('a session with one player', () => {
  it('has no players and no match in its summary', () => {
    const summary = summarizeSession(session(T, BULLSEYE, [{ targetX: 0, targetY: 0 }]));
    expect(summary.players).toBeNull();
    expect(summary.match).toBeNull();
  });
});

describe('personal bests', () => {
  const ringHits = (rings) => rings.map((ring) => ({ targetX: onRing(ring).x, targetY: 0 }));
  const at = (startedAt, value) => ({ ...value, startedAt, id: startedAt });
  const good = at('2026-11-20T10:00:00.000Z', session(T, BULLSEYE, ringHits([10, 9, 9, 8, 9])));
  const worse = at('2026-11-21T10:00:00.000Z', session(T, BULLSEYE, ringHits([5, 6, 7, 5, 6, 7])));

  it('are the highest share of the points, from at least five hits', () => {
    expect(performances(good)).toMatchObject([{ key: 'lr-10|bullseye|', kind: 'share', value: 90, hits: 5, by: null }]);
    expect(performances(session(T, BULLSEYE, ringHits([10, 10, 10, 10])))).toEqual([]); // four hits
    expect(bestFor([worse, good], 'lr-10', 'bullseye')).toMatchObject({ value: 90, sessionId: good.id });
    expect(bestFor([worse, good], 'lr-10', 'ring')).toBeNull();
    expect(bestFor([worse, good], 'deer', 'zones')).toBeNull();
  });

  it('ignore simulated sessions and sessions that were not scored', () => {
    expect(performances({ ...good, simulated: true })).toEqual([]);
    expect(performances({ ...good, scored: false })).toEqual([]);
  });

  it('are the fewest hits in a game with an end, and only if it was finished', () => {
    const GAME = { id: 'countdown' };
    const six = [dart(20, 41), dart(19, 41), dart(18, 41), dart(17, 41), dart(20, 41), dart(19, 25)];
    const calls = ['301', '241', '184', '130', '79', '19'];
    const finished = session(darts, GAME, six.map((place, i) => ({ targetX: place.x, targetY: place.y, call: calls[i] })));
    const unfinished = session(darts, GAME, finished.hits.slice(0, 5));
    expect(performances(finished)).toMatchObject([{ key: 'darts|countdown|', kind: 'finish', value: 6 }]);
    expect(performances(unfinished)).toEqual([]);
    expect(describePerformance(performances(finished)[0])).toBe('finished in 6 shots');
  });

  it('are the shortest time a call in Called shot, from at least five calls hit', () => {
    const dots = getTarget('dots');
    const spots = { 'dot-1': [-45, -70], 'dot-2': [45, -70], 'dot-3': [0, 0], 'dot-4': [-45, 70], 'dot-5': [45, 70] };
    const calls = ['dot-1', 'dot-2', 'dot-3', 'dot-4', 'dot-5', 'dot-1'];
    const hits = calls.map((call, i) => ({ tMs: i * 2000, targetX: spots[call][0] / 100, targetY: spots[call][1] / 100, call }));
    const quick = session(dots, { id: 'call' }, hits);
    expect(performances(quick)).toMatchObject([{ key: 'dots|call|', kind: 'callTime', value: 2000 }]);
    expect(performances(session(dots, { id: 'call' }, hits.slice(0, 4)))).toEqual([]);
    expect(describePerformance(performances(quick)[0])).toBe('2.0 s a call');
  });

  it('say what a better one is', () => {
    expect(beats({ kind: 'share', value: 80, hits: 5 }, { kind: 'share', value: 70, hits: 30 })).toBe(true);
    expect(beats({ kind: 'share', value: 80, hits: 12 }, { kind: 'share', value: 80, hits: 5 })).toBe(true); // the same share over more hits
    expect(beats({ kind: 'share', value: 80, hits: 5 }, { kind: 'share', value: 80, hits: 5 })).toBe(false);
    expect(beats({ kind: 'finish', value: 12 }, { kind: 'finish', value: 14 })).toBe(true);
    expect(beats({ kind: 'finish', value: 14 }, { kind: 'finish', value: 14 })).toBe(false); // the first to do it keeps it
    expect(beats({ kind: 'callTime', value: 2100 }, { kind: 'callTime', value: 3000 })).toBe(true);
  });

  it('tell a session that it set one, and what it beat', () => {
    expect(newBests(good, [worse])).toMatchObject([{ performance: { value: 90 }, previous: { value: 60 } }]);
    expect(newBests(worse, [good])).toEqual([]);
    expect(newBests(good, [])).toMatchObject([{ performance: { value: 90 }, previous: null }]); // the first on record
    expect(newBests(good, [good, worse])).toHaveLength(1); // the session itself among the saved ones does not count against it
    expect(describePerformance(performances(good)[0])).toBe('90% of the points, over 5 shots');
  });

  it('count each player of a match by themselves, and remember whose it was', () => {
    const setup = { names: ['Gabriel', 'Dad'], turn: 5, hitsEach: 5 };
    const { hits } = playMatch(setup, T, BULLSEYE, [...Array(5).fill(onRing(7)), ...Array(5).fill(onRing(10))]);
    const match = at('2026-11-22T10:00:00.000Z', session(T, BULLSEYE, hits, setup));
    expect(performances(match)).toMatchObject([{ by: 'Gabriel', value: 70 }, { by: 'Dad', value: 100 }]);
    expect(bestFor([good, match], 'lr-10', 'bullseye')).toMatchObject({ by: 'Dad', value: 100 });
    expect(newBests(match, [good])).toMatchObject([{ performance: { by: 'Dad' }, previous: { value: 90 } }]);
  });

  it('leave a miss off the sheet out of nothing: it is a hit that scored 0', () => {
    const misses = session(T, BULLSEYE, [...ringHits([10, 10, 10, 10]), { targetX: OFF.x, targetY: OFF.y }]);
    expect(performances(misses)).toMatchObject([{ value: 80, hits: 5 }]);
  });
});

describe('personal bests at a distance', () => {
  const ringHits = (rings) => rings.map((ring) => ({ targetX: onRing(ring).x, targetY: 0 }));
  const at = (id, yards, rings) => ({ ...session(T, BULLSEYE, ringHits(rings), null, yards ? { distanceYd: yards } : {}), id, startedAt: `2026-11-${id}T10:00:00.000Z` });
  const near = at('20', 3, [10, 10, 10, 10, 10]);
  const far = at('21', 10, [7, 7, 7, 7, 7]);
  const farBetter = at('22', 10, [8, 8, 8, 8, 8]);
  const undated = at('19', null, [9, 9, 9, 9, 9]);

  it('are kept for each distance', () => {
    const all = [near, far, farBetter, undated];
    expect(bestFor(all, 'lr-10', 'bullseye', 3)).toMatchObject({ sessionId: '20', value: 100, distanceYd: 3 });
    expect(bestFor(all, 'lr-10', 'bullseye', 10)).toMatchObject({ sessionId: '22', value: 80, distanceYd: 10 });
    expect(bestFor(all, 'lr-10', 'bullseye', null)).toMatchObject({ sessionId: '19', distanceYd: null });
    expect(bestFor(all, 'lr-10', 'bullseye', 7)).toBeNull();
  });

  it('are set against the same distance only', () => {
    // 80% at 10 yards is a new best there, though 100% has been shot from 3.
    expect(newBests(farBetter, [near, far])).toMatchObject([{ performance: { value: 80 }, previous: { value: 70 } }]);
    // The first session at a distance is the first on record there.
    expect(newBests(far, [near])).toMatchObject([{ performance: { value: 70 }, previous: null }]);
  });
});
