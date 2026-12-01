import { TEN_RING_TARGET } from '../calibration/scoring.js';
import { availableGames, callables, CALL_POINTS, cleanGame, COUNTDOWN_START, GAMES, isStateful, neighbourRings, RING_HUNT_POINTS, ringRange, ringShort, ringWords } from '../games/games.js';
import { describePerformance } from '../sessions/records.js';
import { shapeBounds, shapePath } from '../targets/shapes.js';
import { signedPoints, zoneAt } from '../targets/zones.js';
import { icons } from './icons.js';
import { ringBand, ringBandPath } from './targetOverlay.js';

// The game picker on the session screen: tiles to choose the game, and
// for Ring hunt a target you tap to choose the ring (with - and + beside it,
// which do the same thing for anyone who would rather not tap a thin ring).
//
// The picked ring, the rings next to it and the rest are told apart by their
// numbers and by the points written on the rules line, not by colour alone.

/** Small pictures for the game tiles. */
const GLYPHS = {
  bullseye: `<svg viewBox="-12 -12 24 24" aria-hidden="true"><circle r="10" class="glyph__ring"/><circle r="6" class="glyph__ring"/><circle r="2.6" class="glyph__goal"/></svg>`,
  ring: `<svg viewBox="-12 -12 24 24" aria-hidden="true"><circle r="10" class="glyph__ring"/><circle r="6.2" class="glyph__band"/><circle r="2" class="glyph__ring"/></svg>`,
  zones: `<svg viewBox="-12 -12 24 24" aria-hidden="true"><rect x="-9" y="-9" width="18" height="18" rx="4" class="glyph__ring"/><circle cx="-2" cy="1" r="4" class="glyph__goal"/></svg>`,
  countdown: `<svg viewBox="-12 -12 24 24" aria-hidden="true"><circle r="10" class="glyph__ring"/><path d="M0 0L-3.1 -9.5A10 10 0 0 1 3.1 -9.5Z" class="glyph__goal"/><circle r="5.4" class="glyph__ring"/></svg>`,
  clear: `<svg viewBox="-12 -12 24 24" aria-hidden="true"><rect x="-10" y="1" width="9" height="9" rx="1" class="glyph__ring"/><rect x="1" y="1" width="9" height="9" rx="1" class="glyph__ring"/><rect x="-4.5" y="-10" width="9" height="9" rx="1" class="glyph__goal"/></svg>`,
  call: `<svg viewBox="-12 -12 24 24" aria-hidden="true"><circle cx="-6" cy="-5" r="3" class="glyph__ring"/><circle cx="6" cy="-5" r="3" class="glyph__ring"/><circle cx="-6" cy="6" r="3" class="glyph__ring"/><circle cx="6" cy="6" r="3.4" class="glyph__goal"/><circle cx="6" cy="6" r="6" class="glyph__band glyph__band--thin"/></svg>`,
};

/** A zone target that has rings (the silhouette), with one ring picked. Drawn in millimetres, like the target. */
function zoneRingPickerSvg(ring, target) {
  const near = neighbourRings(ring, target);
  const state = (value) => (value === ring ? ' pick__band--on' : near.includes(value) ? ' pick__band--near' : '');
  // Whatever is not a ring (the rest of the figure) is drawn plain behind them.
  const rest = target.zones.filter((zone) => !target.rings.some((item) => item.zone === zone.id)).flatMap((zone) => zone.shapes);
  // The picture shows the rings and a little of what is round them, so the rings are big enough to tap.
  const boxes = target.rings.map((item) => shapeBounds(item.shape));
  const x0 = Math.min(...boxes.map((box) => box.x0)) - 9;
  const y0 = Math.min(...boxes.map((box) => box.y0)) - 9;
  const x1 = Math.max(...boxes.map((box) => box.x1)) + 9;
  const y1 = Math.max(...boxes.map((box) => box.y1)) + 9;
  const back = `<path class="pick__band pick__band--back" d="${rest.map(shapePath).join('')}"/>`;
  const bands = target.rings.map((item) => `<path class="pick__band${state(item.value)}" fill-rule="evenodd" d="${shapePath(item.shape)}"/>`);
  const numbers = target.rings.map((item) => `<text class="pick__number${item.value === ring ? ' pick__number--on' : ''}" x="${item.at.x}" y="${item.at.y}">${item.short}</text>`);
  return `<svg class="pick__target pick__target--tall" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}" role="img" aria-label="Target with ${ringWords(ring, target)} picked. Tap a ring to pick it.">${back}${bands.join('')}${numbers.join('')}</svg>`;
}

