import { hitByHit, landings } from '../sessions/breakdown.js';

// The two graphs on a session's result (the numbers are sessions/breakdown.js):
// - how the game went hit by hit: a line going down for a game with an end,
//   columns for everything else;
// - where the hits landed: one bar for each ring or zone that was hit.
//
// One player's marks are one colour. With two players each has a colour, and
// also something that is not colour: the second player's line is dashed and
// their columns are hatched, and both are named in a key above the plot.
// The two colours are steps of the app's teal and amber, checked for the dark
// card with the dataviz palette validator (lightness, colour-blind separation
// and contrast all pass): #3DA888 and #C7803E.
//
// Pointing at, touching or arrowing along the plot names the hit under it, so
// no number is printed on every mark.

const WIDTH = 320;
const HEIGHT = 150;
const PLOT = { left: 34, right: 16, top: 12, bottom: 24 };
const PLOT_W = WIDTH - PLOT.left - PLOT.right;
const PLOT_H = HEIGHT - PLOT.top - PLOT.bottom;

const n1 = (value) => Math.round(value * 10) / 10;
let chartSeq = 0;

/** Where things go on the plot. */
function layout(chart) {
  const span = chart.yMax - chart.yMin || 1;
  const y = (value) => PLOT.top + PLOT_H * (1 - (value - chart.yMin) / span);
  if (chart.kind === 'steps') {
    const last = Math.max(1, ...chart.lines.map((line) => line.length - 1));
    return { y, count: last + 1, x: (index) => PLOT.left + (index / last) * PLOT_W };
  }
  const band = PLOT_W / chart.bars.length;
  return { y, count: chart.bars.length, band, x: (index) => PLOT.left + band * (index + 0.5) };
}

/** A column from the zero line to its value, its far end rounded. */
function columnPath(cx, width, y0, y1) {
  const x0 = cx - width / 2;
  const x1 = cx + width / 2;
  const r = Math.min(3, width / 2, Math.abs(y1 - y0));
  const turn = y1 < y0 ? r : -r;
  return `M${n1(x0)} ${n1(y0)}V${n1(y1 + turn)}Q${n1(x0)} ${n1(y1)} ${n1(x0 + r)} ${n1(y1)}H${n1(x1 - r)}Q${n1(x1)} ${n1(y1)} ${n1(x1)} ${n1(y1 + turn)}V${n1(y0)}Z`;
}

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** What is said under the plot for the mark at `index`. */
function readoutText(chart, index) {
  if (chart.kind === 'steps') {
    const after = index === 0 ? 'At the start' : `After ${plural(index, 'shot')}`;
    const values = chart.lines.map((line, i) => {
      // A player with fewer hits than that is shown as they ended, and it says after how many.
      const last = line.length - 1;
      const point = line[Math.min(index, last)];
      return `${chart.names ? `${chart.names[i]} ` : ''}${point.y}${index > last ? ` (after ${last})` : ''}`;
    });
    return `${after}: ${values.join(' · ')} ${chart.unit}`;
  }
  const bar = chart.bars[index];
  const amount = chart.unit === 's' ? `${bar.y} s` : `${bar.y < 0 ? `−${-bar.y}` : bar.y} ${Math.abs(bar.y) === 1 ? chart.unit.replace(/s$/, '') : chart.unit}`;
  return `${chart.xName} ${bar.x}${chart.names ? ` (${chart.names[bar.who]})` : ''}: ${amount}`;
}

