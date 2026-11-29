import { curvePoints, smoothPoly, strokeLinePath } from './shapes.js';

// Targets scored by zones. Each is drawn on a tall sheet (the frame is
// 184 x 244 mm), which fills a Letter or A4 page better than the square
// ring target does.
//
// A zone is a named set of shapes with a number of points. Zones are listed
// front to back: a hit belongs to the first zone that contains it. Everything
// is in millimetres from the middle of the frame (see shapes.js).
//
// `role` says how a zone is drawn, on paper and on screen:
//   'top'    the best place to hit
//   'good'   the next best
//   'body'   the rest of the thing aimed at
//   'light', 'mid'  plain lighter and darker tones, for a board made of many pieces
//   'solid'  a figure drawn in one darker tone
//   'spot'   a small marked place to aim for, left white so a dot shows well on it
//   'avoid'  something that must not be hit (it takes points away)
// The role decides the fill and the outline pattern, and each zone carries its
// points as a printed number, so zones are not told apart by colour alone.
//
// Keep every shape at least 13 mm inside the frame's outer edge: the app
// recognises the frame by the white paper just inside its border.
//
// UNVERIFIED: these sheets have not been printed or tried with a camera. In
// particular, whether a laser dot shows up as well on the light grey fills as
// on white paper is not known.

const TALL_FRAME = { widthMm: 184, heightMm: 244, frameMm: 5, unitMm: 100 };

// --- Deer: a buck standing side-on, facing right ---

const DEER_BODY = smoothPoly([
  // nose, under the jaw, down the front of the neck to the chest
  [77, -43, 1], [72, -38], [62, -35], [53, -31], [47, -18], [43, -4], [40, 10], [36, 24],
  // near front leg
  [34, 36], [33, 62], [32, 87], [34, 95, 1], [25, 95, 1], [25, 87], [24, 62], [22, 40],
  // belly
  [8, 37], [-12, 38], [-30, 34],
  // near hind leg
  [-37, 41], [-39, 54], [-45, 65], [-44, 87], [-41, 95, 1], [-50, 95, 1], [-52, 87], [-55, 65], [-60, 47],
  // rump and back
  [-67, 26], [-69, 6], [-65, -9], [-52, -14], [-30, -13], [-8, -10], [10, -13],
  // back of the neck, the ear, the forehead and the top of the muzzle
  [24, -30], [33, -48], [37, -58], [38, -66], [34, -80, 1], [45, -68], [52, -63], [61, -58], [70, -51],
]);
// The two legs on the far side, a little behind the near ones.
const DEER_FAR_FRONT = smoothPoly([[19, 30, 1], [17, 60], [14, 86], [15, 95, 1], [7, 95, 1], [7, 86], [9, 60], [9, 30, 1]]);
const DEER_FAR_HIND = smoothPoly([[-22, 30, 1], [-26, 52], [-32, 64], [-31, 86], [-29, 95, 1], [-37, 95, 1], [-38, 86], [-40, 64], [-34, 48], [-34, 30, 1]]);

// The antlers: two curved beams with tines, each a line 3.2 mm thick. They are
// part of the deer for scoring (a hit on one counts like the rest of the body)
// and are drawn as dark lines over it.
const ANTLER_WIDTH = 3.2;
const DEER_ANTLERS = [
  curvePoints([50, -64], [46, -80], [54, -93], [70, -96]),
  [[49, -76], [42, -88]],
  [[54, -88], [52, -101]],
  [[62, -95], [64, -105]],
  curvePoints([56, -62], [56, -76], [64, -86], [76, -87]),
  [[59, -76], [57, -86]],
  [[67, -85], [69, -95]],
].map((points) => ({ type: 'stroke', points, width: ANTLER_WIDTH }));

const DEER = {
  ...TALL_FRAME,
  id: 'deer',
  name: 'Deer',
  kind: 'zones',
  blurb: 'A buck, side-on. The heart and lungs are what count most.',
  marks: [1, 1, 0, 0], // the two top corners
  maxPoints: 10,
  zones: [
    { id: 'heart', name: 'Heart', points: 10, role: 'top', shapes: [{ type: 'circle', cx: 22, cy: 19, r: 7 }], label: { x: 22, y: 19 } },
    { id: 'lungs', name: 'Lungs', points: 8, role: 'good', shapes: [{ type: 'ellipse', cx: 14, cy: 6, rx: 19, ry: 13 }], label: { x: 6, y: 2 } },
    { id: 'body', name: 'Elsewhere on the deer', points: 3, role: 'body', shapes: [DEER_BODY, DEER_FAR_FRONT, DEER_FAR_HIND, ...DEER_ANTLERS], label: { x: -36, y: 10 } },
  ],
  // The antlers again, as the dark lines they are drawn with (see ANTLER_WIDTH and zones.js).
  decor: DEER_ANTLERS.map(strokeLinePath),
  decorNote: 'The antlers count like the rest of the deer.',
};

