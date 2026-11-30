import { barChoices, barIsUsual, CHECK_BAR_MM, clearBarMm, inchFraction, loadBarMm, saveBarMm, USUAL_BAR_MM } from '../../calibration/printScale.js';
import { getTarget, loadTargetId, printableTargetSvg, saveTargetId, sheetSizeMm, TARGETS } from '../../calibration/targets.js';
import { icons } from '../../ui/icons.js';
import { appState } from '../state.js';

// Printing a target.
//
// The page is kept short: choose the sheet, print it, put it up. How big the
// sheet came out only matters for sizes in millimetres, and the app takes the
// usual size for that (the bar at 1 7/8 in: see calibration/printScale.js).
// Choosing another size is under "Print size", closed until it is wanted.

export function printScreen(root) {
  const target = getTarget(loadTargetId());
  const sheet = sheetSizeMm(target);
  const marked = target.marks.includes(1);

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
        <p class="lede">${target.blurb} Fits Letter or A4 paper, upright.</p>
        <ol class="steps">
          <li>Press Print, on plain white paper.</li>
          <li>Put the sheet up flat, and leave the white paper round the black border on: the app finds the target by that border.</li>
          ${marked ? '<li>Other sheets can share the wall. The app tells them apart by the black squares in their corners.</li>' : ''}
        </ol>
        <button class="btn btn--primary btn--block" id="print-button" type="button">Print</button>
        <p class="fine-print">Easiest from a computer: open this page there. The target chosen here is also the one a session looks for.</p>

        <details class="card" id="print-size">
          <summary id="print-size-summary"></summary>
          <p class="fine-print" style="margin-top:12px">The short line in the bottom-left corner of the sheet is the bar. On plain printer paper it comes out 1 7/8 in long, and the app takes it as that. If yours measures something else, choose it here. Scores never depend on it; only sizes in millimetres do (a session’s group size).</p>
          <div class="field" style="margin-top:12px">
            <label for="bar-length">The bar measures</label>
            <select id="bar-length"></select>
          </div>
          <p class="fine-print" id="bar-status" role="status" aria-live="polite" style="margin-top:8px"></p>
        </details>
      </div>
      <div class="sheet" style="--sheet-w:${sheet.width}mm;--sheet-h:${sheet.height}mm">${printableTargetSvg(target)}</div>
    </main>`;

  const $ = (selector) => root.querySelector(selector);
  const select = /** @type {HTMLSelectElement} */ ($('#bar-length'));

  // The list of lengths is filled once. A list that is being used is never drawn again or given the focus
  // by the app: on the iPhone either makes its picker open a second time.
  {
    const barMm = loadBarMm() ?? USUAL_BAR_MM;
    const choices = barChoices();
    // A length saved before this list existed (typed in millimetres) is kept, and offered as itself.
    if (!choices.some((choice) => choice.mm === barMm)) choices.push({ mm: barMm, label: `${barMm} mm, entered earlier`, usual: false });
    choices.sort((a, b) => a.mm - b.mm);
    select.innerHTML = choices.map((choice) => `<option value="${choice.mm}"${choice.mm === barMm ? ' selected' : ''}>${choice.label}</option>`).join('');
  }

  /** Says the length the bar is taken to be, in the line that opens the section and under the list. */
  function showSize(note = '') {
    const barMm = loadBarMm() ?? USUAL_BAR_MM;
    $('#print-size-summary').textContent = `Print size: the bar at ${barMm === CHECK_BAR_MM ? '50 mm' : `${inchFraction(barMm)} in`}${barIsUsual() ? '' : ', as chosen'}`;
    const percent = Math.round((barMm / CHECK_BAR_MM) * 1000) / 10;
    $('#bar-status').textContent = `${note}That is a sheet at ${percent}% of full size. It applies to sessions run from now on, on this device.`;
  }

  $('#print-button').addEventListener('click', () => window.print());
  $('#print-target').addEventListener('change', (event) => {
    // The choice is shared with the session screen. Draw this screen again for the new target.
    saveTargetId(event.target.value);
    appState.sessionOptions.targetId = event.target.value;
    printScreen(root);
  });
  select.addEventListener('change', () => {
    const barMm = Number(select.value);
    // The usual length is the app's own: choosing it just forgets any other.
    if (barMm === USUAL_BAR_MM) {
      clearBarMm();
      showSize('Back to the usual. ');
    } else if (saveBarMm(barMm)) {
      showSize('Saved. ');
    } else {
      showSize('This browser would not store it (private browsing can cause this), so the usual size is still in use. ');
      select.value = String(USUAL_BAR_MM);
    }
  });
  showSize();
}
