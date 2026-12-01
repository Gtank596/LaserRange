import { describe, expect, it } from 'vitest';
import { getTarget } from '../calibration/targets.js';
import { allBests, buildProgress, comboLabel, describeProgress, sessionResult, sessionTitle } from './progress.js';

const rings = getTarget('lr-10');
const darts = getTarget('darts');
const dots = getTarget('dots');

/** A hit on the rings: ring 10 is the middle. Hits on one ring are spread round it, so they are not all in one place. */
const onRing = (ring, i = 0) => ({ targetX: ((10 - ring + 0.5) / 10) * Math.cos(i), targetY: ((10 - ring + 0.5) / 10) * Math.sin(i), tMs: (i + 1) * 1000 });
const day = (n) => `2026-11-${String(n).padStart(2, '0')}T10:00:00.000Z`;
const session = (n, target, game, hits, extra = {}) => ({ id: `s${n}`, startedAt: day(n), scored: true, simulated: false, targetId: target.id, game, hits, ...extra });
const bullseye = (n, ringsHit, extra) => session(n, rings, { id: 'bullseye' }, ringsHit.map(onRing), extra);

const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
const dart = (n, r) => {
  const angle = (ORDER.indexOf(n) * 18 * Math.PI) / 180;
  return { targetX: (r * Math.sin(angle)) / 100, targetY: (-r * Math.cos(angle)) / 100 };
};
/** A finished game of 301: as many hits on a single 1 as asked for, then five trebles and the single that is left. */
function threeOhOne(n, wasted = 0, extra = {}) {
  const places = [...Array(wasted).fill(dart(1, 25)), dart(20, 41), dart(19, 41), dart(18, 41), dart(17, 41), dart(20, 41), dart(19 - wasted, 25)];
  let left = 301;
  const hits = places.map((place, i) => {
    const call = String(left);
    left -= i < wasted ? 1 : [60, 57, 54, 51, 60, 19 - wasted][i - wasted];
    return { ...place, call, tMs: (i + 1) * 1000 };
  });
  return session(n, darts, { id: 'countdown' }, hits, extra);
}

