import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../simulation/sceneSynth.js';
import { convexHull, findTargetFrames, findTargetSquare, orderCorners, readCornerMarks } from './findSquare.js';
import { getTarget, identifyTarget, markOptions, pickSheet } from './targets.js';
import { applyHomography, computeHomography } from './homography.js';

const WIDTH = 480;
const HEIGHT = 640;
const UNIT = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

/**
 * Draws the printed sheet as a camera would see it, given where the square's
 * four corners fall in the picture (pixels: top-left, then clockwise).
 * style: 'border' (the real sheet), 'outline' (a hairline square, as on the
 * earlier sheet), 'solid' (a filled black square), 'none' (blank paper).
 */
function drawSheet({
  corners,
  style = 'border',
  background = 70,
  paper = 215,
  ink = 35,
  paperMargin = 12 / 180,
  noise = 0,
  light = () => 1,
  width = WIDTH,
  height = HEIGHT,
  // The sheet's frame in millimetres. Anything but the 180 mm square gets a grey shape in the middle, not rings.
  sheet = { w: 180, h: 180 },
  // Corner marks: 1 or 0 for top-left, top-right, bottom-right, bottom-left (8 mm squares inside the border).
  marks = [0, 0, 0, 0],
}) {
  const toUnit = computeHomography(corners, UNIT);
  const random = mulberry32(7);
  const f = 5 / 180;
  const fU = 5 / sheet.w;
  const fV = 5 / sheet.h;
  const tall = sheet.w !== sheet.h;
  const hair = 0.8 / 180;
  const shade = (x, y) => {
    const { x: u, y: v } = applyHomography(toUnit, x, y);
    if (u < -paperMargin || v < -paperMargin || u > 1 + paperMargin || v > 1 + paperMargin) return background;
    if (style === 'none') return paper;
    const inSquare = u >= 0 && v >= 0 && u <= 1 && v <= 1;
    const edge = Math.min(u, v, 1 - u, 1 - v); // distance in from the square's edge
    if (style === 'solid') return inSquare ? ink : paper;
    if (style === 'border' && inSquare) {
      const nearU = Math.min(u, 1 - u) * sheet.w; // mm in from the nearer upright side
      const nearV = Math.min(v, 1 - v) * sheet.h;
      const corner = v < 0.5 ? (u < 0.5 ? 0 : 1) : u < 0.5 ? 3 : 2;
      if (marks[corner] && nearU < 13 && nearV < 13) return ink;
    }
    if (style === 'border' && inSquare && !tall && edge < f) return ink;
    if (style === 'border' && inSquare && tall && (u < fU || 1 - u < fU || v < fV || 1 - v < fV)) return ink;
    // A light grey figure, as on the deer and rescue sheets.
    if (tall) return ((u - 0.5) / 0.3) ** 2 + ((v - 0.5) / 0.32) ** 2 < 1 ? 185 : paper;
    if (style === 'outline' && inSquare && edge < hair) return ink;
    // Ten thin rings, as printed.
    const r = Math.hypot(u - 0.5, v - 0.5);
    for (let k = 1; k <= 10; k++) if (Math.abs(r - (k * 8) / 180) < 0.2 / 180) return 80;
    return paper;
  };
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // Four samples per pixel, so edges blur the way a lens blurs them.
      const value = (shade(x + 0.25, y + 0.25) + shade(x + 0.75, y + 0.25) + shade(x + 0.25, y + 0.75) + shade(x + 0.75, y + 0.75)) / 4;
      const lit = value * light(x / width, y / height) + (random() - 0.5) * 2 * noise;
      const p = (y * width + x) * 4;
      rgba[p] = rgba[p + 1] = rgba[p + 2] = lit;
      rgba[p + 3] = 255;
    }
  }
  return rgba;
}

const squareOn = [
  { x: 120, y: 200 },
  { x: 360, y: 200 },
  { x: 360, y: 440 },
  { x: 120, y: 440 },
];
// Seen from the left and a little below, and tilted: no two sides parallel.
const angled = [
  { x: 138, y: 215 },
  { x: 352, y: 188 },
  { x: 371, y: 452 },
  { x: 121, y: 418 },
];

/** Largest distance, in pixels, between found corners and true ones. */
function worstError(result, truth, width = WIDTH, height = HEIGHT) {
  return Math.max(...result.corners.map((corner, i) => Math.hypot(corner.x * width - truth[i].x, corner.y * height - truth[i].y)));
}

