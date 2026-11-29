// A synthetic video source: a canvas drawn every animation frame and exposed as
// a MediaStream. It exercises the same frame loop, telemetry and detection as
// the camera without needing a camera, permission, or HTTPS.
//
// It is a software test pattern only. A display-rate canvas says nothing about
// how a real camera sensor captures a short laser flash.

import { getTarget, MARK_MM, TARGETS } from '../calibration/targets.js';
import { drawZoneArt } from '../targets/zones.js';

/**
 * @param {object} [options]
 * @param {number} [options.width]
 * @param {number} [options.height]
 * @param {number} [options.fps]            capture rate requested from the canvas
 * @param {number} [options.flashEveryMs]   time between flashes
 * @param {number} [options.flashMs]        how long each flash stays lit; always drawn for at least one frame
 * @param {number} [options.flashIntensity] 0-1 opacity of the red dot
 * @param {number} [options.dotSize]        dot radius as a share of the shorter side
 * @param {string} [options.targetId]       which printed target to draw (the ring target if not given)
 * @param {boolean} [options.wall]          draw every target side by side, as several sheets on one wall. Flashes
 *                                          land on the one given by targetId, and every fourth on another sheet
 * @param {(flash: { index: number, t: number, x: number, y: number }) => void} [options.onFlash]
 *   called when a flash is first drawn; t is on the performance clock, x/y are 0-1 across the frame
 * @returns {{ stream: MediaStream, corners: { x: number, y: number }[], stats: () => object, stop: () => void }}
 */
