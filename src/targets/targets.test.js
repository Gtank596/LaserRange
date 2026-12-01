import { describe, expect, it } from 'vitest';
import { createMapper } from '../calibration/calibration.js';
import { createTargetLock } from '../calibration/targetLock.js';
import { finderOptions, frameAspect, frameShapes, getTarget, identifyTarget, loadTargetId, MARK_MM, nearestShape, printableTargetSvg, saveTargetId, sheetSizeMm, TARGETS } from '../calibration/targets.js';
import { chooseView, fromView, toView, viewParams, WHOLE_VIEW } from '../calibration/view.js';
import { DEFAULT_DETECTION_PARAMS } from '../detection/params.js';
import { callables, describeJudged, gameLabel, gameRules, judgeHit, pickCall, scoreGame, cleanGame } from '../games/games.js';
import { summarizeSession } from '../sessions/metrics.js';
import { shapeBounds, shapeContains, smoothClosed } from './shapes.js';
import { zoneAt } from './zones.js';

const zoneTargets = Object.values(TARGETS).filter((target) => target.kind === 'zones');
const zoneId = (target, x, y) => zoneAt(target, x, y)?.id ?? null;

describe('shapes', () => {
  it('draws a smooth outline through every point given, sharp corners included', () => {
    const points = [[0, 0], [10, 0, 1], [10, 10], [0, 10]];
    const outline = smoothClosed(points, 6);
    expect(outline).toHaveLength(24);
    for (const [x, y] of points) expect(outline.some((p) => Math.hypot(p[0] - x, p[1] - y) < 1e-9)).toBe(true);
  });

  it('tells inside from outside for each kind of shape', () => {
    expect(shapeContains({ type: 'circle', cx: 5, cy: 5, r: 2 }, 6, 6)).toBe(true);
    expect(shapeContains({ type: 'circle', cx: 5, cy: 5, r: 2 }, 7, 7)).toBe(false);
    expect(shapeContains({ type: 'circle', cx: 0, cy: 0, r: 2 }, 2, 0)).toBe(true); // on the edge counts
    expect(shapeContains({ type: 'ellipse', cx: 0, cy: 0, rx: 10, ry: 2 }, 9, 0)).toBe(true);
    expect(shapeContains({ type: 'ellipse', cx: 0, cy: 0, rx: 10, ry: 2 }, 0, 3)).toBe(false);
    const square = { type: 'poly', points: [[0, 0], [10, 0], [10, 10], [0, 10]] };
    expect(shapeContains(square, 5, 5)).toBe(true);
    expect(shapeContains(square, 11, 5)).toBe(false);
  });
});

describe('every target', () => {
  it('fits a Letter and an A4 page inside 10 mm margins', () => {
    for (const target of Object.values(TARGETS)) {
      const sheet = sheetSizeMm(target);
      expect(sheet.width, target.id).toBeLessThanOrEqual(190); // A4 is the narrower
      expect(sheet.height, target.id).toBeLessThanOrEqual(259.4); // Letter is the shorter
    }
  });

  it('prints as a sheet of its own size with a border', () => {
    for (const target of Object.values(TARGETS)) {
      const svg = printableTargetSvg(target);
      const sheet = sheetSizeMm(target);
      expect(svg).toContain(`width="${sheet.width}mm"`);
      expect(svg).toContain(`stroke-width="${target.frameMm}"`);
    }
  });

  it('tells the frame finder its shape', () => {
    expect(frameAspect(getTarget('lr-10'))).toBe(1);
    expect(finderOptions(getTarget('deer'))).toEqual({ frameShare: 5 / 184, frameShareTall: 5 / 244, aspect: 244 / 184 });
  });

  it('is remembered on the device, and an unknown one is the ring target', () => {
    const items = new Map();
    const storage = { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, value) };
    expect(loadTargetId(storage)).toBe('lr-10');
    expect(saveTargetId('deer', storage)).toBe(true);
    expect(loadTargetId(storage)).toBe('deer');
    expect(saveTargetId('moose', storage)).toBe(false);
    expect(getTarget('moose').id).toBe('lr-10');
  });
});