/** The target with one ring picked. Every ring carries its number. */
function ringPickerSvg(ring, target) {
  if (target.kind === 'zones') return zoneRingPickerSvg(ring, target);
  const near = neighbourRings(ring, target);
  const bands = [];
  const numbers = [];
  for (let n = 1; n <= target.ringCount; n++) {
    const state = n === ring ? ' pick__band--on' : near.includes(n) ? ' pick__band--near' : '';
    bands.push(`<path class="pick__band${state}" fill-rule="evenodd" d="${ringBandPath(n, target)}"/>`);
    const { outer, inner } = ringBand(n, target);
    const mid = (outer + inner) / 2;
    // Numbers run out to the right of the centre; the centre ring's number sits in the middle.
    numbers.push(`<text class="pick__number${n === ring ? ' pick__number--on' : ''}" x="${inner === 0 ? 0 : mid.toFixed(1)}" y="0">${n}</text>`);
  }
  return `<svg class="pick__target" viewBox="-104 -104 208 208" role="img" aria-label="Target with ring ${ring} picked. Tap a ring to pick it.">${bands.join('')}${numbers.join('')}</svg>`;
}

/** Called shot's settings: what it will call, what a hit is worth, and whether to say each call. */
function callHtml(game, target) {
  const names = target.kind === 'zones' ? (target.callsSummary ?? callables(target).map((call) => call.name).join(', ')) : `any ring, 1 to ${target.ringCount}`;
  const avoid = (target.zones ?? []).filter((zone) => zone.points < 0);
  return `
    <div class="pick">
      <p class="call-list"><span>It will call</span><strong>${names}</strong></p>
      <ul class="pick__points" aria-label="Points">
        <li><strong>${CALL_POINTS}</strong>the ${target.kind === 'zones' ? 'spot' : 'ring'} called</li>
        <li><strong>0</strong>anywhere else</li>
        ${avoid.map((zone) => `<li><strong>${signedPoints(zone.points)}</strong>${zone.name.toLowerCase()}</li>`).join('')}
      </ul>
      <label class="toggle"><input type="checkbox" data-voice${game.voice ? ' checked' : ''} /><span>Say each call out loud</span></label>
      <p class="fine-print">The call is shown on screen and stays until it is hit; then the next one comes, never the same twice running. Turn the sound up to hear the calls; if nothing is heard the game still works from the screen.</p>
    </div>`;
}

/** 301's settings: how it goes, and whether to say each hit. */
function countdownHtml(game) {
  return `
    <div class="pick">
      <ul class="pick__points" aria-label="How it goes">
        <li><strong>${COUNTDOWN_START}</strong>to start from</li>
        <li><strong>−</strong>each shot takes its score off</li>
        <li><strong>0</strong>exactly, to finish</li>
      </ul>
      <label class="toggle"><input type="checkbox" data-voice${game.voice ? ' checked' : ''} /><span>Say each shot, and what is left, out loud</span></label>
      <p class="fine-print">Scored as the board is: a number, doubled on the outer ring and trebled on the inner one; the bull 50 and the ring round it 25. A shot worth more than is left is a bust and takes nothing off. The session ends by itself when you reach 0.</p>
    </div>`;
}

/** Clear the stall's settings: what each thing is worth, and whether to say each hit. */
function clearHtml(game, target) {
  const rows = target.zones.map((zone) => `<li class="zone-list__row zone-list__row--${zone.role}"><strong>${signedPoints(zone.points)}</strong><span>${zone.name}, the first time it is hit</span></li>`).join('');
  return `
    <div class="pick">
      <ul class="zone-list" aria-label="Points for each thing on the stall">${rows}<li class="zone-list__row"><strong>0</strong><span>Something already down, or a miss</span></li></ul>
      <label class="toggle"><input type="checkbox" data-voice${game.voice ? ' checked' : ''} /><span>Say each shot, and how many are left, out loud</span></label>
      <p class="fine-print">Each of the ${target.things.length} things on the stall counts once: the first hit knocks it down, and it is shown as gone on the screen. The session ends by itself when nothing is left standing.</p>
    </div>`;
}

