import {
  barMmFromMeasurement,
  CHECK_BAR_MM,
  clearBarMm,
  loadBarEntry,
  loadBarMm,
  MM_PER_INCH,
  saveBarMm,
} from '../../calibration/printScale.js';
import { getTarget, loadTargetId, printableTargetSvg, saveTargetId, sheetSizeMm, TARGETS } from '../../calibration/targets.js';
import { icons } from '../../ui/icons.js';
import { appState } from '../state.js';

// Printing the target, and telling the app how big it actually came out.
//
// UNVERIFIED ASSUMPTION: that a browser prints the sheet at 100%. The first
// real print came out at 95% (the 50 mm bar measured 47.5 mm). Printers and
// print dialogs shrink pages in ways a web page cannot see or prevent, so the
// sheet carries a bar to measure and this screen takes the measurement, from a
// millimetre or an inch ruler, of the bar or of one side of the square.

/** 49.2125 -> "1 15/16": the nearest thirty-second, the way an inch ruler is read. */
function inchFraction(mm) {
  const parts = Math.round((mm / MM_PER_INCH) * 32);
  const whole = Math.floor(parts / 32);
  let top = parts % 32;
  let bottom = 32;
  while (top && top % 2 === 0) {
    top /= 2;
    bottom /= 2;
  }
  return [whole || '', top ? `${top}/${bottom}` : ''].filter(Boolean).join(' ') || '0';
}

