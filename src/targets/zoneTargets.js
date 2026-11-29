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

export const ZONE_TARGETS = { deer: DEER, rescue: RESCUE, dots: DOTS };
