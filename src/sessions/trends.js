// The arithmetic of History's progress chart: how many sessions a chart needs
// and shows, a round top for its scale, and where each point goes. Which
// sessions are on a chart, and by what measure, is sessions/progress.js.

/** Only the most recent sessions are drawn, so the chart stays readable on a phone. */
export const TREND_LIMIT = 20;
/** A chart needs at least two sessions: one point is not a trend. */
export const MIN_TREND_POINTS = 2;

/**
 * @typedef {object} TrendPoint
 * @property {string} id         the session's id
 * @property {string} startedAt  ISO time
 * @property {number} value
 */

/**
 * A round number at or above `value` for the top of a chart: 1, 2 or 5 times
 * a power of ten.
 */
export function niceMax(value) {
  if (!(value > 0)) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const lead = value / power;
  return [1, 2, 5, 10].find((candidate) => lead <= candidate + 1e-9) * power;
}

/**
 * Where each point goes in a plot of the given size. The scale always starts
 * at zero. Points are spread evenly in session order, not by date, so a long
 * gap between sessions does not squash the rest.
 * @param {TrendPoint[]} points
 * @param {{ width: number, height: number, fixedMax?: number | null }} box the plot area
 */
export function layoutTrend(points, { width, height, fixedMax = null }) {
  const max = fixedMax ?? niceMax(Math.max(...points.map((p) => p.value)));
  const step = points.length > 1 ? width / (points.length - 1) : 0;
  return {
    max,
    step,
    points: points.map((p, i) => ({
      ...p,
      px: points.length > 1 ? i * step : width / 2,
      py: height - (Math.min(Math.max(p.value, 0), max) / max) * height,
    })),
  };
}