describe('findTargetSquare', () => {
  it('finds the border seen square-on, to within a pixel', () => {
    const result = findTargetSquare(drawSheet({ corners: squareOn }), WIDTH, HEIGHT);
    expect(result.found).toBe(true);
    expect(worstError(result, squareOn)).toBeLessThan(1);
  });

  it('finds it seen at an angle, corners in the app’s order', () => {
    const result = findTargetSquare(drawSheet({ corners: angled }), WIDTH, HEIGHT);
    expect(result.found).toBe(true);
    expect(worstError(result, angled)).toBeLessThan(1.5);
  });

  it('copes with camera noise', () => {
    const result = findTargetSquare(drawSheet({ corners: angled, noise: 8 }), WIDTH, HEIGHT);
    expect(result.found).toBe(true);
    expect(worstError(result, angled)).toBeLessThan(1.5);
  });

  it('copes with light falling off across the room', () => {
    const light = (x, y) => 0.55 + 0.5 * x + 0.1 * y;
    const result = findTargetSquare(drawSheet({ corners: angled, light }), WIDTH, HEIGHT);
    expect(result.found).toBe(true);
    expect(worstError(result, angled)).toBeLessThan(1.5);
  });

  it('finds it on a wall nearly as light as the paper', () => {
    const result = findTargetSquare(drawSheet({ corners: angled, background: 200 }), WIDTH, HEIGHT);
    expect(result.found).toBe(true);
    expect(worstError(result, angled)).toBeLessThan(1.5);
  });

  it('finds it on a very dark wall, and is not fooled by the paper’s own edge', () => {
    const result = findTargetSquare(drawSheet({ corners: angled, background: 15 }), WIDTH, HEIGHT);
    expect(result.found).toBe(true);
    expect(worstError(result, angled)).toBeLessThan(1.5);
  });

  it('finds a dim, low-contrast print', () => {
    const result = findTargetSquare(drawSheet({ corners: angled, paper: 120, ink: 55, background: 40, noise: 4 }), WIDTH, HEIGHT);
    expect(result.found).toBe(true);
    expect(worstError(result, angled)).toBeLessThan(1.5);
  });

  it('finds a square that is small in the picture', () => {
    const small = [
      { x: 200, y: 280 },
      { x: 272, y: 276 },
      { x: 276, y: 350 },
      { x: 198, y: 352 },
    ];
    const result = findTargetSquare(drawSheet({ corners: small }), WIDTH, HEIGHT);
    expect(result.found).toBe(true);
    expect(worstError(result, small)).toBeLessThan(1.5);
  });

  it('keeps top-left first when the sheet is turned', () => {
    // The sheet rotated about 20 degrees clockwise.
    const turned = [
      { x: 168, y: 190 },
      { x: 372, y: 264 },
      { x: 298, y: 468 },
      { x: 94, y: 394 },
    ];
    const result = findTargetSquare(drawSheet({ corners: turned }), WIDTH, HEIGHT);
    expect(result.found).toBe(true);
    expect(worstError(result, turned)).toBeLessThan(1.5);
  });

  it('reports how big the square is in the picture', () => {
    const result = findTargetSquare(drawSheet({ corners: squareOn }), WIDTH, HEIGHT);
    expect(result.sidePx).toBeGreaterThan(238);
    expect(result.sidePx).toBeLessThan(242);
  });

  describe('things that are not the printed border', () => {
    it('finds nothing on a blank wall', () => {
      const rgba = new Uint8ClampedArray(WIDTH * HEIGHT * 4).fill(128);
      expect(findTargetSquare(rgba, WIDTH, HEIGHT).found).toBe(false);
    });

    it('does not take a blank sheet of paper for the target', () => {
      expect(findTargetSquare(drawSheet({ corners: angled, style: 'none' }), WIDTH, HEIGHT).found).toBe(false);
      expect(findTargetSquare(drawSheet({ corners: angled, style: 'none', background: 15 }), WIDTH, HEIGHT).found).toBe(false);
    });

    it('does not take a solid black square for the target', () => {
      expect(findTargetSquare(drawSheet({ corners: angled, style: 'solid' }), WIDTH, HEIGHT).found).toBe(false);
    });

    it('does not accept the earlier sheet, which had only a hairline square', () => {
      expect(findTargetSquare(drawSheet({ corners: angled, style: 'outline' }), WIDTH, HEIGHT).found).toBe(false);
    });

    it('does not guess when part of the border is out of the picture', () => {
      const cut = squareOn.map((p) => ({ x: p.x + 150, y: p.y }));
      expect(findTargetSquare(drawSheet({ corners: cut }), WIDTH, HEIGHT).found).toBe(false);
    });

    it('does not guess when something covers one side of the border', () => {
      const rgba = drawSheet({ corners: squareOn });
      // A light strip (a hand, a piece of tape) across the whole left side.
      for (let y = 180; y < 460; y++) {
        for (let x = 105; x < 135; x++) {
          const p = (y * WIDTH + x) * 4;
          rgba[p] = rgba[p + 1] = rgba[p + 2] = 190;
        }
      }
      expect(findTargetSquare(rgba, WIDTH, HEIGHT).found).toBe(false);
    });
  });
});