export function printScreen(root) {
  const target = getTarget(loadTargetId());
  const sheet = sheetSizeMm(target);
  const square = target.kind === 'rings';
  /** The frame's width in words: the ring target's frame is a square, so any side will do. */
  const widthName = square ? 'one side of the square' : 'the width of the frame, side to side';
  /** What can be measured, and its length when the sheet is printed at 100%. */
  const FEATURES = {
    bar: { name: 'the bar', fullSizeMm: CHECK_BAR_MM, inchExample: '1 15/16 or 1.94' },
    square: { name: widthName, fullSizeMm: target.widthMm, inchExample: `${inchFraction(target.widthMm)} or ${(target.widthMm / MM_PER_INCH).toFixed(2)}` },
  };
  const usesInches = typeof navigator !== 'undefined' && navigator.language === 'en-US';

  root.innerHTML = `
    <main class="screen print-screen">
      <div class="no-print">
        <header class="app-bar"><a class="back-link" href="#/">${icons.back}Home</a></header>
        <h1 class="screen-title">Print the target</h1>
        <div class="field">
          <label for="print-target">Target</label>
          <select id="print-target">${Object.values(TARGETS)
            .map((item) => `<option value="${item.id}"${item.id === target.id ? ' selected' : ''}>${item.name}</option>`)
            .join('')}</select>
        </div>
        <p class="lede">${target.name}: ${square ? `a ${target.widthMm} mm square with a bold black border and ${target.ringCount} rings` : `a frame ${target.widthMm} mm wide and ${target.heightMm} mm tall with a bold black border. ${target.blurb}`} It fits on Letter or A4 paper, upright. The app finds the target by its border${target.marks.includes(1) ? ', and tells this sheet from the others by the black squares in two of its corners, so several sheets can stay on the wall at once. A sheet printed before the squares were added has to be printed again for that' : ''}. The target chosen here is also the one a session looks for.</p>
        <ol class="steps">
          <li>Press Print. In the print window choose <strong>100%</strong> or <strong>Actual size</strong>, and turn off anything called “Fit to page”, “Shrink to fit” or “Fit to printable area”.</li>
          <li>Measure the printed sheet with a ruler: ${widthName}, from outer edge to outer edge of the black border (${target.widthMm} mm, ${inchFraction(target.widthMm)} in at full size), or the short line with end marks in its bottom-left corner, called the bar here (${CHECK_BAR_MM} mm, ${inchFraction(CHECK_BAR_MM)} in).</li>
          <li>Enter what you measured below. The target works at any size: ring scores do not depend on it.</li>
          <li>Mount the sheet flat, and leave the white paper around the border showing: do not trim it off. A curled or creased sheet bends the square and shifts where hits are placed.</li>
        </ol>
        <button class="btn btn--primary btn--block" id="print-button" type="button">Print</button>
        <p class="fine-print">Printing is usually easiest from a computer: open this same page there.</p>

        <section class="card" aria-labelledby="bar-title">
          <div class="card__head"><h2 class="card__title" id="bar-title">What the print measures</h2></div>
          <p class="banner" id="bar-status" role="status" aria-live="polite"></p>
          <div class="controls" style="margin-top:12px">
            <div class="field">
              <label for="bar-of">What you measured</label>
              <select id="bar-of">
                <option value="square">${square ? 'Side of square' : 'Width of frame'}</option>
                <option value="bar">The bar</option>
              </select>
            </div>
            <div class="field">
              <label for="bar-unit">Ruler</label>
              <select id="bar-unit">
                <option value="mm">Millimetres</option>
                <option value="in">Inches</option>
              </select>
            </div>
            <div class="field">
              <label for="bar-length">Length</label>
              <input id="bar-length" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" />
            </div>
            <div class="field">
              <span class="field__label">&nbsp;</span>
              <button class="btn btn--secondary" id="bar-save" type="button">Save</button>
            </div>
          </div>
          <p class="fine-print" id="bar-hint" style="margin-top:8px"></p>
          <button class="link-button" id="bar-clear" type="button" style="margin-top:8px" hidden>Clear the measurement</button>
          <p class="fine-print" style="margin-top:12px">The ${square ? 'side of the square' : 'width of the frame'} gives the closer check: it is longer, so a small misreading of the ruler matters less. Only sizes in millimetres use this (the group size of a session). It applies to sessions you run from now on, on this device. Sessions already saved keep the size they were run with.</p>
        </section>
      </div>
      <div class="sheet" style="--sheet-w:${sheet.width}mm;--sheet-h:${sheet.height}mm">${printableTargetSvg(target)}</div>
    </main>`;

  const $ = (selector) => root.querySelector(selector);
  const input = /** @type {HTMLInputElement} */ ($('#bar-length'));
  const ofSelect = /** @type {HTMLSelectElement} */ ($('#bar-of'));
  const unitSelect = /** @type {HTMLSelectElement} */ ($('#bar-unit'));
  const statusEl = $('#bar-status');

  function say(kind, title, detail) {
    statusEl.className = `banner${kind === 'ok' ? ' banner--ok' : kind === 'error' ? ' banner--error' : ''}`;
    statusEl.innerHTML = `${kind === 'ok' ? icons.check : kind === 'error' ? icons.alert : icons.info}<span><strong></strong> <span></span></span>`;
    statusEl.querySelector('strong').textContent = title;
    statusEl.querySelector('span span').textContent = detail;
  }

  /** The full-size length of what is being measured, in the chosen ruler's words. */
  function fullSizeText() {
    const mm = FEATURES[ofSelect.value].fullSizeMm;
    return unitSelect.value === 'in' ? `${inchFraction(mm)} in` : `${mm} mm`;
  }

  function showHint() {
    const inches = unitSelect.value === 'in';
    input.placeholder = inches ? inchFraction(FEATURES[ofSelect.value].fullSizeMm) : String(FEATURES[ofSelect.value].fullSizeMm);
    input.inputMode = inches ? 'text' : 'decimal';
    $('#bar-hint').textContent = `At full size ${FEATURES[ofSelect.value].name} is ${fullSizeText()}.${inches ? ` Fractions are fine: write ${FEATURES[ofSelect.value].inchExample}.` : ''}`;
  }

  function showSaved() {
    const barMm = loadBarMm();
    const entry = loadBarEntry();
    $('#bar-clear').hidden = barMm === null;
    if (barMm === null) {
      ofSelect.value = 'square';
      unitSelect.value = usesInches ? 'in' : 'mm';
      input.value = '';
      say('info', 'No measurement entered.', 'Sizes in millimetres assume the sheet printed at full size.');
      showHint();
      return;
    }
    ofSelect.value = entry?.of ?? 'bar';
    unitSelect.value = entry?.unit ?? 'mm';
    input.value = entry?.text ?? String(barMm);
    const percent = Math.round((barMm / CHECK_BAR_MM) * 1000) / 10;
    const squareMm = Math.round((target.widthMm * barMm) / CHECK_BAR_MM);
    say(
      'ok',
      'Measurement saved.',
      barMm === CHECK_BAR_MM
        ? 'The sheet printed at full size.'
        : `The sheet printed at ${percent}% of full size: the bar is ${barMm} mm and the ${square ? 'square' : 'frame'} about ${squareMm} mm${square ? '' : ' wide'}. Sizes in millimetres are corrected for this.`,
    );
    showHint();
  }

  function save() {
    const unit = unitSelect.value === 'in' ? 'in' : 'mm';
    const of = ofSelect.value === 'square' ? 'square' : 'bar';
    const barMm = barMmFromMeasurement(input.value, { unit, fullSizeMm: FEATURES[of].fullSizeMm });
    if (barMm === null) {
      say(
        'error',
        'That is not a length the app can use.',
        `At full size ${FEATURES[of].name} is ${fullSizeText()}, and a print is usually within a few percent of that. Check the number, and that “What you measured” and “Ruler” match what you did.`,
      );
      return;
    }
    if (!saveBarMm(barMm, undefined, new Date(), { text: input.value.trim(), unit, of })) {
      say('error', 'The measurement could not be saved.', 'This browser refused to store it. Private browsing can cause this.');
      return;
    }
    showSaved();
  }

  $('#print-button').addEventListener('click', () => window.print());
  $('#print-target').addEventListener('change', (event) => {
    // The choice is shared with the session screen. Draw this screen again for the new target.
    saveTargetId(event.target.value);
    appState.sessionOptions.targetId = event.target.value;
    printScreen(root);
  });
  $('#bar-save').addEventListener('click', save);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') save();
  });
  ofSelect.addEventListener('change', showHint);
  unitSelect.addEventListener('change', showHint);
  $('#bar-clear').addEventListener('click', () => {
    clearBarMm();
    showSaved();
  });
  showSaved();
}
