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

// The five ovals, from the X outwards. Each is the whole oval: a zone further out shows only where the ones
// inside it do not cover it.
const OVALS = { x: oval(7, 9), ten: oval(14, 18), nine: oval(26, 33), eight: oval(38, 48), seven: oval(50, 63) };
/** A ring by itself: inside one oval and outside the next one in. */
const band = (outer, inner) => ({ type: 'band', outer, inner });
// The rings, for Ring hunt and Called shot. A ring is named by what it scores; the X, which scores 11, is
// ring 11. `at` is where its number goes on the ring picker.
const SILHOUETTE_RINGS = [
  { value: 11, zone: 'x', name: 'the X', short: 'X', shape: OVALS.x, at: { x: 0, y: CHEST.cy } },
  { value: 10, zone: 'ten', name: 'ring 10', short: '10', shape: band(OVALS.ten, OVALS.x), at: { x: 10.5, y: CHEST.cy } },
  { value: 9, zone: 'nine', name: 'ring 9', short: '9', shape: band(OVALS.nine, OVALS.ten), at: { x: 20, y: CHEST.cy } },
  { value: 8, zone: 'eight', name: 'ring 8', short: '8', shape: band(OVALS.eight, OVALS.nine), at: { x: 32, y: CHEST.cy } },
  { value: 7, zone: 'seven', name: 'ring 7', short: '7', shape: band(OVALS.seven, OVALS.eight), at: { x: 44, y: CHEST.cy } },
];

const SILHOUETTE = {
  ...TALL_FRAME,
  id: 'silhouette',
  name: 'Silhouette',
  kind: 'zones',
  blurb: 'A figure with scoring rings on the chest: 11 on the X in the middle, 7 on the outer ring.',
  marks: [0, 1, 0, 1], // top-right and bottom-left
  maxPoints: 11,
  rules: 'The X scores 11 and the ring round it 10, then 9, 8 and 7 going out. Anywhere else on the figure scores 5. A miss scores 0.',
  zones: [
    // The X is printed as an X, as on the targets this one is modelled on; it is worth one more than the 10 ring.
    { id: 'x', name: 'X', points: 11, role: 'spot', shapes: [OVALS.x], label: { x: 0, y: 16 }, labelText: 'X' },
    { id: 'ten', name: '10 ring', points: 10, role: 'mid', shapes: [OVALS.ten] },
    { id: 'nine', name: '9 ring', points: 9, role: 'solid', shapes: [OVALS.nine], label: ringLabels(20, 25.5)[0], moreLabels: ringLabels(20, 25.5).slice(1) },
    { id: 'eight', name: '8 ring', points: 8, role: 'solid', shapes: [OVALS.eight], label: ringLabels(32, 40.5)[0], moreLabels: ringLabels(32, 40.5).slice(1) },
    { id: 'seven', name: '7 ring', points: 7, role: 'solid', shapes: [OVALS.seven], label: ringLabels(44, 55.5)[0], moreLabels: ringLabels(44, 55.5).slice(1) },
    { id: 'figure', name: 'Rest of the figure', points: 5, role: 'solid', shapes: [FIGURE], label: { x: 0, y: -78 } },
  ],
  rings: SILHOUETTE_RINGS,
  callsSummary: 'the X, or ring 10, 9, 8 or 7',
  // What Called shot can call: the X, or one of the rings (the ring itself, not what is inside it).
  calls: SILHOUETTE_RINGS.map((ring) => ({ id: `ring-${ring.value}`, name: ring.value === 11 ? 'The X' : `Ring ${ring.value}`, shape: ring.shape })),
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
  // 301, the game of its own (see games/games.js).
  games: ['countdown'],
  callsSummary: 'a number, its double or its treble, or the bull',
  // What Called shot can call, as on a real board: a number (any part of its slice counts), its double
  // (only the outer ring), its treble (only the inner ring), or the bull (either part of it).
  // A double or a treble is a band 7 mm wide, far harder than a whole slice. So that a game is not mostly
  // those, a number or the bull is twice as likely to be called as any one double or treble: about half
  // the calls are numbers, a quarter doubles and a quarter trebles.
  calls: [
    ...DART_NUMBERS.map((n, i) => ({ id: `n${n}`, name: `Number ${n}`, weight: 2, shape: slice(i, DART.outerBull, DART.doubleOut) })),
    ...DART_NUMBERS.map((n, i) => ({ id: `d${n}`, name: `Double ${n}`, shape: slice(i, DART.doubleIn, DART.doubleOut) })),
    ...DART_NUMBERS.map((n, i) => ({ id: `t${n}`, name: `Treble ${n}`, shape: slice(i, DART.trebleIn, DART.trebleOut) })),
    { id: 'bull', name: 'Bull', weight: 2, shape: { type: 'circle', cx: 0, cy: 0, r: DART.outerBull } },
  ],
  decor: [],
};

