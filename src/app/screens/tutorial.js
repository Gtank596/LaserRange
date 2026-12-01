import { getTarget, TARGET_IDS } from '../../calibration/targets.js';
import { judgeHit } from '../../games/games.js';
import { summarizeSession } from '../../sessions/metrics.js';
import { SAMPLE_HITS } from '../../sessions/sampleData.js';
import { icons } from '../../ui/icons.js';
import { sessionStatsHtml } from '../../ui/sessionView.js';
import { targetLegend, targetOverlaySvg } from '../../ui/targetOverlay.js';
import { targetThumbSvg } from '../../ui/targetPicker.js';
import { navigate } from '../router.js';
import { markTutorialSeen } from '../tutorial.js';

// "How it works": six short steps, one to a screen, each with a picture.
//
// It is written for someone with common sense who has not used the app: what
// to do, in the order they will do it, and no more. It does not repeat the
// welcome's safety reminder, and like the rest of the app it gives no advice
// on handling a firearm. It says "the cartridge's flash" and leaves how that
// comes about to the instructions the cartridge came with.
//
// When a screen changes, the names used here (buttons, cards) have to be
// checked against it.
//
// The fourth step has a target to tap, so that what a hit and a miss look like
// is seen before the first session. Those taps are judged by the same rules as
// real shots and are not saved.

const thumb = (id) => `<span class="tutorial__sheet">${targetThumbSvg(getTarget(id))}</span>`;

/** The phone watching the sheet from one place, while the person stands somewhere else. */
const SCENE = `
  <svg class="place" viewBox="0 0 320 172" role="img" aria-label="A sheet on a wall. The phone is propped a little way back, watching it. You stand further back, at your own distance.">
    <path class="place__floor" d="M10 126H306"/>
    <rect class="place__wall" x="294" y="12" width="10" height="114"/>
    <rect class="place__paper" x="288" y="38" width="6" height="52"/>
    <path class="place__view" d="M205 92L288 38V90Z"/>
    <path class="place__tripod" d="M200 106L187 126M200 106L213 126M200 106V126"/>
    <rect class="place__phone" x="195" y="78" width="10" height="28" rx="2.5"/>
    <circle class="place__person" cx="58" cy="50" r="9"/>
    <rect class="place__person" x="47" y="62" width="22" height="42" rx="9"/>
    <rect class="place__person" x="50" y="100" width="7" height="26" rx="3"/>
    <rect class="place__person" x="59" y="100" width="7" height="26" rx="3"/>
    <path class="place__aim" d="M72 70L288 62"/>
    <text class="place__label" x="58" y="142" text-anchor="middle">You</text>
    <text class="place__label" x="200" y="142" text-anchor="middle">Phone</text>
    <text class="place__label" x="300" y="142" text-anchor="end">Target</text>
    <path class="place__measure" d="M58 154H291M58 150V158M291 150V158"/>
    <text class="place__label place__label--small" x="174" y="166" text-anchor="middle">your distance</text>
  </svg>`;

/** Two camera views: the whole sheet in the picture, and the sheet running off the edge. Told apart by a tick and a cross, and by words. */
const FRAMES = `
  <svg class="frames" viewBox="0 0 320 146" role="img" aria-label="Two camera views. In the first the whole sheet is in the picture, which is what the app needs. In the second the sheet runs off the edge.">
    <defs><clipPath id="t-frames-clip"><rect x="178" y="6" width="112" height="100" rx="8"/></clipPath></defs>
    <rect class="frames__screen" x="30" y="6" width="112" height="100" rx="8"/>
    <rect class="frames__sheet" x="58" y="22" width="56" height="68"/>
    <rect class="frames__border" x="64" y="28" width="44" height="56"/>
    <circle class="frames__ring" cx="86" cy="56" r="15"/>
    <circle class="frames__ring" cx="86" cy="56" r="6"/>
    <path class="frames__yes" d="M35 126l5 5 10-11"/>
    <text class="place__label" x="58" y="131">Whole sheet in view</text>
    <rect class="frames__screen" x="178" y="6" width="112" height="100" rx="8"/>
    <g clip-path="url(#t-frames-clip)">
      <rect class="frames__sheet" x="252" y="34" width="56" height="68"/>
      <rect class="frames__border" x="258" y="40" width="44" height="56"/>
      <circle class="frames__ring" cx="280" cy="68" r="15"/>
      <circle class="frames__ring" cx="280" cy="68" r="6"/>
    </g>
    <path class="frames__no" d="M184 120l11 11M195 120l-11 11"/>
    <text class="place__label" x="204" y="131">Sheet cut off</text>
  </svg>`;