// --- Rescue: a threat behind someone who must not be hit ---
//
// Two figures from the chest up. The friend stands in front, a little right of
// the middle. The threat is behind and to the left: the head shows beside the
// friend's, and one arm comes down from the shoulder to an elbow out at the
// left, then across the friend's chest to a blade at the neck. Below the elbow
// the threat's body shows as a narrow strip beside the friend.
// Four marked spots on the threat are the places to aim for.

const FRIEND_HEAD = { type: 'ellipse', cx: 20, cy: -58, rx: 19, ry: 23 };
const FRIEND_BODY = smoothPoly([
  [10, -42, 1], [8, -31], [-8, -26], [-22, -19], [-30, -3], [-32, 30], [-32, 105, 1],
  [72, 105, 1], [72, 30], [70, -3], [62, -19], [48, -26], [32, -31], [30, -42, 1],
]);
const THREAT_HEAD = { type: 'ellipse', cx: -10, cy: -76, rx: 18, ry: 21 };
// The body is slim and mostly hidden behind the friend; it shows down the left side, below the arm.
const THREAT_BODY = smoothPoly([
  [-22, -60, 1], [-27, -51], [-40, -47], [-56, -43], [-58, -30], [-54, -10], [-54, 20], [-56, 60], [-57, 105, 1],
  [10, 105, 1], [10, -50], [0, -57, 1],
]);
// One arm, in front of everything: down from the shoulder to an elbow that
// sticks out to the left, then across to a fist on the friend's upper chest.
// The forearm is about as long as the upper arm.
const THREAT_ARM = smoothPoly([
  // the shoulder and the outside of the upper arm, down to the elbow
  [-56, -43], [-66, -38], [-72, -24], [-76, -4], [-77, 14], [-72, 26], [-58, 30],
  // the underside of the forearm, out to the fist on the friend's upper chest
  [-36, 23], [-18, 14], [-6, 6], [3, 1], [8, -7], [5, -15], [-3, -17],
  // back along the top of the forearm to the inside of the elbow, and up the inside of the upper arm
  [-11, -10], [-32, 1], [-50, 8], [-54, -4], [-52, -20], [-48, -34],
]);
// The places to aim for on the threat: head, shoulder, elbow, hip.
const THREAT_SPOTS = [[-18, -78], [-60, -28], [-65, 14], [-44, 74]].map(([cx, cy]) => ({ type: 'circle', cx, cy, r: 7 }));

const RESCUE = {
  ...TALL_FRAME,
  id: 'rescue',
  name: 'Rescue',
  kind: 'zones',
  blurb: 'A threat holding someone you must not hit. Hitting the friend costs 10.',
  marks: [0, 0, 1, 1], // the two bottom corners
  maxPoints: 10,
  zones: [
    { id: 'spot', name: 'A marked spot on the threat', points: 10, role: 'spot', shapes: THREAT_SPOTS, label: { x: -18, y: -78 }, moreLabels: THREAT_SPOTS.slice(1).map((spot) => ({ x: spot.cx, y: spot.cy })) },
    { id: 'arm', name: 'Rest of the threat’s arm', points: 5, role: 'solid', shapes: [THREAT_ARM], label: { x: -22, y: 6 } },
    { id: 'friend', name: 'The friend', points: -10, role: 'avoid', shapes: [FRIEND_HEAD, FRIEND_BODY], label: { x: 20, y: 62 } },
    { id: 'head', name: 'Rest of the threat’s head', points: 8, role: 'solid', shapes: [THREAT_HEAD], label: { x: -2, y: -87 } },
    { id: 'threat', name: 'Rest of the threat’s body', points: 5, role: 'solid', shapes: [THREAT_BODY], label: { x: -44, y: 48 } },
  ],
  // What Called shot can call: the four marked spots.
  calls: ['Head', 'Shoulder', 'Elbow', 'Hip'].map((name, i) => ({ id: `spot-${i + 1}`, name, shape: THREAT_SPOTS[i] })),
  decor: [],
  // The blade: from the fist up to a point at the side of the friend's neck, with a straight back and a
  // curved edge. Drawn only: a hit on it scores as whatever is under it.
  decorFill: ['M-1.5 -16.5L14 -34.5Q12.5 -22 5.5 -13Z'],
};

// --- Five dots ---

const DOT_CENTRES = [[-45, -70], [45, -70], [0, 0], [-45, 70], [45, 70]];