describe('targets made of zones', () => {
  it('keep every shape clear of the border, where the app looks for white paper', () => {
    for (const target of zoneTargets) {
      for (const zone of target.zones) {
        for (const shape of zone.shapes) {
          const box = shapeBounds(shape);
          expect(Math.max(-box.x0, box.x1), `${target.id} ${zone.id} sideways`).toBeLessThanOrEqual(target.widthMm / 2 - 13);
          expect(Math.max(-box.y0, box.y1), `${target.id} ${zone.id} up and down`).toBeLessThanOrEqual(target.heightMm / 2 - 13);
        }
      }
    }
  });

  it('print each zone’s points inside that zone', () => {
    for (const target of zoneTargets) {
      for (const zone of target.zones) {
        // Not every zone carries a number: a dartboard's eighty pieces do not.
        for (const at of zone.label ? [zone.label, ...(zone.moreLabels ?? [])] : []) {
          expect(zoneId(target, at.x, at.y), `${target.id} ${zone.id}`).toBe(zone.id);
        }
      }
    }
  });

  it('never give more than the target’s stated most for one hit', () => {
    for (const target of zoneTargets) expect(Math.max(...target.zones.map((zone) => zone.points))).toBe(target.maxPoints);
  });
});

describe('the deer', () => {
  const deer = getTarget('deer');
  it('scores the heart, the lungs, the rest of the animal, and nothing for a miss', () => {
    expect(zoneId(deer, 22, 19)).toBe('heart');
    expect(zoneId(deer, 5, 5)).toBe('lungs');
    expect(zoneId(deer, -30, 10)).toBe('body');
    expect(zoneId(deer, 29, 80)).toBe('body'); // a front leg
    expect(zoneId(deer, 50, -40)).toBe('body'); // the neck
    expect(zoneId(deer, -60, -60)).toBeNull(); // above the back
    expect(zoneId(deer, 0, 70)).toBeNull(); // between the legs
  });

  it('counts the antlers like the rest of the deer, to the thickness they are drawn at', () => {
    expect(zoneAt(deer, 70, -96)).toMatchObject({ id: 'body', points: 3 }); // the tip of a beam
    expect(zoneId(deer, 63, -100)).toBe('body'); // halfway up a tine
    expect(zoneId(deer, 64.5, -100)).toBe('body'); // 1.3 mm off the tine's middle: still on it
    expect(zoneId(deer, 66.5, -100)).toBeNull(); // 3.3 mm off: beside it
    expect(zoneId(deer, 44, -96)).toBeNull(); // the gap between two tines
  });
});

describe('the rescue target', () => {
  const rescue = getTarget('rescue');
  it('takes points away for the friend and gives most for a marked spot on the threat', () => {
    expect(zoneAt(rescue, 20, -58)).toMatchObject({ id: 'friend', points: -10 });
    expect(zoneAt(rescue, -18, -78)).toMatchObject({ id: 'spot', points: 10 }); // head
    expect(zoneAt(rescue, -60, -28)).toMatchObject({ id: 'spot', points: 10 }); // shoulder
    expect(zoneAt(rescue, -65, 14)).toMatchObject({ id: 'spot', points: 10 }); // elbow
    expect(zoneAt(rescue, -44, 74)).toMatchObject({ id: 'spot', points: 10 }); // hip
    expect(zoneAt(rescue, -2, -87)).toMatchObject({ id: 'head', points: 8 });
    expect(zoneAt(rescue, -48, 48)).toMatchObject({ id: 'threat', points: 5 });
  });

  it('keeps every marked spot wholly on the threat, clear of the friend', () => {
    const spots = rescue.zones.find((zone) => zone.id === 'spot').shapes;
    for (const spot of spots) {
      for (let k = 0; k < 16; k++) {
        const angle = (k / 16) * Math.PI * 2;
        const x = spot.cx + Math.cos(angle) * (spot.r + 1.5);
        const y = spot.cy + Math.sin(angle) * (spot.r + 1.5);
        expect(['head', 'threat', 'arm'], `just outside the spot at ${spot.cx}, ${spot.cy}`).toContain(zoneId(rescue, x, y));
      }
    }
  });

  it('puts the threat’s arm in front of the friend, and the friend in front of the threat', () => {
    expect(zoneId(rescue, -8, -3)).toBe('arm'); // the forearm, where it crosses the friend's chest
    expect(zoneId(rescue, -70, -10)).toBe('arm'); // the upper arm
    expect(zoneId(rescue, -68, 60)).toBeNull(); // below the elbow there is air beside the body, not more body
    expect(zoneId(rescue, 0, 60)).toBe('friend'); // the threat's body is behind here
    expect(zoneId(rescue, 3, -62)).toBe('friend'); // where the two heads overlap, the friend's is in front
  });
});

