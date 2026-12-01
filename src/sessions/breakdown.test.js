import { describe, expect, it } from 'vitest';
import { getTarget } from '../calibration/targets.js';
import { hitByHit, landings } from './breakdown.js';

/** A saved hit at a place in millimetres on a target. */
const at = (target, xMm, yMm, extra = {}) => ({ targetX: xMm / target.unitMm, targetY: yMm / target.unitMm, ...extra });
const session = (target, game, hits, extra = {}) => ({ scored: true, targetId: target.id, game, hits, ...extra });

const rings = getTarget('lr-10');
const darts = getTarget('darts');
const stall = getTarget('carnival');
const rescue = getTarget('rescue');
const dots = getTarget('dots');

/** A hit on the rings: ring 10 is the middle, each ring 8 mm wide. */
const onRing = (ring) => at(rings, (10 - ring) * 8 + 4, 0);
const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
/** A hit on the dartboard: on a number, `r` mm out (25 a single, 41 the treble, 66 the double). */
const dart = (n, r, extra) => {
  const angle = (ORDER.indexOf(n) * 18 * Math.PI) / 180;
  return at(darts, r * Math.sin(angle), -r * Math.cos(angle), extra);
};

describe('where the hits landed', () => {
  it('counts the hits on each ring, best ring first, and leaves out rings with none', () => {
    const rows = landings(session(rings, { id: 'bullseye' }, [onRing(9), onRing(7), onRing(9), onRing(10), at(rings, 88, 88)]));
    expect(rows).toEqual([
      { label: 'Ring 10', count: 1 },
      { label: 'Ring 9', count: 2 },
      { label: 'Ring 7', count: 1 },
      { label: 'Off the rings', count: 1 },
    ]);
  });

  it('counts by zone on a zone target, in the target’s own order, misses last', () => {
    const hits = [at(stall, 0, 88), at(stall, 0, -22), at(stall, -54, -67), at(stall, 40, 50), at(stall, 22, 88)];
    expect(landings(session(stall, { id: 'zones' }, hits))).toEqual([
      { label: 'The star', count: 1 },
      { label: 'A duck', count: 1 },
      { label: 'A can', count: 2 },
      { label: 'Missed', count: 1 },
    ]);
  });

  it('counts the dartboard’s sixty pieces by kind', () => {
    const hits = [dart(20, 41), dart(5, 41), dart(1, 25), dart(20, 66), at(darts, 0, 0), at(darts, 8, 0), at(darts, 80, -100)];
    expect(landings(session(darts, { id: 'zones' }, hits))).toEqual([
      { label: 'Bull', count: 1 },
      { label: 'Outer bull', count: 1 },
      { label: 'Trebles', count: 2 },
      { label: 'Doubles', count: 1 },
      { label: 'Singles', count: 1 },
      { label: 'Missed', count: 1 },
    ]);
  });

  it('is where the hit landed, whatever the game made of it', () => {
    // In Called shot a hit on the wrong dot scores nothing, and it still landed on a dot.
    const rows = landings(session(dots, { id: 'call' }, [at(dots, 0, 0, { call: 'dot-1' })]));
    expect(rows).toEqual([{ label: 'Middle of a dot', count: 1 }]);
  });

  it('has nothing to say about a session that was not scored', () => {
    expect(landings({ scored: false, hits: [{ x: 0.5, y: 0.5 }] })).toBeNull();
  });
});

