import { buildRoiMask, createMapper } from '../../calibration/calibration.js';
import { findTargetFrames, readCornerMarks } from '../../calibration/findSquare.js';
import { barIsUsual, loadPrintScale } from '../../calibration/printScale.js';
import { calibrationFits } from '../../calibration/store.js';
import { createTargetLock } from '../../calibration/targetLock.js';
import { getTarget, markOptions, nearestShape, pickSheet, saveTargetId } from '../../calibration/targets.js';
import { chooseView, fromView, toView, viewParams, WHOLE_VIEW } from '../../calibration/view.js';
import { startFrameLoop } from '../../camera/frameLoop.js';
import { createFrameGrabber } from '../../camera/frameSampler.js';
import { startVideoSession } from '../../camera/videoSession.js';
import { confidenceWord, DEFAULT_DETECTION_PARAMS, DOT_LIMITS } from '../../detection/params.js';
import { createFlashPipeline } from '../../detection/pipeline.js';
import { callables, callAfter, callBanner, cleanGame, describeJudged, firstCall, gameLabel, GOAL_ZONES, goalMarkLabel, isOver, isStateful, judgeHit, loadGame, saveGame, spokenLine } from '../../games/games.js';
import { canShoot, cleanPlayers, hasEnd, HITS_EACH_CHOICES, matchAfterHit, matchRules, matchSetup, newMatch, passTurn, playerHeadline, savePlayers, TURN_CHOICES, turnLeft, turnLine } from '../../games/match.js';
import { createSessionClock } from '../../sessions/clock.js';
import { newSessionId, summarizeSession } from '../../sessions/metrics.js';
import { DISTANCE_CHOICES, formatDistance, saveDistance } from '../../sessions/distance.js';
import { bestFor, newBests } from '../../sessions/records.js';
import { createSkipCounter } from '../../sessions/skips.js';
import { getSessionStore } from '../../sessions/store.js';
import { icons } from '../../ui/icons.js';
import { attachSessionCharts } from '../../ui/sessionCharts.js';
import { formatClock, sessionSummaryHtml, targetPoints } from '../../ui/sessionView.js';
import { mountGamePicker } from '../../ui/gamePicker.js';
import { mountTargetPicker } from '../../ui/targetPicker.js';
import { targetLegend, targetOverlaySvg } from '../../ui/targetOverlay.js';
import { BUILD_ID } from '../build.js';
import { unusualDetection } from '../detectionOptions.js';
import { appState } from '../state.js';
import { createVoice } from '../voice.js';
import { keepAwake } from '../wakeLock.js';

// A live session: find the printed target, watch the video, count each flash
// once, place it on the target and score it, and save the result on this
// device when the session ends.
//
// Finding the target is part of starting. The app looks for the target's black
// border for a few seconds; when it has seen it in the same place twice
// running, it lines itself up and starts counting. That way a session is
// always lined up for where the phone and the target are now. If the target
// cannot be found, the choice is to try again or to count hits without scores.
//
// Several sheets can be on the wall at once. The app finds every frame in the
// picture, reads the marks in each one's corners to tell which target it is,
// and uses the sheet of the target chosen on this screen. Everything outside
// that sheet is ignored for the rest of the session. When the chosen sheet is
// small in the picture, only the part of the picture around it is analysed, so
// it keeps its detail (calibration/view.js).

const WORKING_WIDTH = 320;
/** Widest picture the target finder looks at (see the calibrate screen). */
const FIND_WIDTH = 960;
const FIND_EVERY_MS = 350;
/** How long a session looks for the target before saying it cannot find it. */
const FIND_FOR_MS = 5000;

const NOT_FOUND = {
  nothing: 'Nothing in the picture looks like the target’s black border. Keep the whole border in view and move closer if the target looks small.',
  unclear: 'Something like a border is in the picture, but it does not match the printed one. Check that nothing covers or shades the border and that white paper shows all round it.',
  shape: 'A target is in the picture, but it is not the shape of the one chosen. Go back and choose the target that is on the wall.',
};

/** Why the chosen target's sheet could not be picked out, when sheets were found. */
function notChosen(reason, target, seen) {
  if (reason === 'unmarked') {
    return {
      title: `The app cannot tell which sheet is the ${target.name}.`,
      detail: 'More than one sheet in the picture has no marks in its corners. Print the sheet again (new prints carry the marks), or take the other unmarked sheets down.',
    };
  }
  const names = seen.map((id) => getTarget(id).name);
  return {
    title: `The ${target.name} sheet is not in the picture.`,
    detail: names.length
      ? `The app can see: ${names.join(', ')}. Choose one of those under Target, or put the ${target.name} sheet where the camera sees all of it.`
      : `A sheet is in the picture, but the app does not take it for the ${target.name}. Choose the target that is on the wall, or print the sheet again so it carries its corner marks.`,
  };
}
const UI_REFRESH_MS = 250;
const PREVIEW_MARKERS = 8;
/** How long a "not counting" state stays on screen after the frame that caused it. */
const SCENE_HOLD_MS = 700;
/** The test pattern's flashes: one about every 1.2 s, 50 ms long. */
const TEST_PATTERN = { flashEveryMs: 1200, flashMs: 50, flashIntensity: 1 };

// What the detector is doing, in words. Shape (the icon) and text carry the
// state; colour only adds to it.
const SCENE = {
  ok: { ok: true, text: 'Watching for shots' },
  warming: { ok: false, text: 'Starting: nothing is counted for 2 seconds' },
  paused: { ok: false, text: 'Paused: nothing is being counted' },
  motion: { ok: false, text: 'Movement in view: not counting' },
  large: { ok: false, text: 'Something lit is too big to be a shot' },
  unstable: { ok: false, text: 'The picture changed: settling' },
  adapting: { ok: false, text: 'The picture changed: settling' },
  faint: { ok: false, text: 'Saw a flash too faint to count' },
};

/** With the picture of the target shown, no frame from the camera for this long means the camera has stopped. */
const CAMERA_STALL_MS = 2000;

/** How many flashes too faint to count are saved with a session in full. All of them are counted. */
const FAINT_KEPT = 60;
/** The same for the times something was seen and refused. */
const REFUSED_KEPT = 60;

const round = (value, digits = 4) => Math.round(value * 10 ** digits) / 10 ** digits;