describe('five dots', () => {
  const dots = getTarget('dots');
  it('scores the middle of a dot above the rest of it', () => {
    expect(zoneAt(dots, 45, 70)).toMatchObject({ id: 'centre', points: 10 });
    expect(zoneAt(dots, 45, 85)).toMatchObject({ id: 'dot', points: 6 });
    expect(zoneId(dots, 0, 35)).toBeNull();
  });
});

describe('scoring a zone target', () => {
  const deer = getTarget('deer');
  const rescue = getTarget('rescue');
  // Saved hits are in target units: millimetres over the target's unitMm.
  const at = (target, xMm, yMm) => ({ x: xMm / target.unitMm, y: yMm / target.unitMm });

  it('has no game to choose: it always scores by its zones', () => {
    expect(cleanGame({ id: 'ring', ring: 5 }, deer)).toEqual({ id: 'zones' });
    expect(gameLabel(null, deer)).toBe('Deer');
    expect(gameRules(null, deer)).toBe('Heart 10, Lungs 8, Elsewhere on the deer 3. A miss scores 0. The antlers count like the rest of the deer.');
  });

  it('judges and describes a hit', () => {
    const heart = judgeHit(at(deer, 22, 19), deer, null);
    expect(heart).toMatchObject({ zone: 'heart', points: 10, max: 10 });
    expect(describeJudged(heart, null, deer)).toBe('Heart · 10 points');
    const miss = judgeHit(at(deer, -60, -60), deer, null);
    expect(describeJudged(miss, null, deer)).toBe('missed · 0 points');
    const friend = judgeHit(at(rescue, 20, -58), rescue, null);
    expect(describeJudged(friend, null, rescue)).toBe('The friend · −10 points');
  });

  it('adds up, counts by zone, and reads a total below zero as 0%', () => {
    const totals = scoreGame([at(rescue, 20, -58), at(rescue, 20, -58), at(rescue, -18, -78), at(rescue, 80, 110)], rescue, null);
    expect(totals).toMatchObject({ hits: 4, score: -10, maxScore: 40, accuracyPct: 0, onTarget: 3, onGoal: null });
    expect(totals.zoneCounts).toEqual({ friend: 2, spot: 1, off: 1 });
  });

  it('gives a session its totals and its group size in millimetres on the paper', () => {
    const hits = [at(deer, 22, 19), at(deer, 5, 5), at(deer, -60, -60)].map((p) => ({ targetX: p.x, targetY: p.y }));
    const summary = summarizeSession({ hits, scored: true, targetId: 'deer' });
    expect(summary).toMatchObject({ score: 18, maxScore: 30, accuracyPct: 60, onTarget: 2, game: { id: 'zones' } });
    expect(summary.groupMm).toBeCloseTo(Math.hypot(82, 79), 6);
  });
});

describe('lining up on a tall frame', () => {
  const corners = [
    { x: 0.2, y: 0.1 },
    { x: 0.8, y: 0.1 },
    { x: 0.8, y: 0.9 },
    { x: 0.2, y: 0.9 },
  ];

  it('puts the frame’s corners and middle where the target’s own sizes say', () => {
    const mapper = createMapper({ corners, targetId: 'deer' });
    const topLeft = mapper.imageToTarget(0.2, 0.1);
    expect(topLeft.x).toBeCloseTo(-0.92, 9);
    expect(topLeft.y).toBeCloseTo(-1.22, 9);
    const middle = mapper.imageToTarget(0.5, 0.5);
    expect(middle.x).toBeCloseTo(0, 9);
    expect(middle.y).toBeCloseTo(0, 9);
    const back = mapper.targetToImage(0.22, 0.19); // the heart
    expect(mapper.imageToTarget(back.x, back.y).x).toBeCloseTo(0.22, 9);
  });

  it('leaves the ring target’s mapping as it was: 1 is the outer ring', () => {
    const mapper = createMapper({ corners, targetId: 'lr-10' });
    // The outer ring is 80 mm out on a 180 mm square: 80/90 of the way from the middle to the edge.
    const edge = mapper.targetToImage(1, 0);
    expect(edge.x).toBeCloseTo(0.5 + 0.3 * (80 / 90), 9);
  });
});

