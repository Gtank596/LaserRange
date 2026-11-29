import { icons } from '../../ui/icons.js';
import { attachBuildFooter, buildFooterHtml } from '../build.js';
import { DETECTION_CHOICES, resetDetection, setSourceChoice, sourceChoice, unusualDetection } from '../detectionOptions.js';
import { appState } from '../state.js';

// Dev settings: the tools used to build and test the app, kept off the
// dashboard. Nothing here is needed to run a session.
//
// The detection settings a session runs with are set here, not on the session
// screen. They are kept in memory only, so closing the app puts them back to
// the everyday ones (see app/detectionOptions.js).

const optionsHtml = (choices, chosen) => choices.map((choice) => `<option value="${choice.value}"${choice.value === chosen ? ' selected' : ''}>${choice.label}</option>`).join('');

export function devScreen(root) {
  const options = appState.sessionOptions;
  root.innerHTML = `
    <main class="screen">
      <header class="app-bar"><a class="back-link" href="#/">${icons.back}Home</a></header>
      <h1 class="screen-title">Dev settings</h1>
      <p class="lede">Tools for building and testing the app. Nothing here is needed to run a session.</p>

      <a class="row-link" href="#/camera">
        ${icons.camera}
        <span class="row-link__text">Camera check<small>Measure real frame timing on this device</small></span>
        ${icons.forward}
      </a>

      <a class="row-link" href="#/lab">
        ${icons.pulse}
        <span class="row-link__text">Detection lab<small>Try flash detection and read its measurements</small></span>
        ${icons.forward}
      </a>

      <a class="row-link" href="#/card">
        ${icons.gift}
        <span class="row-link__text">Gift card<small>A card to print, with the code that opens the app</small></span>
        ${icons.forward}
      </a>

      <section class="card" aria-labelledby="dev-detect-title">
        <div class="card__head"><h2 class="card__title" id="dev-detect-title">Detection settings</h2></div>
        <div class="controls">
          <div class="field">
            <label for="dev-source">Source</label>
            <select id="dev-source">${optionsHtml(DETECTION_CHOICES.source, sourceChoice(options))}</select>
          </div>
          <div class="field">
            <label for="dev-sensitivity">Sensitivity</label>
            <select id="dev-sensitivity">${optionsHtml(DETECTION_CHOICES.redDelta, options.redDelta)}</select>
          </div>
          <div class="field">
            <label for="dev-dot">Dot size limit</label>
            <select id="dev-dot">${optionsHtml(DETECTION_CHOICES.dotLimit, options.dotLimit)}</select>
          </div>
          <div class="field">
            <label for="dev-target-mode">Target</label>
            <select id="dev-target-mode">${optionsHtml(DETECTION_CHOICES.targetMode, options.targetMode)}</select>
          </div>
        </div>
        <p class="banner" id="dev-detect-status" role="status" aria-live="polite" style="margin-top:12px"></p>
        <button class="link-button" id="dev-detect-reset" type="button" style="margin-top:8px" hidden>Back to the everyday settings</button>
        <p class="fine-print" style="margin-top:12px">The next session uses these. They last until the app is closed, then go back to the everyday ones. “Large” and “No target” are for testing with a bare LED. The test pattern draws its own flashes and is saved as a simulated session.</p>
      </section>

      ${buildFooterHtml}
    </main>`;

  const $ = (selector) => root.querySelector(selector);

  /** Says whether a session would run as usual, and offers the way back when it would not. */
  function showDetection() {
    const unusual = unusualDetection(options);
    const status = $('#dev-detect-status');
    status.className = `banner${unusual.length ? '' : ' banner--ok'}`;
    status.innerHTML = `${unusual.length ? icons.info : icons.check}<span><strong></strong> <span></span></span>`;
    status.querySelector('strong').textContent = unusual.length ? 'Not the everyday settings.' : 'The everyday settings.';
    status.querySelector('span span').textContent = unusual.length ? `${unusual.join(' · ')}.` : 'A session runs as usual.';
    $('#dev-detect-reset').hidden = unusual.length === 0;
    $('#dev-source').value = sourceChoice(options);
    $('#dev-sensitivity').value = String(options.redDelta);
    $('#dev-dot').value = options.dotLimit;
    $('#dev-target-mode').value = options.targetMode;
  }

  $('#dev-source').addEventListener('change', (event) => {
    setSourceChoice(options, event.target.value);
    showDetection();
  });
  $('#dev-sensitivity').addEventListener('change', (event) => {
    options.redDelta = Number(event.target.value);
    showDetection();
  });
  $('#dev-dot').addEventListener('change', (event) => {
    options.dotLimit = event.target.value;
    showDetection();
  });
  $('#dev-target-mode').addEventListener('change', (event) => {
    options.targetMode = event.target.value;
    showDetection();
  });
  $('#dev-detect-reset').addEventListener('click', () => {
    resetDetection(options);
    showDetection();
    $('#dev-source').focus();
  });

  showDetection();
  attachBuildFooter(root);
}