export function sessionScreen(root) {
  const options = appState.sessionOptions;
  // The target may have been changed on the print screen since: play the game that belongs to it.
  options.game = loadGame(undefined, getTarget(options.targetId));
  root.innerHTML = `
    <main class="screen">
      <header class="app-bar"><a class="back-link" href="#/">${icons.back}Home</a></header>
      <div class="title-row">
        <h1 class="screen-title">Session</h1>
        <div class="title-row__actions" id="s-running" hidden>
          <button class="icon-btn" id="s-pause" type="button"></button>
          <button class="icon-btn icon-btn--stop" id="s-stop" type="button" aria-label="End session" title="End session">${icons.stop}</button>
        </div>
      </div>
      <p class="banner" id="s-status" role="status" aria-live="polite"></p>

      <div class="stack" id="s-setup">
        <section class="card" aria-labelledby="s-targets-title">
          <div class="card__head"><h2 class="card__title" id="s-targets-title">Target</h2></div>
          <div class="stack" id="s-targets"></div>
        </section>

        <section class="card" aria-labelledby="s-game-title">
          <div class="card__head"><h2 class="card__title" id="s-game-title">Game</h2><button class="quick-start" id="s-quick" type="button" aria-label="Start session now" title="Start session now">${icons.play}</button></div>
          <div class="distance-row" id="s-distance-row">
            <label for="s-distance">Distance <small>from you to the target</small></label>
            <select id="s-distance"></select>
          </div>
          <p class="fine-print field-need" id="s-distance-need" hidden>${icons.alert}<span>Choose how far away you are, then start.</span></p>
          <div class="stack" id="s-game"></div>
        </section>

        <section class="card" aria-labelledby="s-players-title">
          <div class="card__head"><h2 class="card__title" id="s-players-title">Players</h2></div>
          <div class="stack" id="s-players"></div>
        </section>

        <section class="card" aria-labelledby="s-ready-title">
          <div class="card__head"><h2 class="card__title" id="s-ready-title">Before you start</h2></div>
          <ul class="checklist">
            <li id="s-cal"></li>
            <li>${icons.circle}<span>Prop the phone so it cannot move <small>The app lines itself up on the target when the session starts. If the phone or the target moves after that, end the session and start a new one.</small></span></li>
            <li>${icons.circle}<span>Keep this screen open <small>Locking the phone or switching apps ends the session.</small></span></li>
          </ul>
        </section>

        <button class="btn btn--primary btn--block" id="s-start" type="button">${icons.play}Start session</button>
        <p class="fine-print">LaserRange only watches a target for flashes of light. It cannot tell whether a firearm is unloaded or safe. That check is always yours.</p>
      </div>

      <div class="stack" id="s-live" hidden>
        <div class="stack" id="s-counting">
        <section class="stats" aria-label="Session so far">
          <div class="stat" id="s-hits-tile"><span class="stat__value" id="s-hits">0</span><span class="stat__label" id="s-hits-label">Hits</span><span class="stat__note" id="s-misses" hidden></span></div>
          <div class="stat"><span class="stat__value" id="s-score">–</span><span class="stat__label" id="s-score-label">Score</span></div>
          <div class="stat"><span class="stat__value" id="s-time">0:00</span><span class="stat__label">Time</span></div>
        </section>
        <section class="match" id="s-match" hidden aria-label="The two players">
          <div class="match__players" id="s-match-board"></div>
          <div class="match__turn"><span id="s-match-turn" aria-live="polite"></span><button class="btn btn--secondary" id="s-pass" type="button"></button></div>
        </section>
        <div class="call" id="s-call" hidden aria-live="assertive">
          <span class="call__label" id="s-call-label">Hit</span>
          <strong class="call__name" id="s-call-name"></strong>
        </div>
        <p class="goal-line" id="s-goal" hidden></p>
        <p class="scene" id="s-scene"></p>
        <p class="last-hit" id="s-last" aria-live="polite">No shots yet.</p>
        </div>
        <section class="card" aria-labelledby="s-view-title">
          <div class="card__head">
            <span class="card__lead"><h2 class="card__title" id="s-view-title">Camera</h2><button class="icon-btn icon-btn--small" id="s-view-switch" type="button" hidden></button></span>
            <span class="tag" id="s-target-tag" hidden>Simulated</span><span class="tag tag--game" id="s-game-tag" hidden></span>
          </div>
          <div class="view view--camera" id="s-view">
            <div class="preview preview--fit" id="s-preview">
              <video id="s-video" playsinline muted autoplay aria-label="Camera view"></video>
              <canvas class="preview__overlay" id="s-overlay" aria-hidden="true"></canvas>
            </div>
            <div class="view__picture" id="s-picture" hidden>
              <div id="s-target"></div>
              <div id="s-legend"></div>
            </div>
          </div>
        </section>
        <p class="fine-print" id="s-awake" hidden></p>
        <div class="stack" id="s-find-failed" hidden>
          <div class="actions">
            <button class="btn btn--primary" id="s-find-again" type="button">${icons.target}Try again</button>
            <button class="btn btn--secondary" id="s-find-skip" type="button">Count only</button>
          </div>
          <button class="btn btn--secondary btn--block" id="s-find-saved" type="button" hidden>Use the corners placed by hand</button>
          <p class="fine-print">“Count only” counts every shot but cannot say where on the target it landed. If the app keeps missing the target, you can <a href="#/calibrate">place its corners by hand</a>.</p>
        </div>
        <button class="btn btn--secondary btn--block" id="s-find-cancel" type="button" hidden>Cancel</button>
      </div>

      <div class="stack" id="s-results" hidden>
        <div class="stack" id="s-summary"></div>
      </div>
    </main>`;

  const $ = (selector) => root.querySelector(selector);
  const video = /** @type {HTMLVideoElement} */ ($('#s-video'));
  const overlay = /** @type {HTMLCanvasElement} */ ($('#s-overlay'));
  const statusEl = $('#s-status');
  const sections = { setup: $('#s-setup'), live: $('#s-live'), results: $('#s-results') };

  let disposed = false;
  let starting = false;
  /** @type {null | Record<string, any>} the camera is open and the target is being looked for */
  let finding = null;
  /** @type {null | Record<string, any>} the running session */
  let live = null;
  /** @type {null | import('../../sessions/metrics.js').SessionRecord} the session just finished */
  let finished = null;
  /** The records the session just finished set (sessions/records.js). */
  let finishedBests = [];
  /** The sessions saved on this device, for personal bests. Read once; a session finished here is added by hand. */
  let saved = [];

  /**
   * The buttons on a result, which sit between the hit map and the details:
   * New session, History, and a square one to delete the session. Deleting
   * asks first, in a box of its own under the buttons.
   * @param {{ saved: boolean, retry: boolean }} state saved: there is something to delete. retry: saving failed
   */
  const resultActionsHtml = ({ saved, retry }) => `
    <div class="result-actions">
      <button class="btn btn--primary" id="s-again" type="button">${icons.play}New session</button>
      <a class="btn btn--secondary" href="#/history">${icons.clock}History</a>
      <button class="icon-btn icon-btn--stop" id="s-delete" type="button" aria-label="Delete this session" title="Delete this session" aria-expanded="false" aria-controls="s-delete-confirm"${saved ? '' : ' hidden'}>${icons.trash}</button>
    </div>
    <div class="confirm" id="s-delete-confirm" role="group" aria-label="Delete this session?" hidden>
      <p><strong>Delete this session for good?</strong> It cannot be brought back.</p>
      <div class="actions">
        <button class="btn btn--stop" id="s-delete-yes" type="button">${icons.trash}Delete</button>
        <button class="btn btn--secondary" id="s-delete-no" type="button">Keep it</button>
      </div>
    </div>
    ${retry ? '<button class="btn btn--secondary btn--block" id="s-retry" type="button">Try saving again</button>' : ''}`;

  function show(name) {
    for (const [key, element] of Object.entries(sections)) element.hidden = key !== name;
    // Pause and End sit beside the title: they are only there while a session is counting.
    if (name !== 'live') $('#s-running').hidden = true;
  }

  // --- the picture of the target, or the camera ----------------------------
  //
  // While a session counts, one card shows either a picture of the target with
  // the hits on it (the usual view) or what the camera sees. A button beside
  // the card's heading switches between them.
  //
  // In the picture view the camera's video is still on the page, the same size,
  // underneath the picture. It is not taken off the page or made invisible:
  // frames are taken from that video as the browser presents them
  // (camera/frameLoop.js), and a browser may stop presenting a video it is not
  // drawing.
  // UNVERIFIED on the iPhone: that a video covered like this keeps giving
  // frames. If it does not, the session notices (see renderLive) and goes back
  // to the camera view by itself.

  /** @type {'picture' | 'camera'} */
  let viewMode = 'camera';

  function setView(mode) {
    viewMode = mode;
    const picture = mode === 'picture';
    $('#s-view').className = `view view--${mode}`;
    $('#s-picture').hidden = !picture;
    $('#s-view-title').textContent = picture ? 'Target' : 'Camera';
    const button = $('#s-view-switch');
    const label = picture ? 'Show the camera' : 'Show the target';
    button.innerHTML = picture ? icons.camera : icons.target;
    button.setAttribute('aria-label', label);
    button.title = label;
    if (live) drawOverlay();
  }

  function setStatus(kind, title, detail = '') {
    statusEl.hidden = false;
    const icon = kind === 'ok' ? icons.check : kind === 'error' ? icons.alert : icons.info;
    statusEl.className = `banner${kind === 'ok' ? ' banner--ok' : kind === 'error' ? ' banner--error' : ''}`;
    statusEl.innerHTML = `${icon}<span><strong></strong> <span></span></span>`;
    statusEl.querySelector('strong').textContent = title;
    statusEl.querySelector('span span').textContent = detail;
  }

  // --- setup ---------------------------------------------------------------

  // Speaks the calls in Called shot (see app/voice.js).
  const voice = createVoice();

  // The game is chosen here and remembered on the device for next time.
  mountTargetPicker($('#s-targets'), {
    targetId: options.targetId,
    onChange: (targetId) => {
      options.targetId = targetId;
      saveTargetId(targetId);
      // Each target has a game of its own: the one it was last played with, or its ordinary one.
      options.game = loadGame(undefined, getTarget(targetId));
      renderSetup();
    },
  });
  const picker = mountGamePicker($('#s-game'), {
    game: options.game,
    target: getTarget(options.targetId),
    enabled: options.targetMode !== 'none',
    onChange: (game) => {
      options.game = game;
      saveGame(game, undefined, getTarget(options.targetId));
      // The match is decided differently in a game with an end.
      renderPlayers();
    },
    // The best at the distance chosen: three yards and ten are not the same feat.
    best: (target, game) => bestFor(saved, target.id, game.id, options.distanceYd),
  });
  getSessionStore()
    .then((store) => store.list())
    .then((list) => {
      if (disposed) return;
      saved = list;
      picker.refresh();
    })
    .catch(() => {
      // Without the saved sessions there are no bests to show; everything else works.
    });

  // The distance: chosen once, remembered, and asked for before a session can start (sessions/distance.js).
  // It sits at the top of the Game card, where it is seen on the way to the games and beside the best it decides.
  // The list is filled here and never drawn again: a list that has just been used is left alone.
  // Until one is chosen the list is outlined, and says "Choose…".
  const markDistance = () => $('#s-distance-row').classList.toggle('is-unset', options.distanceYd === null);
  markDistance();
  {
    const chosen = options.distanceYd;
    // A distance remembered from before that is not on the list is still offered, as itself.
    const yards = DISTANCE_CHOICES.includes(chosen) || chosen === null ? DISTANCE_CHOICES : [...DISTANCE_CHOICES, chosen].sort((a, b) => a - b);
    $('#s-distance').innerHTML = `<option value=""${chosen === null ? ' selected' : ''}>Choose…</option>${yards.map((value) => `<option value="${value}"${value === chosen ? ' selected' : ''}>${formatDistance(value)}</option>`).join('')}`;
  }
  $('#s-distance').addEventListener('change', (event) => {
    const yards = event.target.value === '' ? null : Number(event.target.value);
    options.distanceYd = yards;
    if (yards !== null) saveDistance(yards);
    $('#s-distance-need').hidden = true;
    markDistance();
    // The best so far is the best at this distance.
    picker.refresh();
  });

  /** How a match will be decided, as the players are set now, for the line under the Players card's settings. */
  function playersRules() {
    if (options.targetMode === 'none') return 'Two players need the target. Target is set to “No target: count only” in Dev settings, so shots will only be counted.';
    const game = cleanGame(options.game, getTarget(options.targetId));
    return `${matchRules(options.players, game)} A turn counts the shots the app sees. A shot that misses the sheet altogether cannot be counted, so the session screen has a Pass button to hand over by hand.`;
  }

  /** The Players card: one player or two, and for two, their names and how they take turns. */
  function renderPlayers() {
    const players = options.players;
    const two = players.count === 2;
    const game = cleanGame(options.game, getTarget(options.targetId));
    const choice = (count, label) => {
      const on = players.count === count;
      return `<button class="btn ${on ? 'btn--primary' : 'btn--secondary'}" type="button" role="radio" aria-checked="${on}" data-count="${count}">${on ? icons.check : ''}${label}</button>`;
    };
    const option = (value, label, chosen) => `<option value="${value}"${value === chosen ? ' selected' : ''}>${label}</option>`;
    const settings = !two
      ? ''
      : `
      <div class="controls">
        <div class="field"><label for="s-name-0">Goes first</label><input id="s-name-0" data-name="0" type="text" maxlength="14" autocomplete="off" value="${players.names[0]}" /></div>
        <div class="field"><label for="s-name-1">Goes second</label><input id="s-name-1" data-name="1" type="text" maxlength="14" autocomplete="off" value="${players.names[1]}" /></div>
        <div class="field"><label for="s-turn">A turn is</label><select id="s-turn">${TURN_CHOICES.map((turn) => option(turn, turn === 'all' ? 'The whole go' : `${turn} shots`, players.turn)).join('')}</select></div>
        ${hasEnd(game) ? '' : `<div class="field"><label for="s-each">Shots each</label><select id="s-each">${HITS_EACH_CHOICES.map((count) => option(count, `${count} shots`, players.hitsEach)).join('')}</select></div>`}
      </div>
      <label class="toggle"><input type="checkbox" id="s-turn-voice"${players.voice ? ' checked' : ''} /><span>Say whose turn it is out loud</span></label>
      <p class="fine-print" id="s-players-rules">${playersRules()}</p>`;
    $('#s-players').innerHTML = `<div class="actions" role="radiogroup" aria-label="How many players">${choice(1, 'One player')}${choice(2, 'Two players')}</div>${settings}`;
  }

  /** Takes a change to the players, remembers it, and draws the card again unless told not to (while a name is being typed). */
  function setPlayers(change, redraw = true) {
    options.players = cleanPlayers({ ...options.players, ...change });
    savePlayers(options.players);
    if (redraw) renderPlayers();
  }

  $('#s-players').addEventListener('click', (event) => {
    const button = /** @type {Element} */ (event.target).closest('[data-count]');
    if (!button) return;
    const count = Number(button.getAttribute('data-count'));
    if (count !== options.players.count) setPlayers({ count });
    $(`#s-players [data-count="${count}"]`)?.focus();
  });
  $('#s-players').addEventListener('input', (event) => {
    const input = /** @type {HTMLInputElement} */ (event.target);
    if (!input.matches?.('[data-name]')) return;
    const names = [...options.players.names];
    names[Number(input.getAttribute('data-name'))] = input.value;
    setPlayers({ names }, false);
  });
  $('#s-players').addEventListener('change', (event) => {
    const el = /** @type {HTMLInputElement | HTMLSelectElement} */ (event.target);
    // A list that has just been used is left as it is: drawing it again, or giving it the focus, makes the
    // iPhone open its picker a second time. Only the words under the settings change.
    if (el.id === 's-turn') setPlayers({ turn: el.value === 'all' ? 'all' : Number(el.value) }, false);
    else if (el.id === 's-each') setPlayers({ hitsEach: Number(el.value) }, false);
    else if (el.id === 's-turn-voice') setPlayers({ voice: /** @type {HTMLInputElement} */ (el).checked }, false);
    // A name left empty goes back to "Player 1".
    else if (el.matches?.('[data-name]')) return renderPlayers();
    const rules = $('#s-players-rules');
    if (rules) rules.textContent = playersRules();
  });

  function renderSetup() {
    const target = getTarget(options.targetId);
    picker.set(options.game, options.targetMode !== 'none', target);
    renderPlayers();
    const placed = appState.calibration;
    const item = $('#s-cal');
    item.className = '';
    if (options.targetMode === 'none') {
      item.innerHTML = `${icons.circle}<span>No target: shots are counted, not scored <small>Chosen in <a href="#/dev">Dev settings</a>.</small></span>`;
    } else if (options.targetMode === 'saved') {
      item.innerHTML =
        placed && placed.source === options.source
          ? `${icons.circle}<span>Using the corners placed by hand <small>Saved ${new Date(placed.savedAt).toLocaleString()}. If the phone or the target has moved since, <a href="#/calibrate">place them again</a>, or set Target back to “Find it automatically” in <a href="#/dev">Dev settings</a>.</small></span>`
          : `${icons.circle}<span>No corners have been placed by hand${placed ? ' for this source' : ''} <small><a href="#/calibrate">Place them</a>, or set Target back to “Find it automatically” in <a href="#/dev">Dev settings</a>.</small></span>`;
    } else {
      item.innerHTML = `${icons.circle}<span>Put the whole printed target in the picture <small>When you start, the app finds the target by its black border and lines itself up. Other sheets can stay on the wall beside it: the app picks out the one chosen above by the marks in its corners. If it cannot find it, you can still count shots without scores.</small></span>`;
    }
    // Nothing is said when a session will run as usual. Only a setup changed in Dev settings is worth a line here.
    const unusual = unusualDetection(options);
    if (unusual.length) {
      setStatus('info', 'Not the everyday settings.', `${unusual.join(' · ')}.${options.source === 'synthetic' ? ' This will be a simulated session.' : ''} `);
      statusEl.querySelector('span span').insertAdjacentHTML('beforeend', '<a href="#/dev">Dev settings</a>');
    } else {
      statusEl.hidden = true;
    }
  }

  // --- finding the target --------------------------------------------------

  /** Which parts of the live view show: while looking, after failing to find, and while counting. */
  function setPhase(phase) {
    $('#s-counting').hidden = phase !== 'counting';
    $('#s-running').hidden = phase !== 'counting';
    $('#s-find-failed').hidden = phase !== 'failed';
    $('#s-find-cancel').hidden = phase === 'counting';
  }

  /** Outlines the square where the latest look found it. */
  function drawFinding() {
    const dpr = window.devicePixelRatio || 1;
    const w = overlay.clientWidth;
    const h = overlay.clientHeight;
    if (!w || !h) return;
    if (overlay.width !== Math.round(w * dpr) || overlay.height !== Math.round(h * dpr)) {
      overlay.width = Math.round(w * dpr);
      overlay.height = Math.round(h * dpr);
    }
    const ctx = overlay.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!finding) return;
    const outline = (corners) => {
      ctx.beginPath();
      corners.forEach((corner, i) => (i === 0 ? ctx.moveTo(corner.x * w, corner.y * h) : ctx.lineTo(corner.x * w, corner.y * h)));
      ctx.closePath();
      ctx.stroke();
    };
    // Other sheets in view: a thin dashed outline, to show they were seen and set aside.
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(181, 201, 210, 0.8)';
    ctx.setLineDash([5, 5]);
    for (const corners of finding.others ?? []) outline(corners);
    ctx.setLineDash([]);
    if (!finding.corners) return;
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#63d4af';
    outline(finding.corners);
  }

  /** Looks for the target every few hundred milliseconds until it holds still, or time runs out. */
  function lookForTarget() {
    if (!finding) return;
    window.clearTimeout(finding.timer);
    setPhase('finding');
    setStatus('info', 'Looking for the target…', 'Keep the whole printed target, with its black border, in the picture.');
    const lock = createTargetLock();
    const until = performance.now() + FIND_FOR_MS;
    const chosen = getTarget(finding.targetId);
    let reason = 'nothing';
    let seen = [];
    const look = () => {
      if (!finding) return;
      const image = finding.grabber.grab(video);
      let result = { found: false, reason: 'nothing' };
      finding.others = [];
      if (image) {
        // Every frame in the picture, each with the marks in its corners.
        const scan = findTargetFrames(image.data, image.width, image.height);
        const sheets = scan.frames.map((frame) => ({
          ...frame,
          marks: readCornerMarks(image.data, image.width, image.height, frame.corners, markOptions(nearestShape(frame.aspect).targets[0])),
        }));
        const pick = sheets.length ? pickSheet(sheets, chosen.id) : null;
        if (pick?.sheet) {
          result = { found: true, corners: pick.sheet.corners, key: chosen.id };
          finding.others = sheets.filter((sheet) => sheet !== pick.sheet).map((sheet) => sheet.corners);
        } else {
          result = { found: false, reason: pick ? pick.reason : scan.reason };
          if (pick) {
            seen = pick.seen;
            finding.others = sheets.map((sheet) => sheet.corners);
          }
        }
      }
      const state = lock.offer(result);
      finding.corners = state.corners;
      if (!result.found) reason = result.reason;
      drawFinding();
      if (state.locked) return begin({ corners: state.corners, by: 'found', sheetsInView: finding.others.length + 1 });
      if (performance.now() > until) {
        if (reason === 'absent' || reason === 'unmarked') {
          const why = notChosen(reason, chosen, seen);
          return showNotFound(why.title, why.detail);
        }
        return showNotFound('Could not find the target.', NOT_FOUND[reason] ?? NOT_FOUND.nothing);
      }
      finding.timer = window.setTimeout(look, FIND_EVERY_MS);
    };
    finding.timer = window.setTimeout(look, FIND_EVERY_MS);
  }

  function showNotFound(title, detail) {
    if (!finding) return;
    finding.corners = null;
    drawFinding();
    setPhase('failed');
    $('#s-find-saved').hidden = !(calibrationFits(appState.calibration, finding.source, video) && getTarget(appState.calibration.targetId).id === finding.targetId);
    setStatus('error', title, detail);
  }

  /** Stops looking and closes the camera without starting a session. */
  function cancelFinding(reason) {
    if (!finding) return;
    window.clearTimeout(finding.timer);
    finding.video.stop();
    finding = null;
    if (reason === 'unmount') return;
    show('setup');
    renderSetup();
    if (reason === 'hidden') setStatus('info', 'Stopped.', 'The app went to the background before the session began.');
    if (reason === 'ended') setStatus('error', 'The camera was stopped by the system.', 'Start again to continue.');
  }

  // --- running -------------------------------------------------------------

  /** Opens the camera, then finds the target (or not, as the settings say) and begins counting. */
  async function start() {
    if (live || finding || starting) return;
    // A session with the camera needs to know how far away the person is. The test pattern has no one standing anywhere.
    if (options.source !== 'synthetic' && !options.distanceYd) {
      $('#s-distance-need').hidden = false;
      $('#s-distance-row').scrollIntoView({ block: 'center' });
      return;
    }
    // A browser only lets a page speak if it first does so from a tap. This is that tap.
    const chosen = cleanGame(options.game, getTarget(options.targetId));
    // Two players, when there is a target to score them on (games/match.js).
    const setup = options.targetMode === 'none' ? null : matchSetup(options.players);
    const players = setup ? { ...setup, voice: options.players.voice } : null;
    if ((isStateful(chosen) && chosen.voice) || players?.voice) voice.prime();
    starting = true;
    finished = null;
    show('live');
    setPhase('finding');
    setStatus('info', 'Starting…', options.source === 'synthetic' ? '' : 'Your browser may ask for permission to use the camera.');

    const { source, redDelta, dotLimit, targetMode, game, targetId } = options;
    // How far away the person said they are, for a session with the camera.
    const distanceYd = source === 'synthetic' ? null : options.distanceYd;
    const opened = await startVideoSession(video, { source, synthetic: { ...TEST_PATTERN, targetId, wall: Boolean(options.wall) } });
    if (disposed) {
      if (opened.ok) opened.session.stop();
      return;
    }
    starting = false;
    if (!opened.ok) {
      show('setup');
      setStatus('error', opened.problem.title, opened.problem.detail);
      return;
    }

    $('#s-preview').style.setProperty('--ar', String(video.videoWidth / video.videoHeight || 4 / 3));
    // While the target is being looked for, the card shows the camera and nothing else.
    $('#s-view-switch').hidden = true;
    $('#s-target-tag').hidden = true;
    $('#s-game-tag').hidden = true;
    $('#s-awake').hidden = true;
    setView('camera');

    finding = {
      source,
      settings: { redDelta, dotLimit },
      game,
      players,
      targetId,
      distanceYd,
      video: opened.session,
      grabber: createFrameGrabber({ width: Math.min(FIND_WIDTH, video.videoWidth || FIND_WIDTH) }),
      corners: null,
      timer: 0,
    };
    opened.session.onEnded(() => (finding ? cancelFinding('ended') : finish('ended')));
    drawFinding();

    if (targetMode === 'none') return begin(null);
    if (targetMode === 'saved') {
      // Corners placed by hand belong to the target they were placed on.
      if (calibrationFits(appState.calibration, source, video) && getTarget(appState.calibration.targetId).id === targetId) {
        return begin({ corners: appState.calibration.corners, by: 'saved' });
      }
      return showNotFound('No corners placed by hand fit this camera.', 'They are only used with the source and picture size they were made with. Try again to find the target automatically, or count only.');
    }
    lookForTarget();
  }

  /**
   * Begins counting, lined up on the given corners.
   * @param {null | { corners: { x: number, y: number }[], by: 'found' | 'saved' }} target null to count without a target
   */
  function begin(target) {
    if (!finding) return;
    window.clearTimeout(finding.timer);
    const { source, settings, video: videoSession, game: chosenGame, players: chosenPlayers, targetId, distanceYd } = finding;
    const { redDelta, dotLimit } = settings;
    finding = null;
    setPhase('counting');

    const calibration = target ? { corners: target.corners.map((corner) => ({ ...corner })), targetId } : null;
    const mapper = calibration ? createMapper(calibration) : null;
    const scored = Boolean(mapper);
    // A game needs the target: without one, hits are only counted.
    const game = scored ? cleanGame(chosenGame, mapper.target) : null;
    // Called shot, 301 and Clear the stall keep track of where they have got to (games/games.js).
    const tracking = isStateful(game);
    // Two players need the target too: without one there is nothing to score them on.
    const players = scored ? chosenPlayers : null;
    const match = players ? newMatch(mapper.target, game) : null;
    $('#s-match').hidden = !match;
    $('#s-score-label').textContent = match ? 'Left this turn' : 'Score';
    $('#s-target-tag').hidden = source !== 'synthetic';
    $('#s-game-tag').hidden = !game || game.id === 'bullseye';
    $('#s-game-tag').textContent = game ? gameLabel(game, mapper.target) : '';
    $('#s-legend').innerHTML = targetLegend({ goalLabel: game ? goalMarkLabel(game, mapper.target) : null, misses: true });
    $('#s-goal').hidden = !(game && !match && ['ring', 'call', 'clear'].includes(game.id));
    $('#s-call').hidden = !tracking;
    $('#s-hits').textContent = '0';
    $('#s-last').textContent = 'No shots yet.';

    const grabber = createFrameGrabber({ width: WORKING_WIDTH });
    let pipeline = null;
    // The part of the picture analysed: all of it, or a closer view of a sheet that is small in it.
    const view = scored ? chooseView(calibration.corners) : WHOLE_VIEW;
    const closeUp = view !== WHOLE_VIEW;
    /** A detector event is in the view's own coordinates: put it back in the picture's. */
    const inPicture = (event) => {
      if (!event || !closeUp) return event;
      const at = fromView(view, event);
      return { ...event, x: at.x, y: at.y, travel: event.travel * Math.sqrt(view.w * view.h) };
    };

    live = {
      source,
      settings: { redDelta, dotLimit },
      calibration: scored ? calibration : null,
      // How the target was lined up: found by the app, or from corners placed by hand.
      calibratedBy: scored ? target.by : null,
      mapper,
      scored,
      // The game being played, as set when the session began (null without a target).
      game,
      // Called shot: the spot being called now (see games/games.js callables).
      call: null,
      // Where the game has got to: what the next hit is judged against, and saved with it (games/games.js).
      // With two players it is where the game of the player whose turn it is has got to.
      callId: null,
      // Two players: their names and how they take turns, and whose turn it is (games/match.js). Null with one.
      players,
      match,
      // How far the person shooting said they were from the target, in yards (sessions/distance.js). Null for the test pattern.
      distanceYd,
      // How big the sheet printed, from the length the bar is taken to be (calibration/printScale.js).
      printScale: scored ? loadPrintScale() : 1,
      // Whether that is the usual print size the app assumes, or one chosen on the print screen.
      printScaleBy: scored ? (barIsUsual() ? 'usual' : 'chosen') : null,
      hits: [],
      startedAt: new Date(),
      // Starts at the first analysed frame and stands still while paused. Hit
      // times and the session's length are read from it.
      clock: createSessionClock(),
      paused: false,
      // What was seen and not counted, and why (saved with the session).
      skips: createSkipCounter(),
      // Each time something was seen and refused: when, why, and where if the app knows (the first of them; skips has the counts).
      refused: [],
      // Flashes that got part of the way to counting (detection/pipeline.js): how many, and the first of them in full.
      faint: { count: 0, list: [] },
      // How bright the sheet is to the camera, read when the session ends.
      light: () => pipeline?.scene() ?? null,
      scene: 'warming',
      disturbed: null, // { kind, at } of the latest frame that was not trusted
      video: videoSession,
      wake: null,
      flush: () => inPicture(pipeline?.flush() ?? null),
      // Saved with the session when a closer view was used, and how many sheets were in the picture.
      view: closeUp ? view : null,
      sheetsInView: target?.sheetsInView ?? null,
      // Drops what the detector has learned. The next frame builds a new one,
      // which starts with its 2-second warm-up, so whatever changed in the
      // picture during a pause is taken as background and not counted.
      resetDetector: () => {
        pipeline = null;
      },
      // When the last frame came from the camera, to notice if they stop (see renderLive).
      lastFrameAt: performance.now(),
      stopLoop: startFrameLoop(video, (frame) => {
        live.lastFrameAt = performance.now();
        if (live.paused) return;
        const image = grabber.grab(video, closeUp ? view : null);
        if (!image) return;
        if (!pipeline || pipeline.width !== image.width || pipeline.height !== image.height) {
          // With a calibration, only the target area is watched: other sheets on the wall, and everything else, are ignored.
          const mask = mapper ? buildRoiMask(calibration.corners.map((corner) => toView(view, corner)), image.width, image.height) : null;
          // Limits are shares of the whole picture; in a closer view they are converted to match.
          const params = viewParams({ ...DEFAULT_DETECTION_PARAMS, redDelta, ...DOT_LIMITS[dotLimit] }, view);
          pipeline = createFlashPipeline(image.width, image.height, params, { mask });
        }
        live.clock.start(frame.now);
        const result = pipeline.process(image.data, frame.now);
        for (const reason of live.skips.note(result.status, result.event)) addRefused(reason, result, frame.now);
        live.scene = result.status;
        if (result.status !== 'ok') live.disturbed = { kind: result.status, at: frame.now };
        if (result.event?.accepted) addHit(inPicture(result.event));
        if (result.faint) addFaint(result.faint);
      }),
      timer: window.setInterval(renderLive, UI_REFRESH_MS),
    };
    if (tracking || match) advance(null);
    // With a target, the picture of it is the usual view, and the camera is one tap away. Without one there is only the camera.
    $('#s-view-switch').hidden = !scored;
    setView(scored ? 'picture' : 'camera');
    showRunning();
    renderPauseButton();
    renderLive();

    const session = live;
    keepAwake().then((wake) => {
      if (live !== session) return wake.release();
      session.wake = wake;
      // Said only when it did not work.
      $('#s-awake').hidden = wake.active;
      $('#s-awake').textContent = wake.active
        ? ''
        : 'This browser would not keep the screen awake. If the phone locks, the session ends: touch the screen now and then, or lengthen Auto-Lock in the phone’s settings.';
    });
  }

  /**
   * Moves a game that keeps track on by one hit (or sets it up, with no hit
   * yet): the next call, the points left, what is still standing. Shows it in
   * the big line, and says it.
   * @param {object | null} judged the hit just judged, or null at the start
   */
  function advance(judged) {
    const target = live.mapper.target;
    const game = live.game;
    const before = live.callId;
    const lines = [];
    let turnChanged = false;
    if (live.match) {
      const shooter = live.match.now;
      if (judged) {
        turnChanged = matchAfterHit(live.match, live.players, target, game, judged).changed;
        // What the hit did, for the player who made it. In Called shot that is their next call, which is of no
        // use to say when the turn is going to the other player.
        if (game.voice && isStateful(game) && !(game.id === 'call' && (turnChanged || live.match.over))) lines.push(spokenLine(target, game, judged, live.match.per[shooter].call));
      }
      live.callId = live.match.per[live.match.now].call;
      const newTurn = turnChanged || !judged;
      if (live.match.over) {
        const { match: result, players: parts } = summarizeSession(draftRecord());
        if (live.players.voice) lines.push(result.winner === 'draw' ? 'A draw' : result.winner === null ? 'Match over' : `${parts[result.winner].name} wins`);
      } else if (newTurn && live.players.voice) {
        lines.push(turnLine(live.match, live.players, target, game));
      } else if (newTurn && game.voice && game.id === 'call') {
        lines.push(callBanner(target, game, live.callId)?.text);
      }
    } else {
      live.callId = judged ? callAfter(target, game, before, judged) : firstCall(target, game);
      if (game.voice) lines.push(spokenLine(target, game, judged, live.callId));
    }
    showCall(before, turnChanged);
    say(lines);
  }

  /** Shows where the game has got to in the big line, with a flourish when it has changed. */
  function showCall(before, turnChanged = false) {
    const target = live.mapper.target;
    live.call = live.game.id === 'call' ? (callables(target).find((item) => item.id === live.callId) ?? null) : null;
    const banner = callBanner(target, live.game, live.callId);
    if (!banner) return;
    $('#s-call-label').textContent = banner.label;
    $('#s-call-name').textContent = banner.text;
    if (live.callId !== before || turnChanged) {
      const box = $('#s-call');
      box.classList.remove('is-new');
      void box.offsetWidth;
      box.classList.add('is-new');
    }
  }

  /** Says a few lines as one, so that a later line does not cut an earlier one off. */
  function say(lines) {
    const text = lines
      .filter(Boolean)
      .map((line) => (/[.!?]$/.test(line) ? line : `${line}.`))
      .join(' ');
    if (text) voice.say(text);
  }

  /** Two players: hands the turn to the other player by hand. */
  function pass() {
    if (!live?.match || live.paused) return;
    const before = live.callId;
    if (!passTurn(live.match, live.players, live.game).changed) return;
    live.callId = live.match.per[live.match.now].call;
    showCall(before, true);
    if (live.players.voice) say([turnLine(live.match, live.players, live.mapper.target, live.game)]);
    else if (live.game.voice && live.game.id === 'call') say([callBanner(live.mapper.target, live.game, live.callId)?.text]);
    renderLive();
  }

  /**
   * The line at the top while a session counts. A session that found its
   * target and is running as usual says nothing: the picture of the target
   * with the hits on it says it. Only what is not usual is said.
   */
  function showRunning() {
    const notes = [];
    if (live.source === 'synthetic') notes.push('Simulated session: the shots are drawn by the test pattern.');
    if (!live.scored) notes.push('No target in use: shots are counted, not scored.');
    else if (live.calibratedBy === 'saved') notes.push('Using the corners placed by hand.');
    if (live.cameraStalled) notes.push('The picture of the target is off: on this phone the camera only keeps going while it is shown.');
    if (notes.length) setStatus('info', notes[0], notes.slice(1).join(' '));
    else statusEl.hidden = true;
  }

  function renderPauseButton() {
    const button = $('#s-pause');
    const paused = Boolean(live?.paused);
    const label = paused ? 'Resume' : 'Pause';
    // Paused, the button is filled and shows a play mark: the state is carried by shape as well as colour.
    button.className = `icon-btn${paused ? ' icon-btn--on' : ''}`;
    button.innerHTML = paused ? icons.play : icons.pause;
    button.setAttribute('aria-label', label);
    button.title = label;
  }

  /** Pausing stops the counting and the clock; the camera stays open so resuming is instant. */
  function setPaused(paused) {
    if (!live || live.paused === paused) return;
    const now = performance.now();
    if (paused) {
      // A flash still being followed counts if it was a hit, as at the end of a session.
      const pending = live.flush();
      if (pending?.accepted) addHit(pending);
      live.clock.pause(now);
      live.paused = true;
      live.skips.breakRun();
      live.disturbed = null;
      live.resetDetector();
      setStatus('info', 'Session paused.', 'Nothing is counted until you resume. Locking the phone or leaving the app still ends the session.');
    } else {
      live.clock.resume(now);
      live.paused = false;
      live.scene = 'warming';
      showRunning();
    }
    renderPauseButton();
    renderLive();
  }

  /**
   * Notes one time the app saw something and refused it, for the list on the result.
   * A flash refused for its timing or for staying lit has a place, and so has something too big;
   * movement and a change of the whole picture have none.
   */
  function addRefused(reason, result, now) {
    if (live.refused.length >= REFUSED_KEPT) return;
    const spot = reason === 'persistent' || reason === 'cooldown' ? result.event : reason === 'large' ? result.largest : null;
    const entry = { tMs: Math.round(live.clock.elapsed(spot?.t ?? now)), reason };
    if (spot && Number.isFinite(spot.x) && Number.isFinite(spot.y)) {
      const at = live.view ? fromView(live.view, spot) : spot;
      entry.x = round(at.x);
      entry.y = round(at.y);
      if (live.mapper) {
        const place = live.mapper.imageToTarget(at.x, at.y);
        entry.targetX = round(place.x);
        entry.targetY = round(place.y);
      }
    }
    if (live.match) entry.player = live.match.now;
    live.refused.push(entry);
  }

  /** Notes a flash that was seen but was too faint to count. It is not a hit. */
  function addFaint(faint) {
    const at = live.view ? fromView(live.view, faint) : faint;
    live.faint.count += 1;
    // Say so on screen for a moment: whoever is aiming then knows the app saw something.
    live.disturbed = { kind: 'faint', at: performance.now() };
    if (live.faint.list.length >= FAINT_KEPT) return;
    // rise and need: how far its redness rose and how far it had to, 0-255. px: the pixel as the camera gave it
    // (red, green, blue). bg: how bright that pixel's background was.
    const entry = { tMs: Math.round(live.clock.elapsed(faint.t)), x: round(at.x), y: round(at.y), durationMs: Math.round(faint.durationMs), rise: faint.rise, need: faint.need, px: [faint.r, faint.g, faint.b], bg: faint.bg };
    if (live.mapper) {
      const place = live.mapper.imageToTarget(at.x, at.y);
      entry.targetX = round(place.x);
      entry.targetY = round(place.y);
    }
    if (live.match) entry.player = live.match.now;
    live.faint.list.push(entry);
  }

  function addHit(event) {
    const hit = {
      tMs: Math.round(live.clock.elapsed(event.t)),
      x: round(event.x),
      y: round(event.y),
      confidence: round(event.confidence, 2),
      frames: event.frames,
      durationMs: Math.round(event.durationMs),
      travel: round(event.travel),
      // Its strongest pixel as the camera gave it (red, green, blue), and how bright that pixel's background was.
      ...(event.px ? { px: [event.px.r, event.px.g, event.px.b], bg: event.px.bg } : {}),
    };
    let onGoal = false;
    let judged = null;
    if (live.mapper) {
      const place = live.mapper.imageToTarget(event.x, event.y);
      hit.targetX = round(place.x);
      hit.targetY = round(place.y);
      // Judged from the rounded position, so reading the saved hit again gives the same answer.
      judged = judgeHit({ x: hit.targetX, y: hit.targetY }, live.mapper.target, live.game, live.callId);
      // The ring it landed on, for a ring target; the zone, for a target made of zones.
      if (live.mapper.target.kind === 'zones') hit.zone = judged.zone;
      else hit.score = judged.ring;
      if (live.game.id !== 'bullseye') hit.points = judged.points;
      // Where the game had got to when it landed, so the session can be scored again later.
      if (live.callId !== null) hit.call = live.callId;
      // Two players: whose hit it was.
      if (live.match) hit.player = live.match.now;
      onGoal = GOAL_ZONES.includes(judged.zone) || judged.zone === 'out';
    }
    live.hits.push(hit);
    if (judged && (isStateful(live.game) || live.match)) {
      advance(judged);
      if (live.match ? live.match.over : isOver(live.mapper.target, live.game, live.callId)) {
        // The game, or the match, is finished: end the session, once this hit has been dealt with.
        const session = live;
        window.setTimeout(() => {
          if (live === session) finish('done');
        }, 0);
      }
    }
    if (onGoal) {
      // A hit on the chosen ring gets its own flourish.
      const goal = $('#s-goal');
      goal.classList.remove('is-pulsing');
      void goal.offsetWidth;
      goal.classList.add('is-pulsing');
    }
    // Restart the tile's pulse so two quick hits both show.
    const tile = $('#s-hits-tile');
    tile.classList.remove('is-pulsing');
    void tile.offsetWidth;
    tile.classList.add('is-pulsing');
    renderLive();
  }

  function draftRecord() {
    return {
      hits: live.hits,
      scored: live.scored,
      targetId: live.calibration?.targetId ?? null,
      printScale: live.printScale,
      game: live.game,
      ...(live.players ? { players: matchSetup(live.players) } : {}),
    };
  }

  function renderLive() {
    if (!live) return;
    // The camera has stopped giving frames while its picture was covered: show it again, and leave it shown.
    if (viewMode === 'picture' && !live.cameraStalled && performance.now() - live.lastFrameAt > CAMERA_STALL_MS) {
      live.cameraStalled = true;
      $('#s-view-switch').hidden = true;
      setView('camera');
      if (!live.paused) showRunning();
    }
    const summary = summarizeSession(draftRecord());
    // With a target, a hit is a shot on its design, and the misses are counted under it. Without one, every shot is a shot.
    $('#s-hits').textContent = String(summary.scored ? summary.onTarget : summary.hits);
    $('#s-hits-label').textContent = summary.scored ? 'Hits' : 'Shots';
    $('#s-misses').hidden = !summary.misses;
    $('#s-misses').textContent = summary.misses ? `${summary.misses} miss${summary.misses === 1 ? '' : 'es'}` : '';
    if (live.match) {
      // Two players: the middle tile counts the turn down, and the scoreboard carries the scores.
      const left = turnLeft(live.match, live.players, live.game);
      $('#s-score').textContent = left === null ? '–' : String(left);
      $('#s-match-board').innerHTML = summary.players
        .map((part, i) => {
          const headline = playerHeadline(part, summary.game);
          const now = i === live.match.now && !live.match.over;
          return `<div class="match__player${now ? ' is-now' : ''}"><span class="match__name">${now ? icons.play : ''}${part.name}</span><strong class="match__value">${headline.value}</strong><small>${headline.unit} · ${part.hits} shot${part.hits === 1 ? '' : 's'}</small></div>`;
        })
        .join('');
      const name = live.players.names[live.match.now];
      $('#s-match-turn').textContent = live.match.over ? 'The match is over' : left === null ? `${name} is up, for the whole go` : `${name} is up: ${left} shot${left === 1 ? '' : 's'} left this turn`;
      const other = 1 - live.match.now;
      const passButton = $('#s-pass');
      passButton.hidden = live.match.over || !canShoot(live.match, live.players, live.game, other);
      passButton.textContent = `Pass to ${live.players.names[other]}`;
    } else {
      $('#s-score').textContent = summary.scored ? String(summary.score) : '–';
    }
    $('#s-time').textContent = formatClock(live.clock.elapsed(performance.now()));

    // Hold a "not counting" state briefly so a single odd frame is still readable.
    const recent = live.disturbed && performance.now() - live.disturbed.at < SCENE_HOLD_MS ? live.disturbed.kind : null;
    const scene = live.paused ? SCENE.paused : (SCENE[live.scene === 'ok' && recent ? recent : live.scene] ?? SCENE.ok);
    const sceneEl = $('#s-scene');
    sceneEl.className = `scene${scene.ok ? ' scene--ok' : ''}`;
    sceneEl.innerHTML = `${scene.ok ? icons.check : icons.info}<span></span>`;
    sceneEl.querySelector('span').textContent = scene.text;

    const last = live.hits[live.hits.length - 1];
    if (last) {
      const where = live.scored
        ? describeJudged(judgeHit({ x: last.targetX, y: last.targetY }, live.mapper.target, live.game, last.call), live.game, live.mapper.target)
        : 'counted';
      const who = live.match ? ` (${live.players.names[last.player === 1 ? 1 : 0]})` : '';
      $('#s-last').textContent = `Shot ${live.hits.length}${who}: ${where} at ${formatClock(last.tMs)} · ${confidenceWord(last.confidence)} signal`;
    }
    if (summary.game?.id === 'ring') {
      $('#s-goal').innerHTML = `${icons.target}<span>${summary.goalName}: <strong>${summary.onGoal}</strong> of ${summary.hits}</span>`;
    }
    if (summary.game?.id === 'clear') {
      $('#s-goal').innerHTML = `${icons.target}<span>Knocked down: <strong>${summary.onGoal}</strong> of ${summary.onGoal + summary.left}</span>`;
    }
    if (summary.game?.id === 'call') {
      $('#s-goal').innerHTML = `${icons.target}<span>Calls hit: <strong>${summary.onGoal}</strong></span>`;
    }

    if (live.scored) {
      // With two players the picture is the one whose turn it is: their hits, and their stall.
      const { points, goalRing, goalShape, downShapes } = targetPoints(draftRecord(), live.match ? { player: live.match.now } : {});
      // In Called shot the spot being called is picked out: a ring's band, or a shape on a zone target.
      const calledRing = live.call?.ring ?? null;
      $('#s-target').innerHTML = targetOverlaySvg({
        hits: points,
        target: live.mapper.target,
        goalRing: goalRing ?? calledRing,
        callShape: live.call?.shape ?? null,
        // On a zone target, the ring Ring hunt is set to.
        goalShape,
        downShapes,
        label: `Target with ${points.length} shot${points.length === 1 ? '' : 's'} so far${goalRing ? `, ring ${goalRing} picked out` : ''}${live.call ? `, ${live.call.name} called` : ''}`,
      });
    }
    drawOverlay();
  }

  function drawOverlay() {
    const dpr = window.devicePixelRatio || 1;
    const w = overlay.clientWidth;
    const h = overlay.clientHeight;
    if (!w || !h) return;
    if (overlay.width !== Math.round(w * dpr) || overlay.height !== Math.round(h * dpr)) {
      overlay.width = Math.round(w * dpr);
      overlay.height = Math.round(h * dpr);
    }
    const ctx = overlay.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!live) return;

    if (live.calibration) {
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(99, 212, 175, 0.8)';
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      live.calibration.corners.forEach((corner, i) => (i === 0 ? ctx.moveTo(corner.x * w, corner.y * h) : ctx.lineTo(corner.x * w, corner.y * h)));
      ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const recent = live.hits.slice(-PREVIEW_MARKERS);
    recent.forEach((hit, i) => {
      const newest = i === recent.length - 1;
      ctx.strokeStyle = '#f3a65e';
      ctx.lineWidth = newest ? 3.5 : 2;
      ctx.beginPath();
      ctx.arc(hit.x * w, hit.y * h, newest ? 13 : 10, 0, Math.PI * 2);
      ctx.stroke();
    });
  }

  // --- finishing -----------------------------------------------------------

  /** @param {'user' | 'hidden' | 'ended' | 'unmount' | 'done'} reason 'done': a game with an end was finished */
  function finish(reason) {
    if (!live) return;
    const session = live;
    window.clearInterval(session.timer);
    session.stopLoop();
    // A flash still being followed when the session ends counts if it was a hit.
    const pending = session.flush();
    if (pending?.accepted) addHit(pending);
    live = null;
    const light = session.light();
    session.video.stop();
    session.wake?.release();
    // When the game was finished, its last line ("All clear!") is left to be said.
    if (reason !== 'done') voice.stop();

    const endedAt = new Date();
    const now = performance.now();
    /** @type {import('../../sessions/metrics.js').SessionRecord} */
    const record = {
      id: newSessionId(session.startedAt.getTime()),
      schema: 1,
      startedAt: session.startedAt.toISOString(),
      endedAt: endedAt.toISOString(),
      durationMs: Math.round(session.clock.elapsed(now)),
      pausedMs: Math.round(session.clock.pausedMs(now)),
      source: session.source,
      simulated: session.source === 'synthetic',
      scored: session.scored,
      targetId: session.calibration?.targetId ?? null,
      // As chosen before the session. The app does not measure it.
      ...(session.distanceYd ? { distanceYd: session.distanceYd } : {}),
      ...(session.scored ? { printScale: session.printScale, printScaleBy: session.printScaleBy, calibratedBy: session.calibratedBy, game: session.game } : {}),
      // Two players: their names and how they took turns. Each hit says whose it was (`player`).
      ...(session.players ? { players: matchSetup(session.players) } : {}),
      settings: session.settings,
      // More than one sheet was in the picture when the session lined up.
      ...(session.sheetsInView > 1 ? { sheetsInView: session.sheetsInView } : {}),
      // The part of the picture analysed, when that was not all of it (calibration/view.js).
      ...(session.view ? { view: { x: round(session.view.x), y: round(session.view.y), w: round(session.view.w), h: round(session.view.h) } } : {}),
      notCounted: session.skips.counts(),
      // Flashes seen but too faint to count, and how bright the sheet was to the camera (0-255; luma90 is about the white paper).
      // Each refusal counted in notCounted, as far as they were kept: when, why, and where if known.
      ...(session.refused.length ? { refused: session.refused } : {}),
      ...(session.faint.count ? { faint: session.faint } : {}),
      ...(light ? { light } : {}),
      // The camera stopped giving frames while the picture of the target covered it, and the camera view was put back.
      ...(session.cameraStalled ? { cameraStalled: true } : {}),
      build: BUILD_ID,
      hits: session.hits,
    };
    finished = record;
    finishedBests = newBests(record, saved);

    const why =
      reason === 'hidden'
        ? 'The session ended because the app went to the background or the phone locked. '
        : reason === 'ended'
          ? 'The session ended because the system stopped the camera. '
          : reason === 'done'
            ? 'The game was finished, so the session ended by itself. '
            : '';
    if (record.hits.length === 0) {
      if (reason !== 'unmount') showResults('info', 'Session ended.', `${why}No shots were seen, so nothing was saved.`, { saved: false });
      return;
    }
    save(record, why, reason === 'unmount');
  }

  async function save(record, why = '', silent = false) {
    try {
      const store = await getSessionStore();
      await store.save(record);
      saved = [record, ...saved.filter((item) => item.id !== record.id)];
      if (!silent && !disposed) showResults('ok', 'Session saved on this device.', why, { saved: true });
    } catch (error) {
      if (!silent && !disposed) {
        showResults('error', 'This session could not be saved.', `${why}${error?.message ?? 'The browser refused to store it.'} It is still shown below until you leave this screen.`, {
          saved: false,
          retry: true,
        });
      }
    }
  }

  function showResults(kind, title, detail, { saved, retry = false }) {
    $('#s-summary').innerHTML = sessionSummaryHtml(finished, { bests: saved ? finishedBests : [], actions: resultActionsHtml({ saved, retry }) });
    attachSessionCharts($('#s-summary'));
    show('results');
    setStatus(kind, title, detail);
    window.scrollTo(0, 0);
  }

  /** Shows or puts away the question that stands between the delete button and deleting. */
  function askDelete(asking) {
    const box = $('#s-delete-confirm');
    if (!box) return;
    box.hidden = !asking;
    $('#s-delete').setAttribute('aria-expanded', String(asking));
    if (asking) {
      box.scrollIntoView({ block: 'nearest' });
      // The safe answer has the focus: Enter by habit keeps the session.
      $('#s-delete-no').focus();
    }
  }

  /** Deletes the session just finished. Only reached by answering the question. */
  async function deleteFinished() {
    askDelete(false);
    try {
      const store = await getSessionStore();
      await store.remove(finished.id);
      saved = saved.filter((item) => item.id !== finished.id);
      $('#s-delete').hidden = true;
      setStatus('info', 'Session deleted.', 'It is still shown below until you leave this screen.');
    } catch {
      setStatus('error', 'The session could not be deleted.', 'Try again from History.');
    }
    window.scrollTo(0, 0);
  }

  const onVisibility = () => {
    if (!document.hidden) return;
    cancelFinding('hidden');
    finish('hidden');
  };

  $('#s-start').addEventListener('click', start);
  // The same thing, at the top of the Game card, for someone who has it all set already.
  $('#s-quick').addEventListener('click', start);
  $('#s-stop').addEventListener('click', () => finish('user'));
  $('#s-pause').addEventListener('click', () => setPaused(!live?.paused));
  $('#s-pass').addEventListener('click', pass);
  $('#s-view-switch').addEventListener('click', () => {
    if (live?.scored && !live.cameraStalled) setView(viewMode === 'picture' ? 'camera' : 'picture');
  });
  // The result's buttons are drawn with the result, so they are listened for from outside it.
  $('#s-results').addEventListener('click', (event) => {
    const button = /** @type {Element} */ (event.target).closest('button');
    if (!button) return;
    if (button.id === 's-again') {
      show('setup');
      renderSetup();
      window.scrollTo(0, 0);
    } else if (button.id === 's-retry') save(finished);
    else if (button.id === 's-delete') askDelete($('#s-delete-confirm').hidden);
    else if (button.id === 's-delete-no') {
      askDelete(false);
      $('#s-delete').focus();
    } else if (button.id === 's-delete-yes') deleteFinished();
  });
  $('#s-find-again').addEventListener('click', lookForTarget);
  $('#s-find-skip').addEventListener('click', () => begin(null));
  $('#s-find-saved').addEventListener('click', () => {
    if (finding && calibrationFits(appState.calibration, finding.source, video) && getTarget(appState.calibration.targetId).id === finding.targetId) {
      begin({ corners: appState.calibration.corners, by: 'saved' });
    }
  });
  $('#s-find-cancel').addEventListener('click', () => cancelFinding('user'));
  document.addEventListener('visibilitychange', onVisibility);

  renderSetup();

  return () => {
    cancelFinding('unmount');
    finish('unmount');
    disposed = true;
    document.removeEventListener('visibilitychange', onVisibility);
  };
}