describe('orderCorners', () => {
  it('starts top-left and goes clockwise as seen in the picture', () => {
    const shuffled = [squareOn[2], squareOn[0], squareOn[3], squareOn[1]];
    expect(orderCorners(shuffled)).toEqual(squareOn);
  });
});

describe('convexHull', () => {
  it('drops points inside the shape and on its edges', () => {
    const hull = convexHull([
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 4, y: 4 },
      { x: 0, y: 4 },
      { x: 2, y: 2 },
      { x: 2, y: 0 },
    ]);
    expect(hull).toHaveLength(4);
  });
});

describe('a tall frame (the deer, rescue and dots sheets)', () => {
  const TALL = { w: 184, h: 244 };
  const tallOptions = { frameShare: 5 / 184, frameShareTall: 5 / 244, aspect: 244 / 184 };
  const squareOptions = { frameShare: 5 / 180, aspect: 1 };
  const tallOn = [
    { x: 130, y: 174 },
    { x: 350, y: 174 },
    { x: 350, y: 466 },
    { x: 130, y: 466 },
  ];
  // Seen from one side and tilted a little.
  const tallAngled = [
    { x: 142, y: 186 },
    { x: 348, y: 170 },
    { x: 361, y: 470 },
    { x: 128, y: 452 },
  ];

  it('is found, with its grey figure inside, square-on and at an angle', () => {
    for (const corners of [tallOn, tallAngled]) {
      const result = findTargetSquare(drawSheet({ corners, sheet: TALL }), WIDTH, HEIGHT, tallOptions);
      expect(result.found).toBe(true);
      expect(worstError(result, corners)).toBeLessThan(1.5);
    }
  });

  it('is turned down, and said to be another shape, when the square target was chosen', () => {
    const result = findTargetSquare(drawSheet({ corners: tallOn, sheet: TALL }), WIDTH, HEIGHT, squareOptions);
    expect(result).toEqual({ found: false, reason: 'shape' });
  });

  it('turns down the square sheet when a tall target was chosen', () => {
    const result = findTargetSquare(drawSheet({ corners: squareOn }), WIDTH, HEIGHT, tallOptions);
    expect(result).toEqual({ found: false, reason: 'shape' });
  });

  it('still finds the square sheet when told it is square, straight on and at an angle', () => {
    for (const corners of [squareOn, angled]) {
      expect(findTargetSquare(drawSheet({ corners }), WIDTH, HEIGHT, squareOptions).found).toBe(true);
    }
  });
});