// --- Octagon: three eight-sided boxes, one inside the next ---

/** A box with its four corners cut off, as [x, y] points. */
const cutBox = (halfWidth, top, bottom, cut) => ({
  type: 'poly',
  points: [
    [-halfWidth + cut, top], [halfWidth - cut, top], [halfWidth, top + cut], [halfWidth, bottom - cut],
    [halfWidth - cut, bottom], [-halfWidth + cut, bottom], [-halfWidth, bottom - cut], [-halfWidth, top + cut],
  ],
});

const OCTAGON = {
  ...TALL_FRAME,
  id: 'octagon',
  name: 'Octagon',
  kind: 'zones',
  blurb: 'Three eight-sided boxes, one inside the next: 5, 3 and 1.',
  marks: [0, 1, 1, 0], // top-right and bottom-right
  maxPoints: 5,
  rules: 'The inner box scores 5, the box round it 3 and the outer box 1. A miss scores 0.',
  zones: [
    { id: 'inner', name: 'Inner box', points: 5, role: 'spot', shapes: [cutBox(25, -72, 18, 12)], label: { x: 0, y: -28 } },
    { id: 'middle', name: 'Middle box', points: 3, role: 'mid', shapes: [cutBox(50, -86, 56, 26)], label: { x: -37, y: -20 }, moreLabels: [{ x: 37, y: -20 }] },
    { id: 'outer', name: 'Outer box', points: 1, role: 'solid', shapes: [cutBox(75, -100, 100, 40)], label: { x: -62, y: -20 }, moreLabels: [{ x: 62, y: -20 }] },
  ],
  decor: [],
};

// --- Carnival: a stall with three shelves of things to hit ---
//
// Ducks on the top shelf, bottles on the middle one with a star hanging
// between them, and cans on the bottom one: three stacked and one either side.
// Each kind of thing has its own score. The shelves and the star's string are
// drawn only: a hit on one is a miss.

const SHELVES = [-60, 18, 100];
const r1 = (value) => Math.round(value * 10) / 10;

/** A duck facing right, as points round its outline from the tip of the beak. Its feet are at 0, 0. */
const DUCK_OUTLINE = [
  [22, -22, 1], [16, -19], [13, -15], [15, -9], [13, -3], [7, 0], [-9, 0], [-16, -4], [-21, -15, 1],
  [-14, -12], [-5, -13], [2, -16], [3, -22], [5, -29], [11, -32], [17, -29], [18, -25],
];
const DUCK_SCALE = 1.1;
const DUCK_X = [-52, 0, 52];
const duckPoint = (cx, [x, y, sharp]) => [r1(cx + x * DUCK_SCALE), r1(SHELVES[0] + y * DUCK_SCALE), sharp];
const DUCKS = DUCK_X.map((cx) => smoothPoly(DUCK_OUTLINE.map((point) => duckPoint(cx, point))));

/** A bottle standing at 0, 0: 16 mm wide and 50 mm tall, with a neck 6 mm wide. */
const BOTTLE_OUTLINE = [
  [-8, 0, 1], [8, 0, 1], [8, -27], [7, -32], [4, -36], [3, -40], [3, -50, 1], [-3, -50, 1], [-3, -40], [-4, -36], [-7, -32], [-8, -27],
];
const BOTTLE_X = [-60, -34, 34, 60];
const BOTTLES = BOTTLE_X.map((cx) => smoothPoly(BOTTLE_OUTLINE.map(([x, y, sharp]) => [cx + x, SHELVES[1] + y, sharp])));

/** The star hangs from the top shelf, between the bottles. */
const STAR_AT = { x: 0, y: -22 };
const STAR = {
  type: 'poly',
  points: Array.from({ length: 10 }, (_, k) => {
    const r = k % 2 === 0 ? 15 : 7;
    const angle = ((k * 36 - 90) * Math.PI) / 180;
    return [r1(STAR_AT.x + r * Math.cos(angle)), r1(STAR_AT.y + r * Math.sin(angle))];
  }),
};