describe('progress, game by game', () => {
  it('draws a game once it has two sessions that count, oldest first', () => {
    const { series } = buildProgress([bullseye(22, [9, 9, 8, 9, 10]), bullseye(20, [6, 7, 5, 8, 6]), bullseye(21, [7, 8])]);
    expect(series).toHaveLength(1);
    expect(series[0]).toMatchObject({ key: 'lr-10|bullseye|', label: 'Rings · Bullseye' });
    const points = series[0].measures.find((measure) => measure.key === 'share');
    // The session of two hits could not have set a record, so it is not on the chart.
    expect(points.points.map((point) => [point.id, point.value])).toEqual([
      ['s20', 64],
      ['s22', 90],
    ]);
    expect(points).toMatchObject({ title: 'Points', unit: '%', fixedMax: 100, lowerIsBetter: false });
  });

  it('adds group size for a game scored by where the hits land, from every session with two hits', () => {
    const { series } = buildProgress([bullseye(20, [6, 7, 5, 8, 6]), bullseye(21, [7, 8]), bullseye(22, [9, 9, 8, 9, 10])]);
    const group = series[0].measures.find((measure) => measure.key === 'group');
    expect(group.points.map((point) => point.id)).toEqual(['s20', 's21', 's22']);
    expect(group).toMatchObject({ title: 'Group size', unit: ' mm', lowerIsBetter: true });
  });

  it('judges 301 by the hits it took to finish, and has no group size for it', () => {
    const { series } = buildProgress([threeOhOne(20, 3), threeOhOne(22, 0)]);
    expect(series[0]).toMatchObject({ label: 'Darts · 301' });
    expect(series[0].measures.map((measure) => measure.key)).toEqual(['finish']);
    expect(series[0].measures[0].points.map((point) => point.value)).toEqual([9, 6]);
    expect(describeProgress(series[0].measures[0])).toEqual({ best: 6, latest: 6, count: 2 });
  });

  it('keeps each game on each target to itself, the one played most recently first', () => {
    const { series } = buildProgress([bullseye(20, [6, 7, 5, 8, 6]), bullseye(21, [7, 8, 9, 7, 8]), threeOhOne(22), threeOhOne(23)]);
    expect(series.map((item) => item.label)).toEqual(['Darts · 301', 'Rings · Bullseye']);
  });

  it('draws nothing for a game played once', () => {
    expect(buildProgress([bullseye(20, [6, 7, 5, 8, 6]), threeOhOne(21)]).series).toEqual([]);
    expect(buildProgress([]).series).toEqual([]);
  });

  it('leaves simulated sessions out, and says how many there were', () => {
    const result = buildProgress([bullseye(20, [6, 7, 5, 8, 6]), bullseye(21, [9, 9, 9, 9, 9], { simulated: true }), bullseye(22, [7, 8, 9, 7, 8])]);
    expect(result.series[0].measures[0].points.map((point) => point.id)).toEqual(['s20', 's22']);
    expect(result.simulatedLeftOut).toBe(1);
  });

  it('gives each player of a match a point of their own, with their name', () => {
    const players = { names: ['Gabriel', 'Dad'], turn: 5, hitsEach: 5 };
    const hits = [...[7, 7, 7, 7, 7].map((ring, i) => ({ ...onRing(ring, i), player: 0 })), ...[9, 9, 9, 9, 9].map((ring, i) => ({ ...onRing(ring, i + 5), player: 1 }))];
    const { series } = buildProgress([bullseye(20, [6, 7, 5, 8, 6]), session(21, rings, { id: 'bullseye' }, hits, { players })]);
    const share = series[0].measures.find((measure) => measure.key === 'share');
    expect(share.points.map((point) => [point.by, point.value])).toEqual([
      [null, 64],
      ['Gabriel', 70],
      ['Dad', 90],
    ]);
    // Group size belongs to one person's hits: a match has none.
    expect(series[0].measures.find((measure) => measure.key === 'group')).toBeUndefined();
  });

  it('keeps only the latest sessions', () => {
    const many = Array.from({ length: 25 }, (_, i) => bullseye(i + 1, [6, 7, 5, 8, 6]));
    expect(buildProgress(many).series[0].measures[0].points).toHaveLength(20);
    expect(buildProgress(many, { limit: 3 }).series[0].measures[0].points.map((point) => point.id)).toEqual(['s23', 's24', 's25']);
  });

  it('says best and latest the right way round for each measure', () => {
    expect(describeProgress({ lowerIsBetter: false, points: [{ value: 60 }, { value: 90 }, { value: 75 }] })).toEqual({ best: 90, latest: 75, count: 3 });
    expect(describeProgress({ lowerIsBetter: true, points: [{ value: 14 }, { value: 9 }, { value: 11 }] })).toEqual({ best: 9, latest: 11, count: 3 });
  });
});

describe('the bests', () => {
  it('are one for each game on each target that has a record, the latest set first', () => {
    const bests = allBests([bullseye(20, [6, 7, 5, 8, 6]), bullseye(22, [9, 9, 8, 9, 10]), threeOhOne(21, 2), threeOhOne(23, 5)]);
    expect(bests.map((best) => [best.label, best.sessionId, best.value])).toEqual([
      ['Rings · Bullseye', 's22', 90],
      ['Darts · 301', 's21', 8],
    ]);
  });

  it('stay with the first to do it when a later session only equals it', () => {
    const bests = allBests([bullseye(22, [9, 9, 8, 9, 10]), bullseye(20, [9, 9, 8, 9, 10])]);
    expect(bests[0].sessionId).toBe('s20');
  });

  it('are none when nothing qualifies', () => {
    expect(allBests([bullseye(20, [9, 9])])).toEqual([]);
  });
});