describe('corner marks', () => {
  const all = Object.values(TARGETS);
  const differing = (a, b) => a.marks.filter((mark, i) => mark !== b.marks[i]).length;

  it('give every sheet that shares its shape with another two marked corners, or all four', () => {
    for (const shape of frameShapes()) {
      if (shape.targets.length < 2) continue;
      for (const target of shape.targets) expect([2, 4], target.id).toContain(target.marks.filter(Boolean).length);
    }
  });

  it('give no two sheets of one shape the same marks', () => {
    for (const shape of frameShapes()) {
      const codes = shape.targets.map((target) => target.marks.join(''));
      expect(new Set(codes).size).toBe(codes.length);
    }
    // Seven tall sheets: every way of marking two corners, and the one of marking four.
    expect(nearestShape(244 / 184).targets).toHaveLength(7);
  });

  it('differ in at least two corners between any two sheets of one shape, so one misread corner matches nothing', () => {
    for (const shape of frameShapes()) {
      for (const a of shape.targets) {
        for (const b of shape.targets) if (a !== b) expect(differing(a, b), `${a.id} and ${b.id}`).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('are printed, and sit inside the corners clear of where the finder looks for white paper', () => {
    for (const target of all) {
      const squares = printableTargetSvg(target).split(`width="${MARK_MM}" height="${MARK_MM}" fill="#000"`).length - 1;
      expect(squares, target.id).toBe(target.marks.filter(Boolean).length);
      // The finder samples from 10% along each side; a mark ends 13 mm from the corner.
      expect((target.frameMm + MARK_MM) / Math.min(target.widthMm, target.heightMm), target.id).toBeLessThan(0.1);
    }
  });

  it('name each sheet from its shape and marks', () => {
    for (const target of all) {
      expect(identifyTarget(frameAspect(target), target.marks, 'lr-10').id, target.id).toBe(target.id);
    }
    expect(nearestShape(1.3).targets.map((target) => target.id)).toContain('deer');
    expect(nearestShape(0.95).targets.map((target) => target.id)).toEqual(['lr-10']);
  });
});

describe('a closer view of a small sheet', () => {
  const small = [
    { x: 0.5, y: 0.2 },
    { x: 0.7, y: 0.2 },
    { x: 0.7, y: 0.6 },
    { x: 0.5, y: 0.6 },
  ];
  const big = [
    { x: 0.28, y: 0.2 },
    { x: 0.72, y: 0.2 },
    { x: 0.72, y: 0.55 },
    { x: 0.28, y: 0.55 },
  ];

  it('is not used when the sheet already fills a good part of the picture, as in every session run so far', () => {
    expect(chooseView(big)).toBe(WHOLE_VIEW);
    expect(viewParams(DEFAULT_DETECTION_PARAMS, WHOLE_VIEW)).toBe(DEFAULT_DETECTION_PARAMS);
  });

  it('is the sheet with a margin round it, kept inside the picture', () => {
    const view = chooseView(small);
    expect(view.x).toBeCloseTo(0.48, 9);
    expect(view.w).toBeCloseTo(0.24, 9);
    expect(view.y).toBeCloseTo(0.16, 9);
    expect(view.h).toBeCloseTo(0.48, 9);
    const edge = chooseView(small.map((p) => ({ x: p.x + 0.29, y: p.y })));
    expect(edge.x + edge.w).toBeLessThanOrEqual(1);
  });

  it('turns a point of the picture into a point of the view and back', () => {
    const view = chooseView(small);
    const inside = toView(view, { x: 0.6, y: 0.4 });
    expect(inside.x).toBeCloseTo(0.5, 9);
    expect(inside.y).toBeCloseTo(0.5, 9);
    const back = fromView(view, inside);
    expect(back.x).toBeCloseTo(0.6, 9);
    expect(back.y).toBeCloseTo(0.4, 9);
  });

  it('keeps the limits of the detector the same amount of the real scene', () => {
    const view = chooseView(small);
    const params = viewParams(DEFAULT_DETECTION_PARAMS, view);
    const area = view.w * view.h;
    // 1% of the picture is this share of the view.
    expect(params.maxAreaFraction * area).toBeCloseTo(DEFAULT_DETECTION_PARAMS.maxAreaFraction, 9);
    expect(params.haloMin * view.w).toBeCloseTo(DEFAULT_DETECTION_PARAMS.haloMin, 9);
    expect(params.redDelta).toBe(DEFAULT_DETECTION_PARAMS.redDelta);
    // A view so small that a limit would pass all of it is capped.
    expect(viewParams(DEFAULT_DETECTION_PARAMS, { x: 0, y: 0, w: 0.1, h: 0.1 }).maxCandidateFraction).toBe(0.9);
  });
});

describe('finding the same sheet twice', () => {
  const corners = [
    { x: 0.2, y: 0.2 },
    { x: 0.8, y: 0.2 },
    { x: 0.8, y: 0.8 },
    { x: 0.2, y: 0.8 },
  ];

  it('needs the sheet to be read as the same target both times', () => {
    const lock = createTargetLock();
    expect(lock.offer({ found: true, corners, key: 'deer' }).locked).toBe(false);
    expect(lock.offer({ found: true, corners, key: 'rescue' }).locked).toBe(false);
    expect(lock.offer({ found: true, corners, key: 'rescue' }).locked).toBe(true);
  });
});

describe('a slice of a ring', () => {
  const top = { type: 'sector', cx: 0, cy: 0, r0: 10, r1: 20, a0: -9, a1: 9 };
  const right = { type: 'sector', cx: 0, cy: 0, r0: 10, r1: 20, a0: 81, a1: 99 };

  it('holds points between its two distances and its two angles, measured clockwise from straight up', () => {
    expect(shapeContains(top, 0, -15)).toBe(true); // straight up
    expect(shapeContains(top, 2, -15)).toBe(true); // a little clockwise
    expect(shapeContains(top, -2, -15)).toBe(true); // a little the other way: its angles start below zero
    expect(shapeContains(top, 0, -5)).toBe(false); // too near the middle
    expect(shapeContains(top, 0, -25)).toBe(false); // too far out
    expect(shapeContains(top, 15, 0)).toBe(false); // to the right
    expect(shapeContains(right, 15, 0)).toBe(true);
    expect(shapeContains(right, 0, 15)).toBe(false); // straight down
  });
});

describe('a band: inside one shape and outside another', () => {
  const ring = { type: 'band', outer: { type: 'ellipse', cx: 0, cy: 16, rx: 26, ry: 33 }, inner: { type: 'ellipse', cx: 0, cy: 16, rx: 14, ry: 18 } };

  it('holds the ring and not the middle', () => {
    expect(shapeContains(ring, 20, 16)).toBe(true);
    expect(shapeContains(ring, 0, 16 - 25)).toBe(true);
    expect(shapeContains(ring, 0, 16)).toBe(false); // the middle
    expect(shapeContains(ring, 30, 16)).toBe(false); // beyond it
  });

  it('is as big as its outer shape', () => {
    expect(shapeBounds(ring)).toEqual({ x0: -26, y0: -17, x1: 26, y1: 49 });
  });
});

describe('the silhouette', () => {
  const figure = getTarget('silhouette');
  it('scores 11 on the X, 10 on the ring round it and one less for each ring out, then 5 on the rest of the figure', () => {
    expect(zoneAt(figure, 0, 16)).toMatchObject({ id: 'x', points: 11 });
    expect(figure.maxPoints).toBe(11);
    expect(printableTargetSvg(figure)).toContain('>X</text>'); // still printed as an X
    expect(zoneAt(figure, 10, 16)).toMatchObject({ id: 'ten', points: 10 });
    expect(zoneAt(figure, 20, 16)).toMatchObject({ id: 'nine', points: 9 });
    expect(zoneAt(figure, 32, 16)).toMatchObject({ id: 'eight', points: 8 });
    expect(zoneAt(figure, 44, 16)).toMatchObject({ id: 'seven', points: 7 });
    expect(zoneAt(figure, 56, 16)).toMatchObject({ id: 'figure', points: 5 });
    expect(zoneAt(figure, 0, -78)).toMatchObject({ id: 'figure', points: 5 }); // the head
    expect(zoneId(figure, 40, -80)).toBeNull(); // beside the head
  });

  it('is the same on both sides', () => {
    for (const [x, y] of [[30, -40], [58, 0], [61, 80], [15, -70], [50, -44]]) {
      expect(zoneId(figure, -x, y)).toBe(zoneId(figure, x, y));
    }
  });

  it('keeps every ring wholly on the figure', () => {
    const outer = figure.zones.find((zone) => zone.id === 'seven').shapes[0];
    for (let k = 0; k < 48; k++) {
      const angle = (k / 48) * Math.PI * 2;
      const x = outer.cx + Math.cos(angle) * (outer.rx + 1);
      const y = outer.cy + Math.sin(angle) * (outer.ry + 1);
      expect(zoneId(figure, x, y), `just outside the 7 ring at ${x.toFixed(0)}, ${y.toFixed(0)}`).toBe('figure');
    }
  });
});

describe('the dartboard', () => {
  const darts = getTarget('darts');
  /** A point at a distance from the middle, at a number's place on the board (0 is the top, going clockwise). */
  const at = (place, r) => [r * Math.sin((place * 18 * Math.PI) / 180), -r * Math.cos((place * 18 * Math.PI) / 180)];

  it('has 20 at the top and the numbers in a real board’s order', () => {
    expect(zoneAt(darts, ...at(0, 25)).name).toBe('Single 20');
    expect(zoneAt(darts, ...at(1, 25)).name).toBe('Single 1');
    expect(zoneAt(darts, ...at(5, 25)).name).toBe('Single 6'); // to the right
    expect(zoneAt(darts, ...at(10, 25)).name).toBe('Single 3'); // at the bottom
    expect(zoneAt(darts, ...at(15, 25)).name).toBe('Single 11'); // to the left
    expect(zoneAt(darts, ...at(19, 25)).name).toBe('Single 5');
  });

  it('doubles on the outer ring, trebles on the inner one, and scores the bull 50 and the ring round it 25', () => {
    expect(zoneAt(darts, ...at(0, 66))).toMatchObject({ name: 'Double 20', points: 40 });
    expect(zoneAt(darts, ...at(0, 41))).toMatchObject({ name: 'Treble 20', points: 60 });
    expect(zoneAt(darts, ...at(0, 55))).toMatchObject({ name: 'Single 20', points: 20 }); // between the rings
    expect(zoneAt(darts, ...at(9, 41))).toMatchObject({ name: 'Treble 17', points: 51 });
    expect(zoneAt(darts, 0, 0)).toMatchObject({ name: 'Bull', points: 50 });
    expect(zoneAt(darts, 8, 0)).toMatchObject({ name: 'Outer bull', points: 25 });
    expect(zoneId(darts, ...at(0, 72))).toBeNull(); // off the board
    expect(zoneId(darts, ...at(0, 76))).toBeNull(); // on a printed number: a miss
  });

  it('covers the whole board with no gaps between slices', () => {
    for (let k = 0; k < 360; k += 3) {
      for (const r of [3, 8, 20, 41, 55, 66]) {
        const x = r * Math.sin((k * Math.PI) / 180);
        const y = -r * Math.cos((k * Math.PI) / 180);
        expect(zoneId(darts, x, y), `at ${k} degrees, ${r} mm out`).not.toBeNull();
      }
    }
  });

  it('states its rules in a sentence and its scoring card in five lines, not sixty-two', () => {
    expect(darts.zones).toHaveLength(62);
    expect(gameRules(null, darts)).toBe(darts.rules);
    expect(darts.scoring).toHaveLength(5);
  });

  it('can be played as Called shot: any part of the called number’s slice counts', () => {
    const CALL = { id: 'call' };
    const hit = (place, r) => ({ x: at(place, r)[0] / darts.unitMm, y: at(place, r)[1] / darts.unitMm });
    expect(judgeHit(hit(0, 41), darts, CALL, 'n20')).toMatchObject({ zone: 'called', points: 10 }); // the treble
    expect(judgeHit(hit(0, 25), darts, CALL, 'n20')).toMatchObject({ zone: 'called', points: 10 });
    expect(judgeHit(hit(1, 25), darts, CALL, 'n20')).toMatchObject({ zone: 'wrong', points: 0 });
    expect(judgeHit(hit(0, 3), darts, CALL, 'bull')).toMatchObject({ zone: 'called', points: 10 });
    expect(judgeHit(hit(0, 3), darts, CALL, 'n20')).toMatchObject({ zone: 'wrong', points: 0 });
  });

  it('can be called a double or a treble, and then only that ring of the number counts', () => {
    const CALL = { id: 'call' };
    const hit = (place, r) => ({ x: at(place, r)[0] / darts.unitMm, y: at(place, r)[1] / darts.unitMm });
    // 41 mm out is the treble ring, 66 the double ring, 25 and 55 plain parts of the slice.
    expect(judgeHit(hit(0, 41), darts, CALL, 't20')).toMatchObject({ zone: 'called', zoneName: 'Treble 20', points: 10 });
    expect(judgeHit(hit(0, 25), darts, CALL, 't20')).toMatchObject({ zone: 'wrong', points: 0 }); // the same number, not its treble
    expect(judgeHit(hit(0, 66), darts, CALL, 't20')).toMatchObject({ zone: 'wrong', points: 0 }); // its double
    expect(judgeHit(hit(1, 41), darts, CALL, 't20')).toMatchObject({ zone: 'wrong', points: 0 }); // the treble next door
    expect(judgeHit(hit(0, 66), darts, CALL, 'd20')).toMatchObject({ zone: 'called', zoneName: 'Double 20', points: 10 });
    expect(judgeHit(hit(0, 55), darts, CALL, 'd20')).toMatchObject({ zone: 'wrong', points: 0 });
    expect(judgeHit(hit(7, 66), darts, CALL, 'd15')).toMatchObject({ zone: 'called', zoneName: 'Double 15' });
    // A plain number still takes any part of its slice, its double and treble included.
    expect(judgeHit(hit(0, 66), darts, CALL, 'n20')).toMatchObject({ zone: 'called' });
  });

  it('calls numbers, doubles, trebles and the bull: 61 things in all', () => {
    const calls = callables(darts);
    expect(calls).toHaveLength(61);
    const kinds = (prefix) => calls.filter((call) => call.name.startsWith(prefix));
    expect(kinds('Number')).toHaveLength(20);
    expect(kinds('Double')).toHaveLength(20);
    expect(kinds('Treble')).toHaveLength(20);
    expect(calls.find((call) => call.id === 'bull')).toMatchObject({ name: 'Bull', weight: 2 });
    expect(new Set(calls.map((call) => call.id)).size).toBe(61);
  });

  it('calls a number or the bull twice as often as any one double or treble', () => {
    // A fixed, even spread of 4100 picks stands in for chance.
    const counts = { Number: 0, Double: 0, Treble: 0, Bull: 0 };
    const picks = 4100;
    for (let i = 0; i < picks; i++) counts[pickCall(darts, null, () => (i + 0.5) / picks).name.split(' ')[0]] += 1;
    // Weights: 20 numbers at 2, 20 doubles and 20 trebles at 1, the bull at 2: 82 in all.
    expect(counts).toEqual({ Number: 2000, Double: 1000, Treble: 1000, Bull: 100 });
  });

  it('never calls the same thing twice running, whatever its weight', () => {
    for (const fraction of [0, 0.3, 0.6, 0.999]) expect(pickCall(darts, 'n20', () => fraction).id).not.toBe('n20');
    expect(pickCall(darts, null, () => 0).id).toBe('n20');
    expect(pickCall(darts, null, () => 0.999999).id).toBe('bull');
  });
});

describe('the octagon', () => {
  const octagon = getTarget('octagon');
  it('scores 5, 3 and 1, each box wrapped by the next', () => {
    expect(zoneAt(octagon, 0, -28)).toMatchObject({ id: 'inner', points: 5 });
    expect(zoneAt(octagon, 37, -20)).toMatchObject({ id: 'middle', points: 3 });
    expect(zoneAt(octagon, 62, -20)).toMatchObject({ id: 'outer', points: 1 });
    expect(zoneAt(octagon, 0, 40)).toMatchObject({ id: 'middle' }); // below the inner box
    expect(zoneAt(octagon, 0, 80)).toMatchObject({ id: 'outer' }); // below the middle one
  });

  it('has its corners cut off', () => {
    expect(zoneId(octagon, 70, -95)).toBeNull();
    expect(zoneId(octagon, -70, 95)).toBeNull();
    expect(zoneId(octagon, 70, 0)).toBe('outer');
  });

  it('prints each box’s points on it, not a letter', () => {
    const svg = printableTargetSvg(octagon);
    for (const points of ['5', '3', '1']) expect(svg).toContain(`>${points}</text>`);
    for (const letter of ['A', 'C', 'D']) expect(svg).not.toContain(`>${letter}</text>`);
  });

  it('is still found under the name it had first, for anything saved then', () => {
    expect(getTarget('practical')).toBe(octagon);
  });
});

describe('the carnival', () => {
  const carnival = getTarget('carnival');
  const CALL = { id: 'call' };
  const hit = (x, y) => ({ x: x / carnival.unitMm, y: y / carnival.unitMm });

  it('scores the star 10, a bottle 8, a duck 6 and a can 4', () => {
    expect(zoneAt(carnival, 0, -22)).toMatchObject({ id: 'star', points: 10 });
    expect(zoneAt(carnival, -60, 5)).toMatchObject({ id: 'bottle', points: 8 });
    expect(zoneAt(carnival, 34, -28)).toMatchObject({ id: 'bottle' }); // a bottle's neck
    expect(zoneAt(carnival, -54, -67)).toMatchObject({ id: 'duck', points: 6 });
    expect(zoneAt(carnival, 64, -88)).toMatchObject({ id: 'duck' }); // the right duck's head
    expect(zoneAt(carnival, 0, 40)).toMatchObject({ id: 'can', points: 4 }); // the top of the stack
    expect(zoneAt(carnival, 58, 90)).toMatchObject({ id: 'can' }); // the can standing alone on the right
  });

  it('counts the shelves, the string and the gaps between things as misses', () => {
    expect(zoneId(carnival, 0, -45)).toBeNull(); // the star's string
    expect(zoneId(carnival, -47, 10)).toBeNull(); // between two bottles
    expect(zoneId(carnival, 40, 90)).toBeNull(); // between the stack and the right can
    expect(zoneId(carnival, 30, 50)).toBeNull(); // beside the stack, above its bottom row
    expect(zoneId(carnival, 0, 104)).toBeNull(); // under the bottom shelf
    expect(zoneId(carnival, 40, -22)).toBeNull(); // beside a bottle's neck
  });

  it('stands everything on a shelf, to within a millimetre', () => {
    const bottoms = { duck: -60, bottle: 18, can: 100 };
    for (const [id, shelf] of Object.entries(bottoms)) {
      const zone = carnival.zones.find((item) => item.id === id);
      expect(Math.abs(Math.max(...zone.shapes.map((shape) => shapeBounds(shape).y1)) - shelf), id).toBeLessThan(1);
    }
  });

  it('prints a number on every duck, bottle and can, and on the star', () => {
    const svg = printableTargetSvg(carnival);
    const count = (points) => svg.split(`>${points}</text>`).length - 1;
    expect([count(10), count(8), count(6), count(4)]).toEqual([1, 4, 3, 8]);
    for (const zone of carnival.zones) {
      for (const at of [zone.label, ...(zone.moreLabels ?? [])]) expect(zoneId(carnival, at.x, at.y), `${zone.id} label`).toBe(zone.id);
    }
  });

  it('can be played as Called shot: a duck, a bottle, the star or one of three cans', () => {
    expect(carnival.calls.map((call) => call.name)).toEqual([
      'Left duck', 'Middle duck', 'Right duck', 'Star', 'Far left bottle', 'Left bottle', 'Right bottle', 'Far right bottle', 'Top can', 'Left can', 'Right can',
    ]);
    expect(judgeHit(hit(-54, -67), carnival, CALL, 'duck-1')).toMatchObject({ zone: 'called', points: 10 });
    expect(judgeHit(hit(-54, -67), carnival, CALL, 'duck-2')).toMatchObject({ zone: 'wrong', points: 0 }); // the wrong duck
    expect(judgeHit(hit(0, 40), carnival, CALL, 'can-top')).toMatchObject({ zone: 'called', points: 10 });
    expect(judgeHit(hit(0, 90), carnival, CALL, 'can-top')).toMatchObject({ zone: 'wrong', points: 0 }); // a can under it
    expect(judgeHit(hit(58, 90), carnival, CALL, 'can-right')).toMatchObject({ zone: 'called', points: 10 });
    expect(judgeHit(hit(0, -22), carnival, CALL, 'star')).toMatchObject({ zone: 'called', points: 10 });
  });

  it('says what its hits were', () => {
    expect(gameRules(null, carnival)).toBe(carnival.rules);
    expect(describeJudged(judgeHit(hit(0, -22), carnival, null), null, carnival)).toBe('The star · 10 points');
  });
});