const CAN = { width: 22, height: 24 };
/** A can whose bottom middle is at x, standing `row` cans up from the bottom shelf. */
const can = (x, row = 0) => ({
  type: 'poly',
  points: [
    [x - CAN.width / 2, SHELVES[2] - (row + 1) * CAN.height], [x + CAN.width / 2, SHELVES[2] - (row + 1) * CAN.height],
    [x + CAN.width / 2, SHELVES[2] - row * CAN.height], [x - CAN.width / 2, SHELVES[2] - row * CAN.height],
  ],
});
// Three stacked in the middle (three, then two, then one), and one standing alone either side.
const STACK = [can(-22), can(0), can(22), can(-11, 1), can(11, 1), can(0, 2)];
const LEFT_CAN = can(-58);
const RIGHT_CAN = can(58);
const CANS = [...STACK, LEFT_CAN, RIGHT_CAN];
/** The middle of a shape made of points: where its number is printed. */
const middleOf = (shape) => {
  const xs = shape.points.map((point) => point[0]);
  const ys = shape.points.map((point) => point[1]);
  return { x: r1((Math.min(...xs) + Math.max(...xs)) / 2), y: r1((Math.min(...ys) + Math.max(...ys)) / 2) };
};
const CARNIVAL_POINTS = { star: 10, bottle: 8, duck: 6, can: 4 };
/** Everything on the stall, one at a time, for Clear the stall: each can be knocked down once. */
const stallThings = (zone, name, shapes) => shapes.map((shape, i) => ({ id: `${zone}-${i + 1}`, name, points: CARNIVAL_POINTS[zone], shape }));
const duckLabels = DUCK_X.map((cx) => ({ x: r1(cx - 2 * DUCK_SCALE), y: r1(SHELVES[0] - 6.5 * DUCK_SCALE) }));
const bottleLabels = BOTTLE_X.map((cx) => ({ x: cx, y: SHELVES[1] - 14 }));
const canLabels = CANS.map(middleOf);
/** A can's edges, and a rim near its top and its bottom. */
const canDetail = (shape) => {
  const [[x0, y0], , [x1, y1]] = shape.points;
  return `M${x0} ${y0}H${x1}V${y1}H${x0}ZM${x0} ${y0 + 3}H${x1}M${x0} ${y1 - 3}H${x1}`;
};
const dot = (x, y, r) => `M${r1(x - r)} ${r1(y)}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;

const CARNIVAL = {
  ...TALL_FRAME,
  id: 'carnival',
  name: 'Carnival',
  kind: 'zones',
  blurb: 'A carnival stall: ducks, bottles, cans and a star.',
  marks: [1, 1, 1, 1], // all four corners
  maxPoints: 10,
  rules: 'The star scores 10, a bottle 8, a duck 6 and a can 4. A miss scores 0.',
  zones: [
    { id: 'star', name: 'The star', points: CARNIVAL_POINTS.star, role: 'spot', shapes: [STAR], label: STAR_AT },
    { id: 'bottle', name: 'A bottle', points: CARNIVAL_POINTS.bottle, role: 'mid', shapes: BOTTLES, label: bottleLabels[0], moreLabels: bottleLabels.slice(1) },
    { id: 'duck', name: 'A duck', points: CARNIVAL_POINTS.duck, role: 'solid', shapes: DUCKS, label: duckLabels[0], moreLabels: duckLabels.slice(1) },
    { id: 'can', name: 'A can', points: CARNIVAL_POINTS.can, role: 'body', shapes: CANS, label: canLabels[0], moreLabels: canLabels.slice(1) },
  ],
  // Clear the stall, the game of its own (see games/games.js), and the sixteen things it is played with.
  games: ['clear'],
  things: [...stallThings('duck', 'Duck', DUCKS), ...stallThings('star', 'Star', [STAR]), ...stallThings('bottle', 'Bottle', BOTTLES), ...stallThings('can', 'Can', CANS)],
  callsSummary: 'a duck, a bottle, the star, or the top, left or right can',
  // What Called shot can call: each duck and bottle, the star, the can on top of the stack and the two standing alone.
  calls: [
    ...['Left duck', 'Middle duck', 'Right duck'].map((name, i) => ({ id: `duck-${i + 1}`, name, shape: DUCKS[i] })),
    { id: 'star', name: 'Star', shape: STAR },
    ...['Far left bottle', 'Left bottle', 'Right bottle', 'Far right bottle'].map((name, i) => ({ id: `bottle-${i + 1}`, name, shape: BOTTLES[i] })),
    { id: 'can-top', name: 'Top can', shape: STACK[5] },
    { id: 'can-left', name: 'Left can', shape: LEFT_CAN },
    { id: 'can-right', name: 'Right can', shape: RIGHT_CAN },
  ],
  // The shelves, and the string the star hangs from. Thin lines, drawn behind everything.
  lines: [...SHELVES.map((y) => `M-76 ${y + 0.6}H76`), `M0 ${SHELVES[0] + 0.6}V${STAR_AT.y - 15}`],
  // Each can's own edges and rims, so the stack reads as six cans.
  details: CANS.map(canDetail),
  decor: [],
  // The ducks' eyes.
  decorFill: DUCK_X.map((cx) => dot(cx + 12.5 * DUCK_SCALE, SHELVES[0] - 26 * DUCK_SCALE, 1.3)),
};

export const ZONE_TARGETS = { deer: DEER, rescue: RESCUE, dots: DOTS, silhouette: SILHOUETTE, darts: DARTS, octagon: OCTAGON, carnival: CARNIVAL };
