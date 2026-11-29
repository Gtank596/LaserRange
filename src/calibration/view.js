// The part of the picture a session analyses.
//
// With one sheet filling much of the picture, the whole picture is shrunk to
// the working size and analysed, as it always has been. With several sheets on
// the wall the phone stands further back and the chosen sheet is small in the
// picture; shrinking the whole picture would then leave too few pixels on it.
// So the session analyses only a "view": the part of the picture around the
// chosen sheet, at up to the same working size.
//
// A view is { x, y, w, h } in shares of the picture (0-1). The detector's
// limits are shares of the whole picture (see detection/params.js), so they
// are converted for the view: what counts as too big, or as movement, is the
// same amount of the real scene either way. Only the detail is finer.
//
// UNVERIFIED: a session through a view has only been run on the test pattern.
// The sessions run on the phone so far all had the sheet at 44% to 48% of the
// picture's width, which is above the line below, so they would still use the
// whole picture exactly as before.

/** The whole picture. */
export const WHOLE_VIEW = Object.freeze({ x: 0, y: 0, w: 1, h: 1 });

/** A sheet narrower than this share of the picture's width gets a view of its own. */
export const VIEW_BELOW_SHARE = 0.36;

/**
 * @param {{ x: number, y: number }[]} corners the sheet's corners, in shares of the picture
 * @param {{ belowShare?: number, margin?: number }} [options] margin: space kept around the sheet, as a share of its size
 * @returns {{ x: number, y: number, w: number, h: number }} WHOLE_VIEW itself when no closer view is needed
 */
export function chooseView(corners, { belowShare = VIEW_BELOW_SHARE, margin = 0.1 } = {}) {
  const xs = corners.map((p) => p.x);
  const ys = corners.map((p) => p.y);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  if (x1 - x0 >= belowShare) return WHOLE_VIEW;
  const left = Math.max(0, x0 - (x1 - x0) * margin);
  const right = Math.min(1, x1 + (x1 - x0) * margin);
  const top = Math.max(0, y0 - (y1 - y0) * margin);
  const bottom = Math.min(1, y1 + (y1 - y0) * margin);
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/** A point of the picture, as a point of the view. */
export function toView(view, p) {
  return { x: (p.x - view.x) / view.w, y: (p.y - view.y) / view.h };
}

/** A point of the view, as a point of the picture. */
export function fromView(view, p) {
  return { x: view.x + p.x * view.w, y: view.y + p.y * view.h };
}

/**
 * Detection settings for analysing a view: every limit that is a share of the
 * picture becomes the matching share of the view.
 * @param {typeof import('../detection/params.js').DEFAULT_DETECTION_PARAMS} params
 * @param {{ w: number, h: number }} view
 */
export function viewParams(params, view) {
  if (view.w === 1 && view.h === 1) return params;
  const area = view.w * view.h;
  const side = Math.sqrt(area);
  return {
    ...params,
    // Shares of the picture's area. Capped: no limit can pass the whole view.
    maxAreaFraction: Math.min(0.5, params.maxAreaFraction / area),
    maxCandidateFraction: Math.min(0.9, params.maxCandidateFraction / area),
    maxStrayFraction: Math.min(0.5, params.maxStrayFraction / area),
    // Shares of the picture's width or size.
    haloMin: Math.min(0.5, params.haloMin / view.w),
    mergeDistance: Math.min(0.7, params.mergeDistance / side),
  };
}