/** A session's result, from the sample data, so the last-but-one step shows the real thing. */
function sampleResultHtml() {
  const hits = SAMPLE_HITS.map((hit, i) => ({ targetX: hit.x, targetY: hit.y, tMs: (i + 1) * 3000 }));
  // One shot beside the rings, so the sample has a miss in it.
  hits.push({ targetX: 0.92, targetY: -0.9, tMs: 39000 });
  const summary = summarizeSession({ scored: true, targetId: 'lr-10', game: { id: 'bullseye' }, hits });
  return `
    <div class="tutorial__sample">
      <span class="tag">Sample</span>
      ${sessionStatsHtml(summary, 'A sample result, not from a real session')}
      <p class="best-line">${icons.trophy}<span>Best so far at 7 yd: <strong>${summary.accuracyPct}% of the points</strong></span></p>
    </div>`;
}

/**
 * The steps, in order. `picture` and `body` are markup; `body` is paragraphs.
 * @type {{ id: string, title: string, picture: () => string, body: () => string }[]}
 */
export const TUTORIAL_STEPS = [
  {
    id: 'print',
    title: 'Print a target',
    picture: () => `<div class="tutorial__wall" role="img" aria-label="Three printed sheets side by side: Rings, Deer and Carnival">${thumb('lr-10')}${thumb('deer')}${thumb('carnival')}</div>`,
    body: () => `
      <p>Print any of the ${TARGET_IDS.length} targets from <a href="#/print">Print the target</a>, on plain paper.</p>
      <p>Tape it up flat and leave the white edge on. The app finds the sheet by its black border.</p>
      <p>Several sheets can share a wall: their shape and the small squares in their corners tell the app which is which.</p>`,
  },
  {
    id: 'phone',
    title: 'Prop up the phone',
    picture: () => SCENE,
    body: () => `
      <p>Stand the phone where its back camera sees the whole sheet and nothing will knock it: a tripod, a shelf, a stack of books.</p>
      <p>It watches from there. You stand wherever you like.</p>
      <p>Keep the app open while you shoot. Locking the phone ends the session. The first time, the phone asks to use the camera: choose Allow.</p>`,
  },
  {
    id: 'choose',
    title: 'Choose what to shoot',
    picture: () => `
      <div class="tutorial__choices" role="img" aria-label="The choices on the session screen: a target, a game, a distance and the players">
        <span class="tutorial__choice">${thumb('darts')}<small>Target</small><b>Darts</b></span>
        <span class="tutorial__choice"><span class="tutorial__big">301</span><small>Game</small><b>to zero</b></span>
        <span class="tutorial__choice"><span class="tutorial__big">7</span><small>Distance</small><b>yards</b></span>
        <span class="tutorial__choice"><span class="tutorial__big">1</span><small>Players</small><b>or 2</b></span>
      </div>`,
    body: () => `
      <p>On the session screen, pick the <strong>target</strong> you are aiming at, a <strong>game</strong>, and your <strong>distance</strong> in yards. One player or two.</p>
      <p>Each game says how it scores when you pick it, and each target remembers the game you last played on it.</p>
      <p>Once it is set the way you like, the round play button beside “Game” starts straight away.</p>`,
  },
  {
    id: 'shoot',
    title: 'Shoot',
    picture: () => `
      <div class="tutorial__try">
        <div id="t-try-target"></div>
        <div id="t-try-legend"></div>
        <p class="tutorial__try-line" id="t-try-line" aria-live="polite">Tap the target to try it.</p>
        <button class="link-button" id="t-try-clear" type="button" disabled>Clear</button>
      </div>`,
    body: () => `
      <p>Press <strong>Start session</strong> and give it two seconds to find the sheet. After that, every flash from the cartridge that lands on the sheet is a shot.</p>
      <p>A shot on the target is a <strong>hit</strong>, drawn as a dot. A shot on the sheet but off the target is a <strong>miss</strong>, drawn as an open ring.</p>
      <p>Some games talk. Turn the sound up and you will not need to look at the phone.</p>`,
  },
  {
    id: 'review',
    title: 'See how you did',
    picture: sampleResultHtml,
    body: () => `
      <p>End the session with the square button beside “Session”, or finish the game. You get your hits and score, a map of every shot, and graphs of the round.</p>
      <p><a href="#/history">History</a> keeps every session, your best for each game at each distance, and a chart of your progress.</p>`,
  },
  {
    id: 'trouble',
    title: 'If shots are not counting',
    picture: () => FRAMES,
    body: () => `
      <ul class="checklist">
        <li>${icons.circle}<span>Get the whole black border in the picture <small>The camera view is one tap away during a session: the button beside “Target”.</small></span></li>
        <li>${icons.circle}<span>Try less light on the sheet <small>A very bright sheet can wash the dot out.</small></span></li>
        <li>${icons.circle}<span>Move the phone closer to the sheet</span></li>
        <li>${icons.circle}<span>If the phone or the sheet moved, end the session and start a new one</span></li>
      </ul>`,
  },
];

