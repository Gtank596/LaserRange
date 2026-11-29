import { getTarget, TARGETS } from '../calibration/targets.js';
import { SCREEN_PALETTE, zoneArtSvg } from '../targets/zones.js';
import { icons } from './icons.js';

// The target picker on the session screen: a small picture of each printed
// target. The one chosen is the one the app looks for when the session starts.
// Several sheets can be on the wall at once; the app tells them apart by the
// marks in their corners (calibration/targets.js) and uses this one.

/** A small picture of a target inside its frame. */
export function targetThumbSvg(target) {
  const w = target.widthMm;
  const h = target.heightMm;
  let art;
  if (target.kind === 'zones') {
    art = zoneArtSvg(target, SCREEN_PALETTE, { labels: false });
  } else {
    const rings = [];
    for (let i = target.ringCount; i >= 2; i -= 2) rings.push(`<circle r="${(i / target.ringCount) * target.outerRingRadiusMm}" fill="none" stroke="#6b7f8d" stroke-width="1.6"/>`);
    art = `${rings.join('')}<circle r="${target.outerRingRadiusMm / target.ringCount}" fill="rgba(99, 212, 175, 0.55)" stroke="#63d4af" stroke-width="1.6"/>`;
  }
  return `<svg viewBox="${-w / 2 - 3} ${-h / 2 - 3} ${w + 6} ${h + 6}" aria-hidden="true" focusable="false"><rect x="${-w / 2 + 2}" y="${-h / 2 + 2}" width="${w - 4}" height="${h - 4}" rx="3" fill="#16222c" stroke="#8fa3b0" stroke-width="3.5"/>${art}</svg>`;
}

function html(targetId) {
  const chosen = getTarget(targetId);
  const tiles = Object.values(TARGETS)
    .map((target) => {
      const on = target.id === chosen.id;
      return `
        <button class="target-tile${on ? ' is-on' : ''}" type="button" role="radio" aria-checked="${on}" data-target="${target.id}">
          <span class="target-tile__thumb">${targetThumbSvg(target)}</span>
          <span class="target-tile__name">${on ? icons.check : ''}${target.name}</span>
        </button>`;
    })
    .join('');
  return `
    <div class="target-tiles" role="radiogroup" aria-label="Target">${tiles}</div>
    <p class="fine-print">${chosen.blurb} Other sheets can stay on the wall beside it: the app finds this one by the marks in its corners. <a href="#/print">Print it</a></p>`;
}

/**
 * Draws the picker into `container`.
 * @param {HTMLElement} container
 * @param {{ targetId: string, onChange: (targetId: string) => void }} options
 * @returns {{ set(targetId: string): void }}
 */
export function mountTargetPicker(container, { targetId, onChange }) {
  let current = getTarget(targetId).id;
  const render = () => {
    container.innerHTML = html(current);
  };
  container.addEventListener('click', (event) => {
    const tile = /** @type {Element} */ (event.target).closest('[data-target]');
    if (!tile) return;
    const id = tile.getAttribute('data-target');
    if (id === current) return;
    current = id;
    render();
    container.querySelector(`[data-target="${id}"]`)?.focus();
    onChange(id);
  });
  render();
  return {
    set(next) {
      current = getTarget(next).id;
      render();
    },
  };
}