/** What each zone of a target is worth, for the ordinary game on a target made of zones. */
function zonesHtml(target, enabled) {
  // A board made of many pieces says how it scores in a few lines of its own.
  const rows = target.scoring
    ? target.scoring.map((row) => `<li class="zone-list__row${row.role ? ` zone-list__row--${row.role}` : ''}"><strong>${row.points}</strong><span>${row.name}</span></li>`).join('')
    : target.zones
        .slice()
        .sort((a, b) => b.points - a.points)
        .map((zone) => `<li class="zone-list__row zone-list__row--${zone.role}"><strong>${signedPoints(zone.points)}</strong><span>${zone.name}</span></li>`)
        .join('');
  return `
    <ul class="zone-list" aria-label="Points for each part of the target">${rows}<li class="zone-list__row"><strong>0</strong><span>A miss</span></li></ul>
    ${target.decorNote ? `<p class="fine-print">${target.decorNote}</p>` : ''}
    ${enabled ? '' : `<p class="fine-print">Target is set to “No target: count only” in Dev settings, so shots will be counted but not scored.</p>`}`;
}

function html(game, target, enabled) {
  const ids = availableGames(target);
  // A target with one game (the deer, the octagon) still shows it as a tile, so every target's card looks alike.
  const tiles = ids
    .map((id) => GAMES[id])
    .map((item) => {
      const on = item.id === game.id;
      return `
        <button class="game-tile${on ? ' is-on' : ''}" type="button" role="radio" aria-checked="${on}" data-game="${item.id}">
          <span class="game-tile__glyph">${GLYPHS[item.id]}</span>
          <span class="game-tile__text"><strong>${item.name}</strong><small>${item.tagline}</small></span>
          <span class="game-tile__mark">${on ? icons.check : ''}</span>
        </button>`;
    })
    .join('');

  const p = RING_HUNT_POINTS;
  const range = ringRange(target);
  const ringPart =
    game.id === 'ring'
      ? `
      <div class="pick">
        ${ringPickerSvg(game.ring, target)}
        <div class="pick__stepper">
          <button class="btn btn--secondary pick__step" type="button" data-step="-1" aria-label="One ring further out"${game.ring <= range.min ? ' disabled' : ''}>−</button>
          <p class="pick__value" aria-live="polite"><span>Your ring</span><strong>${ringShort(game.ring, target)}</strong></p>
          <button class="btn btn--secondary pick__step" type="button" data-step="1" aria-label="One ring further in"${game.ring >= range.max ? ' disabled' : ''}>+</button>
        </div>
        <ul class="pick__points" aria-label="Points">
          <li><strong>${p.on}</strong>on ${ringWords(game.ring, target)}</li>
          <li><strong>${p.near}</strong>next to it</li>
          <li><strong>${p.far}</strong>anywhere else</li>
        </ul>
        <p class="fine-print">Tap a ring on the target, or use − and +. A shot off the target scores 0.</p>
      </div>`
      : game.id === 'call'
        ? callHtml(game, target)
        : game.id === 'countdown'
          ? countdownHtml(game)
          : game.id === 'clear'
            ? clearHtml(game, target)
        : game.id === 'zones'
          ? zonesHtml(target, true)
          : '';

  return `
    <div class="game-tiles" role="radiogroup" aria-label="Game">${tiles}</div>
    ${enabled ? ringPart : `<p class="fine-print">Games need the target. Target is set to “No target: count only” in Dev settings, so shots will be counted but not scored.</p>`}`;
}

/**
 * Draws the picker into `container` and keeps it up to date.
 * @param {HTMLElement} container
 * @param {object} options
 * @param {unknown} options.game the game as set now
 * @param {{ ringCount: number }} [options.target]
 * @param {boolean} [options.enabled] false when the session will not use a target
 * @param {(game: { id: string, ring?: number }) => void} options.onChange called with every new choice
 * @param {(target: object, game: { id: string }) => object | null} [options.best] the record for a game on a target, if any
 * @returns {{ set(game: unknown, enabled?: boolean, target?: object): void, refresh(): void }}
 */