/** One step's card: its picture, its title and what it says. */
export function tutorialStepHtml(index) {
  const step = TUTORIAL_STEPS[index];
  return `
    <section class="card tutorial__step" aria-labelledby="t-title">
      <div class="tutorial__figure">${step.picture()}</div>
      <h2 class="tutorial__title" id="t-title">${step.title}</h2>
      <div class="tutorial__body">${step.body()}</div>
    </section>`;
}

const PRACTICE_LIMIT = 12;

/** The target to tap on the "Shoot" step. Taps are judged as shots are, and kept nowhere. */
function mountPractice(root) {
  const target = getTarget('lr-10');
  const holder = root.querySelector('#t-try-target');
  if (!holder) return;
  /** @type {{ x: number, y: number, miss: boolean, ring: number }[]} */
  let shots = [];
  const draw = () => {
    holder.innerHTML = targetOverlaySvg({ hits: shots, target, label: `A target to practise on, with ${shots.length} tap${shots.length === 1 ? '' : 's'} marked` });
    root.querySelector('#t-try-legend').innerHTML = targetLegend({ misses: true });
    root.querySelector('#t-try-clear').disabled = shots.length === 0;
    const last = shots[shots.length - 1];
    const hits = shots.filter((shot) => !shot.miss);
    root.querySelector('#t-try-line').textContent = !last
      ? 'Tap the target to try it.'
      : `${last.miss ? 'A miss: on the sheet, off the rings.' : `A hit on ring ${last.ring}: ${last.ring} point${last.ring === 1 ? '' : 's'}.`} ${hits.length} hit${hits.length === 1 ? '' : 's'}, ${shots.length - hits.length} miss${shots.length - hits.length === 1 ? '' : 'es'}, ${hits.reduce((sum, shot) => sum + shot.ring, 0)} points.`;
  };
  holder.addEventListener('click', (event) => {
    const svg = holder.querySelector('svg');
    const box = svg.getBoundingClientRect();
    const view = svg.viewBox.baseVal;
    // The drawing's units are hundredths of the distance from the centre to the outer ring.
    const x = (view.x + ((event.clientX - box.left) / box.width) * view.width) / 100;
    const y = (view.y + ((event.clientY - box.top) / box.height) * view.height) / 100;
    const judged = judgeHit({ x, y }, target, { id: 'bullseye' });
    shots = [...shots, { x, y, miss: judged.zone === 'off', ring: judged.ring }].slice(-PRACTICE_LIMIT);
    draw();
  });
  root.querySelector('#t-try-clear').addEventListener('click', () => {
    shots = [];
    draw();
  });
  draw();
}

/**
 * @param {HTMLElement} root
 * @param {string} param the step to show, from 1; anything else is the first
 */
export function tutorialScreen(root, param) {
  const total = TUTORIAL_STEPS.length;
  const index = Math.min(total, Math.max(1, Math.round(Number(param)) || 1)) - 1;
  const last = index === total - 1;
  // Shown once is seen: it is offered after the welcome the first time only, and is never forced.
  markTutorialSeen();

  const dots = TUTORIAL_STEPS.map((step, i) => `<span class="tutorial__dot${i === index ? ' is-now' : i < index ? ' is-done' : ''}"></span>`).join('');
  root.innerHTML = `
    <main class="screen tutorial">
      <header class="app-bar"><a class="back-link" href="#/">${icons.back}Home</a></header>
      <h1 class="screen-title">How it works</h1>
      <p class="tutorial__progress"><span class="tutorial__dots" aria-hidden="true">${dots}</span><span>Step ${index + 1} of ${total}</span></p>
      ${tutorialStepHtml(index)}
      <div class="actions">
        ${index > 0 ? `<a class="btn btn--secondary" href="#/tutorial/${index}">${icons.back}Back</a>` : '<span></span>'}
        ${last ? `<a class="btn btn--primary" href="#/session">${icons.play}Start session</a>` : `<a class="btn btn--primary" href="#/tutorial/${index + 2}">Next${icons.forward}</a>`}
      </div>
    </main>`;

  mountPractice(root);

  // The arrow keys turn the page, for anyone reading this at a keyboard.
  const onKey = (event) => {
    if (event.target instanceof HTMLElement && event.target.matches('input, select, textarea')) return;
    if (event.key === 'ArrowRight' && !last) navigate(`#/tutorial/${index + 2}`);
    if (event.key === 'ArrowLeft' && index > 0) navigate(`#/tutorial/${index}`);
  };
  document.addEventListener('keydown', onKey);
  return () => document.removeEventListener('keydown', onKey);
}