describe('how the game went, shot by shot', () => {
  it('is the points of each hit in an ordinary game, on a scale up to the best a hit can score', () => {
    const chart = hitByHit(session(rings, { id: 'bullseye' }, [onRing(9), onRing(4), at(rings, 88, 88)]));
    expect(chart).toMatchObject({ kind: 'columns', title: 'Points, shot by shot', unit: 'points', yMin: 0, yMax: 10, names: null });
    expect(chart.bars).toEqual([
      { x: 1, y: 9, who: 0 },
      { x: 2, y: 4, who: 0 },
      { x: 3, y: 0, who: 0 },
    ]);
  });

  it('goes below zero for a hit that costs points', () => {
    const chart = hitByHit(session(rescue, { id: 'zones' }, [at(rescue, -18, -78), at(rescue, 20, 62)]));
    expect(chart.bars.map((bar) => bar.y)).toEqual([10, -10]);
    expect(chart).toMatchObject({ yMin: -10, yMax: 10 });
  });

  it('is the points left in 301, starting from 301', () => {
    const hits = [dart(20, 41, { call: '301' }), dart(20, 41, { call: '241' }), at(darts, 80, -100, { call: '181' }), dart(19, 25, { call: '181' })];
    const chart = hitByHit(session(darts, { id: 'countdown' }, hits));
    expect(chart).toMatchObject({ kind: 'steps', title: 'Points left, shot by shot', unit: 'left', yMin: 0, yMax: 301, names: null });
    expect(chart.lines).toEqual([
      [
        { x: 0, y: 301 },
        { x: 1, y: 241 },
        { x: 2, y: 181 },
        { x: 3, y: 181 },
        { x: 4, y: 162 },
      ],
    ]);
  });

  it('gives each of two players a line of their own, by their own hits', () => {
    const players = { names: ['Gabriel', 'Dad'], turn: 3, hitsEach: 15 };
    const hits = [dart(20, 41, { call: '301', player: 0 }), dart(1, 25, { call: '301', player: 1 }), dart(1, 25, { call: '300', player: 1 })];
    const chart = hitByHit(session(darts, { id: 'countdown' }, hits, { players }));
    expect(chart.names).toEqual(['Gabriel', 'Dad']);
    expect(chart.lines[0].map((point) => point.y)).toEqual([301, 241]);
    expect(chart.lines[1].map((point) => point.y)).toEqual([301, 300, 299]);
  });

  it('is the things still standing in Clear the stall', () => {
    const none = '0'.repeat(16);
    const oneDown = `1${'0'.repeat(15)}`;
    const hits = [at(stall, -54, -67, { call: none }), at(stall, -54, -67, { call: oneDown }), at(stall, 0, -22, { call: oneDown })];
    const chart = hitByHit(session(stall, { id: 'clear' }, hits));
    expect(chart).toMatchObject({ kind: 'steps', title: 'Still standing, shot by shot', unit: 'standing', yMax: 16 });
    expect(chart.lines[0].map((point) => point.y)).toEqual([16, 15, 15, 14]);
  });

  it('is the seconds each call took in Called shot, leaving out the first', () => {
    const spots = { 'dot-1': [-45, -70], 'dot-2': [45, -70], 'dot-3': [0, 0] };
    const hit = (call, tMs, on = call) => at(dots, ...spots[on], { call, tMs });
    const hits = [hit('dot-1', 3000), hit('dot-2', 4000, 'dot-3'), hit('dot-2', 5500), hit('dot-3', 9700)];
    const chart = hitByHit(session(dots, { id: 'call' }, hits));
    expect(chart).toMatchObject({ kind: 'columns', title: 'Seconds for each call', unit: 's', xName: 'Call', yMax: 4.2 });
    expect(chart.bars).toEqual([
      { x: 2, y: 2.5, who: 0 },
      { x: 3, y: 4.2, who: 0 },
    ]);
    // One call hit is not enough to time anything.
    expect(hitByHit(session(dots, { id: 'call' }, hits.slice(0, 2)))).toBeNull();
  });

  it('marks whose hit each column was, with two players', () => {
    const players = { names: ['Gabriel', 'Dad'], turn: 5, hitsEach: 10 };
    const chart = hitByHit(session(rings, { id: 'bullseye' }, [{ ...onRing(9), player: 0 }, { ...onRing(6), player: 1 }], { players }));
    expect(chart.names).toEqual(['Gabriel', 'Dad']);
    expect(chart.bars).toEqual([
      { x: 1, y: 9, who: 0 },
      { x: 2, y: 6, who: 1 },
    ]);
  });

  it('is nothing for a session with no hits, or one that was not scored', () => {
    expect(hitByHit(session(rings, { id: 'bullseye' }, []))).toBeNull();
    expect(hitByHit({ scored: false, hits: [{ x: 0.5, y: 0.5 }] })).toBeNull();
  });
});
