import { describeProgress } from '../sessions/progress.js';
import { layoutTrend, TREND_LIMIT } from '../sessions/trends.js';
import { formatWhen } from './sessionView.js';

// History's progress chart: one measure of one game, a value per session,
// oldest on the left. The scale starts at zero. The words above the plot say
// the best and the latest, and pointing at, touching or arrowing along the plot
// names the session under it with a link to it, so nothing depends on reading
// the drawing.

const WIDTH = 320;
const HEIGHT = 140;
const PLOT = { left: 34, right: 14, top: 12, bottom: 24 };
const PLOT_W = WIDTH - PLOT.left - PLOT.right;
const PLOT_H = HEIGHT - PLOT.top - PLOT.bottom;
const DOT_R = 4;
const DOT_R_SELECTED = 6;

const shortDate = (iso) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const amount = (value, unit) => `${value}${unit}`;

function place(measure) {
  const layout = layoutTrend(measure.points, { width: PLOT_W, height: PLOT_H, fixedMax: measure.fixedMax });
  return { ...layout, points: layout.points.map((p) => ({ ...p, cx: PLOT.left + p.px, cy: PLOT.top + p.py })) };
}

/**
 * The chart for one measure: its headline, the plot, the line that names a
 * session, and a line saying what the number is.
 * @param {import('../sessions/progress.js').ProgressMeasure} measure
 * @param {string} label the game the measure belongs to, for a screen reader
 */
export function progressChartHtml(measure, label) {
  const { points, max } = place(measure);
  const facts = describeProgress(measure);
  const first = points[0];
  const last = points[points.length - 1];
  const gridY = [0, 0.5, 1].map((fraction) => PLOT.top + PLOT_H * (1 - fraction));
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${p.cx.toFixed(1)} ${p.cy.toFixed(1)}`).join(' ');
  const summary = `best ${amount(facts.best, measure.unit)}, latest ${amount(facts.latest, measure.unit)}`;
  return `
    <p class="trend__headline"><strong>${amount(facts.best, measure.unit)}</strong><span>best · latest ${amount(facts.latest, measure.unit)}</span></p>
    <div class="trend__plot" tabindex="0" role="group" aria-label="${measure.title} chart for ${label}, oldest session on the left. The left and right arrow keys step through the sessions.">
      <svg viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${measure.title} for ${label} over ${points.length} sessions: ${summary}.">
        ${gridY.map((y) => `<line class="trend__grid" x1="${PLOT.left}" x2="${WIDTH - PLOT.right}" y1="${y}" y2="${y}"/>`).join('')}
        <text class="trend__axis" x="${PLOT.left - 8}" y="${gridY[2] + 4}" text-anchor="end">${max}</text>
        <text class="trend__axis" x="${PLOT.left - 8}" y="${gridY[0] + 4}" text-anchor="end">0</text>
        <text class="trend__axis" x="${PLOT.left}" y="${HEIGHT - 5}" text-anchor="start">${shortDate(first.startedAt)}</text>
        <text class="trend__axis" x="${WIDTH - PLOT.right}" y="${HEIGHT - 5}" text-anchor="end">${shortDate(last.startedAt)}</text>
        <line class="trend__cross" x1="${last.cx.toFixed(1)}" x2="${last.cx.toFixed(1)}" y1="${PLOT.top}" y2="${PLOT.top + PLOT_H}"/>
        <path class="trend__line" d="${path}"/>
        ${points.map((p) => `<circle class="trend__dot" cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="${DOT_R}"/>`).join('')}
      </svg>
    </div>
    <p class="trend__readout" aria-live="polite"></p>
    <p class="fine-print">${measure.caption}${measure.points.length >= TREND_LIMIT ? ` Only the latest ${TREND_LIMIT} are drawn.` : ''}</p>`;
}

/**
 * Makes the chart inside `container` respond: pointing at, touching or
 * arrowing along the plot picks the nearest session and names it under the
 * plot, with a link to that session.
 * @param {Element} container holds what progressChartHtml returned for this measure
 * @param {import('../sessions/progress.js').ProgressMeasure} measure
 */
export function attachProgressChart(container, measure) {
  const { points, step } = place(measure);
  const plot = container.querySelector('.trend__plot');
  const svg = container.querySelector('svg');
  const cross = container.querySelector('.trend__cross');
  const dots = [...container.querySelectorAll('.trend__dot')];
  const readout = container.querySelector('.trend__readout');
  let selected = -1;

  const select = (index) => {
    const i = Math.min(points.length - 1, Math.max(0, index));
    if (i === selected) return;
    selected = i;
    const point = points[i];
    cross.setAttribute('x1', point.cx.toFixed(1));
    cross.setAttribute('x2', point.cx.toFixed(1));
    dots.forEach((dot, n) => {
      dot.setAttribute('r', String(n === i ? DOT_R_SELECTED : DOT_R));
      dot.classList.toggle('is-selected', n === i);
    });
    readout.innerHTML = `<a href="#/history/${encodeURIComponent(point.id)}"></a><span></span>: <strong></strong>`;
    readout.querySelector('a').textContent = formatWhen(point.startedAt);
    // In a match the point is one player's part of the session.
    readout.querySelector('span').textContent = point.by ? ` (${point.by})` : '';
    readout.querySelector('strong').textContent = amount(point.value, measure.unit);
  };

  const nearest = (event) => {
    const box = svg.getBoundingClientRect();
    if (!box.width) return;
    const x = ((event.clientX - box.left) / box.width) * WIDTH;
    select(step > 0 ? Math.round((x - PLOT.left) / step) : 0);
  };

  plot.addEventListener('pointerdown', nearest);
  plot.addEventListener('pointermove', nearest);
  plot.addEventListener('keydown', (event) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!move && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    select(event.key === 'Home' ? 0 : event.key === 'End' ? points.length - 1 : selected + move);
  });

  select(points.length - 1);
}