function hitByHitHtml(chart) {
  const id = `chart-${(chartSeq += 1)}`;
  const at = layout(chart);
  const zeroY = at.y(0);
  const grid = [chart.yMax, chart.yMin < 0 ? chart.yMin : null].filter((value) => value !== null);
  const marks = [];
  if (chart.kind === 'steps') {
    chart.lines.forEach((line, i) => {
      const d = line.map((point, k) => (k === 0 ? `M${n1(at.x(0))} ${n1(at.y(point.y))}` : `H${n1(at.x(k))}V${n1(at.y(point.y))}`)).join('');
      const end = line[line.length - 1];
      marks.push(`<path class="chart__line chart__line--${i + 1}" d="${d}"/>`);
      marks.push(`<circle class="chart__end chart__end--${i + 1}" cx="${n1(at.x(line.length - 1))}" cy="${n1(at.y(end.y))}" r="4"/>`);
    });
  } else {
    // A gap of 2 between columns, and none wider than 14: thin marks, however few hits there were.
    const width = Math.max(1, Math.min(14, at.band - 2));
    chart.bars.forEach((bar, i) => {
      if (bar.y === 0) {
        // A hit that scored nothing still happened: a short mark on the zero line.
        marks.push(`<rect class="chart__nil" x="${n1(at.x(i) - width / 2)}" y="${n1(zeroY - 1.5)}" width="${n1(width)}" height="3" rx="1.5"/>`);
        return;
      }
      const d = columnPath(at.x(i), width, zeroY, at.y(bar.y));
      marks.push(`<path class="chart__bar chart__bar--${bar.who + 1}" d="${d}"/>`);
      if (bar.who === 1) marks.push(`<path d="${d}" fill="url(#${id}-hatch)"/>`);
    });
  }
  const key = chart.names
    ? `<ul class="chart__key" aria-label="Key">${chart.names.map((name, i) => `<li><svg viewBox="0 0 22 10" aria-hidden="true">${chart.kind === 'steps' ? `<path class="chart__line chart__line--${i + 1}" d="M1 5H21"/>` : `<rect class="chart__bar chart__bar--${i + 1}" x="5" y="0" width="12" height="10" rx="2"/>${i === 1 ? `<rect x="5" y="0" width="12" height="10" rx="2" fill="url(#${id}-hatch)"/>` : ''}`}</svg>${name}</li>`).join('')}</ul>`
    : '';
  const firstX = chart.kind === 'steps' ? 0 : chart.bars[0].x;
  const lastX = chart.kind === 'steps' ? at.count - 1 : chart.bars[chart.bars.length - 1].x;
  const lastIndex = at.count - 1;
  return `
    <figure class="chart" data-chart="${encodeURIComponent(JSON.stringify(chart))}">
      <figcaption class="chart__title">${chart.title}</figcaption>
      ${key}
      <div class="trend__plot chart__plot" tabindex="0" role="group" aria-label="${chart.title}. The left and right arrow keys step through it.">
        <svg viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${chart.title}. ${readoutText(chart, lastIndex)}.">
          <defs><pattern id="${id}-hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path class="chart__hatch" d="M0 0V4"/></pattern></defs>
          ${grid.map((value) => `<line class="trend__grid" x1="${PLOT.left}" x2="${WIDTH - PLOT.right}" y1="${n1(at.y(value))}" y2="${n1(at.y(value))}"/><text class="trend__axis" x="${PLOT.left - 8}" y="${n1(at.y(value) + 4)}" text-anchor="end">${value}</text>`).join('')}
          <line class="chart__zero" x1="${PLOT.left}" x2="${WIDTH - PLOT.right}" y1="${n1(zeroY)}" y2="${n1(zeroY)}"/>
          <text class="trend__axis" x="${PLOT.left - 8}" y="${n1(zeroY + 4)}" text-anchor="end">0</text>
          <text class="trend__axis" x="${PLOT.left}" y="${HEIGHT - 5}" text-anchor="start">${chart.kind === 'steps' ? 'Start' : `${chart.xName} ${firstX}`}</text>
          <text class="trend__axis" x="${WIDTH - PLOT.right}" y="${HEIGHT - 5}" text-anchor="end">${chart.xName} ${lastX}</text>
          <line class="trend__cross" x1="${n1(at.x(lastIndex))}" x2="${n1(at.x(lastIndex))}" y1="${PLOT.top}" y2="${PLOT.top + PLOT_H}"/>
          ${marks.join('')}
        </svg>
      </div>
      <p class="trend__readout" aria-live="polite">${readoutText(chart, lastIndex)}</p>
    </figure>`;
}

function landingsHtml(rows) {
  const most = Math.max(...rows.map((row) => row.count));
  return `
    <figure class="chart">
      <figcaption class="chart__title">Where the shots landed</figcaption>
      <ul class="bars" aria-label="Shots on each part of the target">${rows
        .map((row) => `<li class="bars__row"><span class="bars__label">${row.label}</span><span class="bars__track"><span class="bars__bar" style="width:${n1((row.count / most) * 100)}%"></span></span><span class="bars__count">${row.count}</span></li>`)
        .join('')}</ul>
    </figure>`;
}

/**
 * The graphs for a session, or nothing for one that was not scored or has no hits.
 * @param {import('../sessions/metrics.js').SessionRecord} session
 */
export function sessionChartsHtml(session) {
  const sequence = hitByHit(session);
  const rows = landings(session);
  return `${sequence ? hitByHitHtml(sequence) : ''}${rows?.length ? landingsHtml(rows) : ''}`;
}

/**
 * Makes the hit-by-hit graphs inside `container` respond to a pointer, a
 * finger or the arrow keys: the mark nearest is named under the plot.
 * @param {Element} container
 */
export function attachSessionCharts(container) {
  for (const figure of container.querySelectorAll('.chart[data-chart]')) {
    const chart = JSON.parse(decodeURIComponent(figure.getAttribute('data-chart')));
    const at = layout(chart);
    const plot = figure.querySelector('.chart__plot');
    const svg = figure.querySelector('svg[role="img"]');
    const cross = figure.querySelector('.trend__cross');
    const readout = figure.querySelector('.trend__readout');
    let selected = at.count - 1;

    const select = (index) => {
      selected = Math.min(at.count - 1, Math.max(0, index));
      cross.setAttribute('x1', String(n1(at.x(selected))));
      cross.setAttribute('x2', String(n1(at.x(selected))));
      readout.textContent = readoutText(chart, selected);
    };
    const nearest = (event) => {
      const box = svg.getBoundingClientRect();
      if (!box.width) return;
      const x = ((event.clientX - box.left) / box.width) * WIDTH;
      select(chart.kind === 'steps' ? Math.round(((x - PLOT.left) / PLOT_W) * (at.count - 1)) : Math.floor((x - PLOT.left) / at.band));
    };
    plot.addEventListener('pointerdown', nearest);
    plot.addEventListener('pointermove', nearest);
    plot.addEventListener('keydown', (event) => {
      const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (!move && event.key !== 'Home' && event.key !== 'End') return;
      event.preventDefault();
      select(event.key === 'Home' ? 0 : event.key === 'End' ? at.count - 1 : selected + move);
    });
  }
}