describe('several sheets on one wall', () => {
  const TALL = { w: 184, h: 244 };
  const BACKGROUND = 70;
  // Two tall sheets side by side and a square one below, in a 480 x 640 picture.
  const left = [
    { x: 40, y: 60 },
    { x: 220, y: 60 },
    { x: 220, y: 299 },
    { x: 40, y: 299 },
  ];
  const right = [
    { x: 262, y: 66 },
    { x: 440, y: 58 },
    { x: 446, y: 300 },
    { x: 258, y: 292 },
  ];
  const below = [
    { x: 150, y: 380 },
    { x: 330, y: 380 },
    { x: 330, y: 560 },
    { x: 150, y: 560 },
  ];
  /** Several drawn sheets in one picture: each pixel is whichever sheet covers it. */
  const wall = (...pictures) => {
    const out = new Uint8ClampedArray(pictures[0]);
    for (const picture of pictures.slice(1)) {
      for (let i = 0; i < out.length; i += 4) {
        if (picture[i] !== BACKGROUND) out[i] = out[i + 1] = out[i + 2] = picture[i];
      }
    }
    return out;
  };
  const deer = getTarget('deer');
  const rescue = getTarget('rescue');
  const picture = wall(
    drawSheet({ corners: left, sheet: TALL, marks: deer.marks }),
    drawSheet({ corners: right, sheet: TALL, marks: rescue.marks }),
    drawSheet({ corners: below }),
  );
  const read = () =>
    findTargetFrames(picture, WIDTH, HEIGHT).frames.map((frame) => ({
      ...frame,
      marks: readCornerMarks(picture, WIDTH, HEIGHT, frame.corners, markOptions(frame.aspect > 1.15 ? deer : getTarget('lr-10'))),
    }));
  const nearestTo = (sheets, corners) => sheets.reduce((best, sheet) => (worstError(sheet, corners) < worstError(best, corners) ? sheet : best));

  it('finds every frame, biggest first', () => {
    const { frames, reason } = findTargetFrames(picture, WIDTH, HEIGHT);
    expect(reason).toBeNull();
    expect(frames).toHaveLength(3);
    expect(frames[0].area).toBeGreaterThanOrEqual(frames[1].area);
    for (const corners of [left, right, below]) expect(worstError(nearestTo(frames, corners), corners)).toBeLessThan(1.5);
  });

  it('reads the corner marks of each sheet, on a sheet seen at an angle too', () => {
    const sheets = read();
    expect(nearestTo(sheets, left).marks).toEqual(deer.marks);
    expect(nearestTo(sheets, right).marks).toEqual(rescue.marks);
    expect(nearestTo(sheets, below).marks).toEqual([0, 0, 0, 0]);
  });

  it('picks the sheet of the target chosen, whichever it is', () => {
    const sheets = read();
    expect(worstError(pickSheet(sheets, 'deer').sheet, left)).toBeLessThan(1.5);
    expect(worstError(pickSheet(sheets, 'rescue').sheet, right)).toBeLessThan(1.5);
    expect(worstError(pickSheet(sheets, 'lr-10').sheet, below)).toBeLessThan(1.5);
    expect(pickSheet(sheets, 'deer').by).toBe('marks');
    expect(pickSheet(sheets, 'lr-10').by).toBe('shape');
  });

  it('says so when the chosen sheet is not on the wall, and names the ones that are', () => {
    const pick = pickSheet(read(), 'dots');
    expect(pick.sheet).toBeNull();
    expect(pick.reason).toBe('absent');
    expect([...pick.seen].sort()).toEqual(['deer', 'lr-10', 'rescue']);
  });

  it('still finds the biggest frame when asked for just one', () => {
    expect(findTargetSquare(picture, WIDTH, HEIGHT).found).toBe(true);
  });

  it('finds and reads a sheet marked in all four corners (the carnival)', () => {
    const carnival = getTarget('carnival');
    const marked = wall(drawSheet({ corners: left, sheet: TALL, marks: carnival.marks }), drawSheet({ corners: right, sheet: TALL, marks: deer.marks }));
    const { frames } = findTargetFrames(marked, WIDTH, HEIGHT);
    expect(frames).toHaveLength(2);
    const sheets = frames.map((frame) => ({ ...frame, marks: readCornerMarks(marked, WIDTH, HEIGHT, frame.corners, markOptions(carnival)) }));
    expect(worstError(nearestTo(sheets, left), left)).toBeLessThan(1.5);
    expect(nearestTo(sheets, left).marks).toEqual([1, 1, 1, 1]);
    expect(worstError(pickSheet(sheets, 'carnival').sheet, left)).toBeLessThan(1.5);
    expect(worstError(pickSheet(sheets, 'deer').sheet, right)).toBeLessThan(1.5);
  });
});

describe('sheets without marks', () => {
  const sheet = (aspect, marks, area = 0.1) => ({ aspect, marks, area });
  const TALL = 244 / 184;

  it('trusts the choice for one unmarked tall sheet (one printed before marks existed)', () => {
    expect(identifyTarget(TALL, [0, 0, 0, 0], 'deer')).toEqual({ id: 'deer', by: 'chosen' });
    expect(pickSheet([sheet(TALL, [0, 0, 0, 0]), sheet(1, [0, 0, 0, 0])], 'deer')).toMatchObject({ by: 'chosen' });
  });

  it('prefers a marked sheet over an unmarked one', () => {
    const marked = sheet(TALL, [1, 1, 0, 0], 0.05);
    const unmarked = sheet(TALL, [0, 0, 0, 0], 0.2);
    expect(pickSheet([unmarked, marked], 'deer')).toEqual({ sheet: marked, by: 'marks' });
  });

  it('cannot choose between two unmarked tall sheets, and says so', () => {
    expect(pickSheet([sheet(TALL, [0, 0, 0, 0]), sheet(TALL, [0, 0, 0, 0])], 'deer')).toMatchObject({ sheet: null, reason: 'unmarked' });
  });

  it('does not take an unmarked tall sheet for the ring target, or a pattern no sheet has for any', () => {
    expect(identifyTarget(TALL, [0, 0, 0, 0], 'lr-10')).toEqual({ id: null });
    expect(identifyTarget(TALL, [1, 0, 0, 0], 'lr-10')).toEqual({ id: null }); // one corner misread
    expect(identifyTarget(TALL, [1, 1, 1, 0], 'lr-10')).toEqual({ id: null }); // one corner of the carnival misread
    expect(identifyTarget(TALL, null, 'lr-10')).toEqual({ id: null }); // marks could not be read
    expect(identifyTarget(1.03, null, 'deer')).toEqual({ id: 'lr-10', by: 'shape' }); // the only square sheet
  });
});
