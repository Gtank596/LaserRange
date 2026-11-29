import { smoothPoly } from './shapes.js';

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

const DEER = {
  ...TALL_FRAME,
  id: 'deer',
  name: 'Deer',
  kind: 'zones',
  blurb: 'A buck, side-on. The heart and lungs are what count.',
  maxPoints: 10,
  zones: [
    { id: 'heart', name: 'Heart', points: 10, role: 'top', shapes: [{ type: 'circle', cx: 22, cy: 19, r: 7 }], label: { x: 22, y: 19 } },
    { id: 'lungs', name: 'Lungs', points: 8, role: 'good', shapes: [{ type: 'ellipse', cx: 14, cy: 6, rx: 19, ry: 13 }], label: { x: 6, y: 2 } },
    { id: 'body', name: 'Elsewhere on the deer', points: 3, role: 'body', shapes: [DEER_BODY, DEER_FAR_FRONT, DEER_FAR_HIND], label: { x: -36, y: 10 } },
  ],
  // Drawn but not scored: a hit on an antler is a miss.
  decor: [
    'M50 -64C46 -80 54 -93 70 -96',
    'M49 -76L42 -88',
    'M54 -88L52 -101',
    'M62 -95L64 -105',
    'M56 -62C56 -76 64 -86 76 -87',
    'M59 -76L57 -86',
    'M67 -85L69 -95',
  ],
  decorNote: 'The antlers do not count.',
};

// --- Rescue: a threat behind someone who must not be hit ---

const FRIEND_HEAD = { type: 'circle', cx: 18, cy: -52, r: 24 };
const FRIEND_TORSO = smoothPoly([[-30, 105, 1], [-30, 2], [-24, -16], [-4, -26], [18, -28], [40, -26], [60, -16], [66, 2], [66, 105, 1]]);
const THREAT_HEAD = { type: 'circle', cx: -36, cy: -70, r: 23 };
const THREAT_TORSO = smoothPoly([[-76, 105, 1], [-76, -16], [-70, -34], [-52, -44], [-36, -46], [-18, -44], [-2, -36], [4, -20], [4, 105, 1]]);
// The threat's arm, reaching across in front.
const THREAT_ARM = smoothPoly([[-76, -18], [-58, -26], [-50, -4], [-46, 6], [14, 6], [22, 14], [16, 26], [-52, 28], [-70, 22], [-76, 4]]);

const RESCUE = {
  ...TALL_FRAME,
  id: 'rescue',
  name: 'Rescue',
  kind: 'zones',
  blurb: 'A threat behind someone you must not hit. Hitting the friend costs 10.',
  maxPoints: 10,
  zones: [
    { id: 'arm', name: 'Threat’s arm', points: 5, role: 'good', shapes: [THREAT_ARM], label: { x: -20, y: 17 } },
    { id: 'friend', name: 'The friend', points: -10, role: 'avoid', shapes: [FRIEND_HEAD, FRIEND_TORSO], label: { x: 20, y: 62 } },
    { id: 'head', name: 'Threat’s head', points: 10, role: 'top', shapes: [THREAT_HEAD], label: { x: -36, y: -70 } },
    { id: 'threat', name: 'Threat’s body', points: 5, role: 'body', shapes: [THREAT_TORSO], label: { x: -54, y: 66 } },
  ],
  decor: [],
};

// --- Five dots ---

const DOT_CENTRES = [[-45, -70], [45, -70], [0, 0], [-45, 70], [45, 70]];

const DOTS = {
  ...TALL_FRAME,
  id: 'dots',
  name: 'Five dots',
  kind: 'zones',
  blurb: 'Five small targets on one sheet. The middle of a dot scores most.',
  maxPoints: 10,
  zones: [
    { id: 'centre', name: 'Middle of a dot', points: 10, role: 'top', shapes: DOT_CENTRES.map(([cx, cy]) => ({ type: 'circle', cx, cy, r: 9 })), label: { x: 0, y: 0 } },
    { id: 'dot', name: 'Rest of a dot', points: 6, role: 'body', shapes: DOT_CENTRES.map(([cx, cy]) => ({ type: 'circle', cx, cy, r: 22 })), label: { x: 0, y: 15.5 } },
  ],
  decor: [],
};

export const ZONE_TARGETS = { deer: DEER, rescue: RESCUE, dots: DOTS };