export function mountGamePicker(container, { game, target: firstTarget = TEN_RING_TARGET, enabled = true, onChange, best = null }) {
  let target = firstTarget;
  let current = cleanGame(game, target);
  let active = enabled;
  /** The ring last picked, kept while Bullseye is selected so switching back does not lose it. */
  let lastRing = current.id === 'ring' ? current.ring : null;
  /** Whether a game that speaks does, kept the same way. */
  let lastVoice = isStateful(current) ? current.voice : true;

  /** The record for the game as set, when there is one (sessions/records.js). */
  const bestHtml = () => {
    const record = active && best ? best(target, current) : null;
    if (!record) return '';
    const when = new Date(record.startedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    return `<p class="best-line">${icons.trophy}<span>Best so far${record.distanceYd ? ` at ${record.distanceYd} yd` : ''}: <strong>${describePerformance(record)}</strong> <small>${record.by ? `${record.by}, ` : ''}${when}</small></span></p>`;
  };

  const render = () => {
    container.innerHTML = html(current, target, active) + bestHtml();
  };

  const choose = (next) => {
    current = cleanGame(next, target);
    if (current.id === 'ring') lastRing = current.ring;
    if (isStateful(current)) lastVoice = current.voice;
    render();
    onChange(current);
  };

  container.addEventListener('click', (event) => {
    const el = /** @type {Element} */ (event.target);
    const tile = el.closest('[data-game]');
    if (tile) {
      const id = tile.getAttribute('data-game');
      if (id !== current.id) choose(id === 'ring' ? { id, ring: lastRing ?? undefined } : isStateful({ id }) ? { id, voice: lastVoice } : { id });
      // Rendering replaced the tile: put the focus back on the one now selected.
      container.querySelector(`[data-game="${id}"]`)?.focus();
      return;
    }
    const step = el.closest('[data-step]');
    if (step && current.id === 'ring') {
      const direction = Number(step.getAttribute('data-step'));
      choose({ id: 'ring', ring: current.ring + direction });
      const again = container.querySelector(`[data-step="${direction}"]`);
      (again && !again.disabled ? again : container.querySelector('.pick__step:not([disabled])'))?.focus();
      return;
    }
    const svg = el.closest('.pick__target');
    if (svg && current.id === 'ring' && target.kind === 'zones') {
      // The drawing is in millimetres: find the ring under the finger as a hit would be placed.
      const box = svg.getBoundingClientRect();
      const view = svg.viewBox.baseVal;
      const zone = zoneAt(target, view.x + ((event.clientX - box.left) / box.width) * view.width, view.y + ((event.clientY - box.top) / box.height) * view.height);
      const picked = zone ? target.rings.find((item) => item.zone === zone.id) : null;
      if (picked) choose({ id: 'ring', ring: picked.value });
      return;
    }
    if (svg && current.id === 'ring') {
      // Which ring is under the finger: by distance from the centre, so a tap
      // need not land exactly on a thin band.
      const box = svg.getBoundingClientRect();
      const half = box.width / 2;
      const r = Math.hypot(event.clientX - (box.left + half), event.clientY - (box.top + box.height / 2)) / (half * (100 / 104));
      if (r <= 1) choose({ id: 'ring', ring: target.ringCount - Math.min(target.ringCount - 1, Math.floor(r * target.ringCount)) });
    }
  });

  container.addEventListener('change', (event) => {
    const box = /** @type {HTMLInputElement} */ (event.target);
    if (box.matches?.('[data-voice]') && isStateful(current)) {
      choose({ id: current.id, voice: box.checked });
      container.querySelector('[data-voice]')?.focus();
    }
  });

  render();
  return {
    /** Draws the picker again as it is: for when the best so far may have changed. */
    refresh: () => render(),
    set(next, nextEnabled = active, nextTarget = target) {
      const changedTarget = nextTarget !== target;
      target = nextTarget;
      current = cleanGame(next, target);
      active = nextEnabled;
      if (changedTarget) {
        // A ring picked on one target, or its voice setting, is not carried to another.
        lastRing = current.id === 'ring' ? current.ring : null;
        lastVoice = isStateful(current) ? current.voice : true;
      }
      render();
    },
  };
}