export function createSyntheticSource({
  width = 640,
  height = 480,
  fps = 30,
  flashEveryMs = 1000,
  flashMs = 50,
  flashIntensity = 1,
  dotSize = 0.015,
  targetId,
  wall = false,
  onFlash,
} = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  let started = null;
  let raf = 0;
  let frame = 0;
  let lastCycle = 0; // no flash during the first interval, so consumers can settle
  let flash = null;

  // The drawn "paper" follows the real printed target's proportions, so
  // finding the frame and scoring can be tried on it: the frame's longer side
  // takes 90% of the picture's shorter side.
  const target = getTarget(targetId);
  // Every sheet drawn: just the one, or all of them in a row with gaps between.
  const GAP_MM = 20;
  // On the wall: the chosen sheet and up to three others, in the targets' own order.
  const all = Object.values(TARGETS);
  const others3 = all.filter((item) => item.id !== target.id).slice(0, 3);
  const drawn = wall ? all.filter((item) => item.id === target.id || others3.includes(item)) : [target];
  const rowMm = drawn.reduce((sum, item) => sum + item.widthMm, 0) + GAP_MM * (drawn.length + 1);
  const scale = wall
    ? Math.min((width * 0.98) / rowMm, (height * 0.9) / Math.max(...drawn.map((item) => item.heightMm)))
    : (Math.min(width, height) * 0.9) / Math.max(target.widthMm, target.heightMm); // pixels per millimetre
  let leftMm = -rowMm / 2 + GAP_MM;
  const sheets = drawn.map((item) => {
    const sheet = { target: item, cx: wall ? width / 2 + (leftMm + item.widthMm / 2) * scale : width / 2, cy: height / 2 };
    leftMm += item.widthMm + GAP_MM;
    return sheet;
  });
  const own = sheets.find((sheet) => sheet.target.id === target.id);
  const others = sheets.filter((sheet) => sheet !== own);
  const cx = own.cx;
  const cy = own.cy;
  const halfW = (target.widthMm * scale) / 2;
  const halfH = (target.heightMm * scale) / 2;
  const radius = (target.outerRingRadiusMm ?? 0) * scale; // outer ring, on the ring target
  const border = target.frameMm * scale; // the black border's thickness
  const paperMargin = 6 * scale; // paper showing around the frame
  const dotRadius = Math.max(2, Math.min(width, height) * dotSize);
  const corners = [
    { x: (cx - halfW) / width, y: (cy - halfH) / height },
    { x: (cx + halfW) / width, y: (cy - halfH) / height },
    { x: (cx + halfW) / width, y: (cy + halfH) / height },
    { x: (cx - halfW) / width, y: (cy + halfH) / height },
  ];

  /** One printed sheet: paper, the frame's border, its corner marks and its picture. */
  const drawSheet = (sheet) => {
    const item = sheet.target;
    const hw = (item.widthMm * scale) / 2;
    const hh = (item.heightMm * scale) / 2;
    ctx.fillStyle = '#d9dfe3'; // "paper"
    ctx.fillRect(sheet.cx - hw - paperMargin, sheet.cy - hh - paperMargin, (hw + paperMargin) * 2, (hh + paperMargin) * 2);
    // The printed frame's black border: its outer edge is the frame.
    ctx.strokeStyle = '#161c21';
    ctx.lineWidth = border;
    ctx.strokeRect(sheet.cx - hw + border / 2, sheet.cy - hh + border / 2, hw * 2 - border, hh * 2 - border);
    // The corner marks that say which sheet this is.
    ctx.fillStyle = '#161c21';
    const mark = MARK_MM * scale;
    [
      [sheet.cx - hw + border, sheet.cy - hh + border],
      [sheet.cx + hw - border - mark, sheet.cy - hh + border],
      [sheet.cx + hw - border - mark, sheet.cy + hh - border - mark],
      [sheet.cx - hw + border, sheet.cy + hh - border - mark],
    ].forEach(([x, y], i) => {
      if (item.marks[i]) ctx.fillRect(x, y, mark, mark);
    });
    if (item.kind === 'zones') {
      drawZoneArt(ctx, item, (xMm, yMm) => [sheet.cx + xMm * scale, sheet.cy + yMm * scale], scale);
    } else {
      ctx.strokeStyle = '#3a4650';
      const outer = item.outerRingRadiusMm * scale;
      for (let i = 1; i <= item.ringCount; i++) {
        ctx.lineWidth = i % 2 === 0 ? 2 : 1;
        ctx.beginPath();
        ctx.arc(sheet.cx, sheet.cy, (outer * i) / item.ringCount, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  };

  const draw = (now) => {
    if (started === null) started = now;
    const t = now - started;
    frame += 1;

    ctx.fillStyle = '#26323c';
    ctx.fillRect(0, 0, width, height);

    for (const sheet of sheets) drawSheet(sheet);

    // A sweeping bar so that every frame differs from the previous one.
    ctx.fillStyle = '#63d4af';
    ctx.fillRect(((t / 4) % (width + 40)) - 40, height - 10, 40, 6);

    // Start a new flash on the first frame of each interval. Starting it here,
    // rather than testing the clock, guarantees every flash is drawn at least once.
    const cycle = Math.floor(t / flashEveryMs);
    if (cycle > lastCycle) {
      lastCycle = cycle;
      if (others.length && cycle % 4 === 3) {
        // On a wall of sheets, every fourth flash lands on another sheet. A session must ignore it.
        const other = others[Math.floor(cycle / 4) % others.length];
        flash = { startedAt: t, px: other.cx + 10 * scale, py: other.cy - 12 * scale, elsewhere: true };
      } else if (target.kind === 'zones') {
        // Spread over the middle of the sheet, the same places every run.
        flash = {
          startedAt: t,
          px: cx + (((cycle * 0.618) % 1) - 0.5) * halfW * 1.5,
          py: cy + (((cycle * 0.377) % 1) - 0.5) * halfH * 1.5,
        };
      } else {
        const angle = cycle * 2.4;
        const dist = radius * (0.15 + 0.6 * ((cycle * 0.37) % 1));
        flash = { startedAt: t, px: cx + Math.cos(angle) * dist, py: cy + Math.sin(angle) * dist };
      }
      const unit = target.unitMm * scale;
      onFlash?.({
        index: cycle,
        t: now,
        x: flash.px / width,
        y: flash.py / height,
        // The same position in target coordinates (see calibration/targets.js).
        targetX: (flash.px - cx) / unit,
        targetY: (flash.py - cy) / unit,
      });
    }
    if (flash && t - flash.startedAt < Math.max(flashMs, 0.001)) {
      ctx.globalAlpha = flashIntensity;
      ctx.fillStyle = '#ff2a1a';
      ctx.beginPath();
      ctx.arc(flash.px, flash.py, dotRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else {
      flash = null;
    }

    ctx.fillStyle = '#f5f8fa';
    ctx.font = '16px monospace';
    ctx.fillText(`SYNTHETIC TEST PATTERN  frame ${frame}`, 12, 24);

    raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);

  const stream = canvas.captureStream(fps);
  return {
    stream,
    /** Where the drawn square's corners are (0-1 of the frame): top-left, then clockwise. */
    corners,
    /** How fast the pattern is really being drawn (the screen's refresh rate, unless throttled). */
    stats() {
      const elapsedMs = started === null ? 0 : performance.now() - started;
      return { framesDrawn: frame, drawnFps: elapsedMs > 0 ? (frame * 1000) / elapsedMs : null };
    },
    stop() {
      cancelAnimationFrame(raf);
      stream.getTracks().forEach((track) => track.stop());
    },
  };
}