const DOTS = {
  ...TALL_FRAME,
  id: 'dots',
  name: 'Five dots',
  kind: 'zones',
  blurb: 'Five small targets on one sheet. The middle of a dot scores most.',
  marks: [1, 0, 1, 0], // top-left and bottom-right
  maxPoints: 10,
  zones: [
    { id: 'centre', name: 'Middle of a dot', points: 10, role: 'top', shapes: DOT_CENTRES.map(([cx, cy]) => ({ type: 'circle', cx, cy, r: 9 })), label: { x: 0, y: 0 } },
    { id: 'dot', name: 'Rest of a dot', points: 6, role: 'body', shapes: DOT_CENTRES.map(([cx, cy]) => ({ type: 'circle', cx, cy, r: 22 })), label: { x: 0, y: 15.5 } },
  ],
  // What Called shot can call: each whole dot.
  calls: ['Top left', 'Top right', 'Middle', 'Bottom left', 'Bottom right'].map((name, i) => ({
    id: `dot-${i + 1}`,
    name,
    shape: { type: 'circle', cx: DOT_CENTRES[i][0], cy: DOT_CENTRES[i][1], r: 22 },
  })),
  decor: [],
};

// --- Silhouette: a figure from the hips up with scoring rings on the chest ---

const FIGURE_HALF = [
  [0, -98], [10, -96], [17, -86], [18, -74], [14, -62], [13, -56], [22, -50], [44, -46], [56, -38], [60, -22], [60, 20], [62, 60],
];
// The right side as drawn, the two bottom corners, then the left side mirrored and walked back up.
const FIGURE = smoothPoly([
  ...FIGURE_HALF,
  [64, 105, 1],
  [-64, 105, 1],
  ...FIGURE_HALF.slice(1)
    .reverse()
    .map(([x, y]) => [-x, y]),
]);
/** The middle of the rings, on the chest. */
const CHEST = { cx: 0, cy: 16 };
const oval = (rx, ry) => ({ type: 'ellipse', ...CHEST, rx, ry });
/** Where a ring's number is printed: above, below and either side of the middle, in the band it names. */
const ringLabels = (rx, ry) => [
  { x: 0, y: CHEST.cy - ry },
  { x: 0, y: CHEST.cy + ry },
  { x: -rx, y: CHEST.cy },
  { x: rx, y: CHEST.cy },
];

const SILHOUETTE = {
  ...TALL_FRAME,
  id: 'silhouette',
  name: 'Silhouette',
  kind: 'zones',
  blurb: 'A figure with scoring rings on the chest: 10 in the middle, 7 on the outer ring.',
  marks: [0, 1, 0, 1], // top-right and bottom-left
  maxPoints: 10,
  rules: 'The X and the ring round it score 10, then 9, 8 and 7 going out. Anywhere else on the figure scores 5. A miss scores 0.',
  zones: [
    { id: 'x', name: 'X', points: 10, role: 'spot', shapes: [oval(7, 9)], label: { x: 0, y: 16 }, labelText: 'X' },
    { id: 'ten', name: '10 ring', points: 10, role: 'mid', shapes: [oval(14, 18)] },
    { id: 'nine', name: '9 ring', points: 9, role: 'solid', shapes: [oval(26, 33)], label: ringLabels(20, 25.5)[0], moreLabels: ringLabels(20, 25.5).slice(1) },
    { id: 'eight', name: '8 ring', points: 8, role: 'solid', shapes: [oval(38, 48)], label: ringLabels(32, 40.5)[0], moreLabels: ringLabels(32, 40.5).slice(1) },
    { id: 'seven', name: '7 ring', points: 7, role: 'solid', shapes: [oval(50, 63)], label: ringLabels(44, 55.5)[0], moreLabels: ringLabels(44, 55.5).slice(1) },
    { id: 'figure', name: 'Rest of the figure', points: 5, role: 'solid', shapes: [FIGURE], label: { x: 0, y: -78 } },
  ],
  decor: [],
};

// --- Darts: a dartboard ---
//
// Scored as darts is: each of the twenty numbers scores itself, the outer ring
// doubles it and the inner ring trebles it, the bull is 50 and the ring round
// it 25. The board keeps the real order of the numbers. Its rings are drawn
// about twice as wide as on a real board for its size, which would leave them
// only 3 mm across: too fine for a dot of light.

const DART_NUMBERS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
const DART = { bull: 5, outerBull: 11, trebleIn: 38, trebleOut: 45, doubleIn: 63, doubleOut: 70 };
const slice = (i, r0, r1) => ({ type: 'sector', cx: 0, cy: 0, r0, r1, a0: i * 18 - 9, a1: i * 18 + 9 });