describe('a session in the list', () => {
  it('is named by its target and its game', () => {
    expect(comboLabel('lr-10', 'bullseye')).toBe('Rings · Bullseye');
    expect(comboLabel('deer', 'zones')).toBe('Deer · Free aim');
    expect(sessionTitle(bullseye(20, [9]))).toBe('Rings · Bullseye');
    expect(sessionTitle(session(20, rings, { id: 'ring', ring: 5 }, [onRing(5)]))).toBe('Rings · Ring hunt 5');
    expect(sessionTitle(threeOhOne(20))).toBe('Darts · 301');
    expect(sessionTitle({ scored: false, hits: [] })).toBe('No target: shots counted');
    // A session saved under an old name for its target is listed under the name it has now.
    expect(sessionTitle(session(20, { id: 'practical' }, { id: 'zones' }, []))).toBe('Octagon · Free aim');
  });

  it('says how it came out, by what its game is about', () => {
    expect(sessionResult(bullseye(20, [9, 8, 10]))).toBe('27 of 30 points');
    expect(sessionResult(threeOhOne(20))).toBe('Finished in 6 shots');
    expect(sessionResult(session(20, darts, { id: 'countdown' }, [{ ...dart(20, 41), call: '301' }]))).toBe('241 left of 301');
    expect(sessionResult(session(20, dots, { id: 'call' }, [{ targetX: -0.45, targetY: -0.7, call: 'dot-1', tMs: 1000 }]))).toBe('1 call hit in 1 shot');
    expect(sessionResult({ scored: false, hits: [{}, {}] })).toBe('2 shots');
  });

  it('names the winner of a match, and how each player did', () => {
    const players = { names: ['Gabriel', 'Dad'], turn: 5, hitsEach: 10 };
    const hits = [...Array.from({ length: 10 }, (_, i) => ({ ...onRing(7, i), player: 0 })), ...Array.from({ length: 10 }, (_, i) => ({ ...onRing(9, i + 10), player: 1 }))];
    expect(sessionResult(session(20, rings, { id: 'bullseye' }, hits, { players }))).toBe('Dad won · Gabriel 70 points, Dad 90 points');
    expect(sessionResult(session(20, rings, { id: 'bullseye' }, hits.slice(0, 11), { players }))).toBe('Not played out · Gabriel 70 points, Dad 9 points');
  });
});

describe('distance, in progress and bests', () => {
  const near = (n, ringsHit) => bullseye(n, ringsHit, { distanceYd: 3 });
  const far = (n, ringsHit) => bullseye(n, ringsHit, { distanceYd: 10 });

  it('charts a game on a target for each distance by itself, and says the distance', () => {
    const { series } = buildProgress([near(20, [9, 9, 9, 9, 9]), near(21, [10, 9, 10, 9, 10]), far(22, [6, 7, 5, 8, 6]), far(23, [7, 8, 6, 8, 7])]);
    expect(series.map((item) => item.label)).toEqual(['Rings · Bullseye · 10 yd', 'Rings · Bullseye · 3 yd']);
    expect(series[0].measures[0].points.map((point) => point.id)).toEqual(['s22', 's23']);
    expect(series[1].measures[0].points.map((point) => point.id)).toEqual(['s20', 's21']);
  });

  it('does not chart two sessions at different distances as one line', () => {
    expect(buildProgress([near(20, [9, 9, 9, 9, 9]), far(21, [6, 7, 5, 8, 6])]).series).toEqual([]);
  });

  it('keeps a best for each distance, so a far one is not judged against a near one', () => {
    const bests = allBests([near(20, [10, 10, 10, 10, 10]), far(21, [6, 7, 5, 8, 6]), far(22, [7, 8, 6, 8, 7])]);
    expect(bests.map((best) => [best.label, best.sessionId, best.distanceYd])).toEqual([
      ['Rings · Bullseye · 10 yd', 's22', 10],
      ['Rings · Bullseye · 3 yd', 's20', 3],
    ]);
  });

  it('keeps sessions from before distances were asked for as a group of their own', () => {
    const bests = allBests([bullseye(20, [9, 9, 9, 9, 9]), near(21, [6, 7, 5, 8, 6])]);
    expect(bests.map((best) => best.label)).toEqual(['Rings · Bullseye · 3 yd', 'Rings · Bullseye']);
    expect(comboLabel('lr-10', 'bullseye', 7)).toBe('Rings · Bullseye · 7 yd');
    expect(comboLabel('lr-10', 'bullseye', null)).toBe('Rings · Bullseye');
  });
});