const DART_ZONES = [
  { id: 'bull', name: 'Bull', points: 50, role: 'top', shapes: [{ type: 'circle', cx: 0, cy: 0, r: DART.bull }] },
  { id: 'outer-bull', name: 'Outer bull', points: 25, role: 'mid', shapes: [{ type: 'circle', cx: 0, cy: 0, r: DART.outerBull }] },
  ...DART_NUMBERS.flatMap((n, i) => {
    // Neighbouring numbers alternate dark and light, and each ring piece is the other tone from its number.
    const dark = i % 2 === 0;
    return [
      { id: `t${n}`, name: `Treble ${n}`, points: n * 3, role: dark ? 'spot' : 'mid', shapes: [slice(i, DART.trebleIn, DART.trebleOut)] },
      { id: `d${n}`, name: `Double ${n}`, points: n * 2, role: dark ? 'spot' : 'mid', shapes: [slice(i, DART.doubleIn, DART.doubleOut)] },
      { id: `s${n}`, name: `Single ${n}`, points: n, role: dark ? 'solid' : 'light', shapes: [slice(i, DART.outerBull, DART.doubleOut)] },
    ];
  }),
];

const DARTS = {
  ...TALL_FRAME,
  id: 'darts',
  name: 'Darts',
  kind: 'zones',
  blurb: 'A dartboard, scored as darts is: doubles, trebles and the bull.',
  marks: [1, 0, 0, 1], // top-left and bottom-left
  maxPoints: 60,
  rules: 'Each number scores itself. The outer ring doubles it and the inner ring trebles it. The bull scores 50 and the ring round it 25. A miss scores 0.',
  // The scoring card says how the board works, not all 62 of its pieces.
  scoring: [
    { points: '50', name: 'Bull', role: 'top' },
    { points: '25', name: 'Ring round the bull' },
    { points: '×3', name: 'Inner ring: treble the number' },
    { points: '×2', name: 'Outer ring: double the number' },
    { points: '×1', name: 'The rest of a number’s slice' },
  ],
  zones: DART_ZONES,
  // The numbers, printed round the outside. They are not part of the board: a hit on one is a miss.
  texts: DART_NUMBERS.map((n, i) => ({ text: String(n), x: 76 * Math.sin((i * 18 * Math.PI) / 180), y: -76 * Math.cos((i * 18 * Math.PI) / 180) })),
  callsSummary: 'any number, 1 to 20, or the bull',
  // What Called shot can call: a number (any part of its slice) or the bull.
  calls: [
    ...DART_NUMBERS.map((n, i) => ({ id: `n${n}`, name: `Number ${n}`, shape: slice(i, DART.outerBull, DART.doubleOut) })),
    { id: 'bull', name: 'Bull', shape: { type: 'circle', cx: 0, cy: 0, r: DART.outerBull } },
  ],
  decor: [],
};

// --- Practical: an eight-sided target with A, C and D zones ---

/** A box with its four corners cut off, as [x, y] points. */
const cutBox = (halfWidth, top, bottom, cut) => ({
  type: 'poly',
  points: [
    [-halfWidth + cut, top], [halfWidth - cut, top], [halfWidth, top + cut], [halfWidth, bottom - cut],
    [halfWidth - cut, bottom], [-halfWidth + cut, bottom], [-halfWidth, bottom - cut], [-halfWidth, top + cut],
  ],
});

const PRACTICAL = {
  ...TALL_FRAME,
  id: 'practical',
  name: 'Practical',
  kind: 'zones',
  blurb: 'An eight-sided target with A, C and D zones: 5, 3 and 1.',
  marks: [0, 1, 1, 0], // top-right and bottom-right
  maxPoints: 5,
  rules: 'A 5, C 3, D 1. A miss scores 0.',
  zones: [
    { id: 'a', name: 'A', points: 5, role: 'spot', shapes: [cutBox(25, -72, 18, 12)], label: { x: 0, y: -28 }, labelText: 'A' },
    { id: 'c', name: 'C', points: 3, role: 'mid', shapes: [cutBox(50, -86, 56, 26)], label: { x: -37, y: -20 }, moreLabels: [{ x: 37, y: -20 }], labelText: 'C' },
    { id: 'd', name: 'D', points: 1, role: 'solid', shapes: [cutBox(75, -100, 100, 40)], label: { x: -62, y: -20 }, moreLabels: [{ x: 62, y: -20 }], labelText: 'D' },
  ],
  decor: [],
};

export const ZONE_TARGETS = { deer: DEER, rescue: RESCUE, dots: DOTS, silhouette: SILHOUETTE, darts: DARTS, practical: PRACTICAL };
