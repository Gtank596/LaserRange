import { getTarget } from '../../calibration/targets.js';
import { matchSetup } from '../../games/match.js';
import { summarizeSession } from '../../sessions/metrics.js';
import { allBests, buildProgress, sessionResult, sessionTitle } from '../../sessions/progress.js';
import { describePerformance } from '../../sessions/records.js';
import { activeFilters, cleanFilter, filterChoices, filterSessions, NO_FILTER, ORDER_CHOICES, PLAYER_CHOICES, WHEN_CHOICES } from '../../sessions/search.js';
import { formatDistance } from '../../sessions/distance.js';
import { getSessionStore } from '../../sessions/store.js';
import { icons } from '../../ui/icons.js';
import { attachSessionCharts } from '../../ui/sessionCharts.js';
import { sessionSummaryHtml } from '../../ui/sessionView.js';
import { targetThumbSvg } from '../../ui/targetPicker.js';
import { attachProgressChart, progressChartHtml } from '../../ui/trendChart.js';

// Saved sessions: the list, and one session in full. Everything shown here is
// read from this device's own storage.
//
// The list screen, top to bottom:
// - Progress: one chart, of one game on one target, chosen from a list. It
//   opens on the game played most recently.
// - Bests: the record for each game that has one. Each links to its session.
// - Sessions, by day, newest first. A row is the target's picture, what was
//   played, and how it came out. A button beside the heading opens a panel to
//   search and filter them (sessions/search.js).
// Nothing is said that the screen itself shows: no count of sessions in a
// sentence, no notes on how a chart is worked out beyond one line under it.

const storageProblemHtml = (error) => `
  <section class="card empty">
    ${icons.alert}
    <h2>Saved sessions could not be read</h2>
    <p>${error?.message ?? 'The browser refused access to its on-device storage.'} Private browsing can cause this.</p>
  </section>`;

/** Bests shown before the rest are folded away, and sessions shown before the older ones are. */
const BESTS_SHOWN = 4;
const SESSIONS_SHOWN = 12;
/** Sessions shown from a search before the rest are folded away. */
const FOUND_SHOWN = 40;

/** The game the Progress chart was last set to, kept while the app is open. */
let chosenProgress = { key: null, measure: null };
/** The search and filter, and whether its panel is open: kept while the app is open, so they are still there after looking at a session. */
let historyFilter = { ...NO_FILTER };
let filterOpen = false;

const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** "Today", "Yesterday", or the day in words. */
function dayName(date, now = new Date()) {
  if (sameDay(date, now)) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(date, yesterday)) return 'Yesterday';
  return date.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
}

const timeOfDay = (date) => date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const shortDay = (iso) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** One session in the list: the target's picture, what was played, when, and how it came out. */
function sessionRowHtml(session, holdsBest) {
  const thumb = session.scored ? targetThumbSvg(getTarget(session.targetId ?? undefined)) : icons.target;
  const tags = [];
  if (holdsBest) tags.push(`<span class="tag tag--best">${icons.trophy}Best</span>`);
  if (session.scored && matchSetup(session.players)) tags.push('<span class="tag tag--plain">2 players</span>');
  if (session.simulated) tags.push('<span class="tag">Simulated</span>');
  return `
    <li>
      <a class="row-link session-row" href="#/history/${encodeURIComponent(session.id)}">
        <span class="session-row__thumb">${thumb}</span>
        <span class="row-link__text">${sessionTitle(session)}<small>${[timeOfDay(new Date(session.startedAt)), formatDistance(session.distanceYd), sessionResult(session)].filter(Boolean).join(' · ')}</small><span class="row-link__tags">${tags.join('')}</span></span>
        ${icons.forward}
      </a>
    </li>`;
}

/** Sessions under a heading for each day. `sessions` is newest first. */
function sessionDaysHtml(sessions, bestIds) {
  const days = [];
  for (const session of sessions) {
    const name = dayName(new Date(session.startedAt));
    if (days[days.length - 1]?.name !== name) days.push({ name, rows: [] });
    days[days.length - 1].rows.push(sessionRowHtml(session, bestIds.has(session.id)));
  }
  return days.map((day) => `<h3 class="day-head">${day.name}</h3><ul class="session-list">${day.rows.join('')}</ul>`).join('');
}

function bestRowHtml(best) {
  return `
    <li>
      <a class="best-row" href="#/history/${encodeURIComponent(best.sessionId)}">
        ${icons.trophy}
        <span class="best-row__text"><strong>${best.label}</strong><small>${describePerformance(best)} · ${best.by ? `${best.by}, ` : ''}${shortDay(best.startedAt)}</small></span>
      </a>
    </li>`;
}

function bestsHtml(bests) {
  if (!bests.length) return '';
  const first = bests.slice(0, BESTS_SHOWN);
  const rest = bests.slice(BESTS_SHOWN);
  return `
    <section class="card" aria-labelledby="h-bests-title">
      <div class="card__head"><h2 class="card__title" id="h-bests-title">Bests</h2><span class="trend__count">${bests.length}</span></div>
      <ul class="best-list">${first.map(bestRowHtml).join('')}</ul>
      ${rest.length ? `<details class="more"><summary>${rest.length} more</summary><ul class="best-list">${rest.map(bestRowHtml).join('')}</ul></details>` : ''}
    </section>`;
}

const optionsHtml = (choices, chosen) => choices.map((choice) => `<option value="${choice.value}"${choice.value === chosen ? ' selected' : ''}>${choice.label}</option>`).join('');

/**
 * The Progress card: a list of games, a place for the list of measures, and a
 * place for the chart. The list of games is drawn once and left alone. A list
 * that has just been used is never drawn again or given the focus by the app:
 * on the iPhone either makes its picker open a second time.
 */
function progressHtml(progress, chosen) {
  if (!progress.series.length) return '';
  const series = progress.series.find((item) => item.key === chosen.key) ?? progress.series[0];
  return `
    <section class="card trend" aria-labelledby="h-progress-title">
      <div class="card__head"><h2 class="card__title" id="h-progress-title">Progress</h2></div>
      <div class="controls" id="h-progress-controls">
        <div class="field">
          <label for="h-combo">Game</label>
          <select id="h-combo">${optionsHtml(progress.series.map((item) => ({ value: item.key, label: item.label })), series.key)}</select>
        </div>
        <div class="field" id="h-measure-field">
          <label for="h-measure">Shown</label>
          <select id="h-measure"></select>
        </div>
      </div>
      <div id="h-chart"></div>
    </section>`;
}

/** The search and filter panel, as the filter is set. Drawn once: after that only its values are read. */
function filterHtml(sessions, filter) {
  const choices = filterChoices(sessions);
  return `
    <section class="card filter" id="h-filter" aria-label="Search and filter the sessions"${filterOpen ? '' : ' hidden'}>
      <div class="field">
        <label for="f-text">Search</label>
        <input id="f-text" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="A target, a game, a name, a day" value="${filter.text.replace(/"/g, '&quot;')}" />
      </div>
      <div class="controls">
        <div class="field"><label for="f-target">Target</label><select id="f-target">${optionsHtml([{ value: 'all', label: 'Any target' }, ...choices.targets], filter.target)}</select></div>
        <div class="field"><label for="f-game">Game</label><select id="f-game">${optionsHtml([{ value: 'all', label: 'Any game' }, ...choices.games], filter.game)}</select></div>
        ${choices.distances.length ? `<div class="field"><label for="f-distance">Distance</label><select id="f-distance">${optionsHtml([{ value: 'all', label: 'Any distance' }, ...choices.distances], filter.distance)}</select></div>` : ''}
        <div class="field"><label for="f-players">Players</label><select id="f-players">${optionsHtml(PLAYER_CHOICES, filter.players)}</select></div>
        <div class="field"><label for="f-when">When</label><select id="f-when">${optionsHtml(WHEN_CHOICES, filter.when)}</select></div>
        <div class="field"><label for="f-order">Order</label><select id="f-order">${optionsHtml(ORDER_CHOICES, filter.order)}</select></div>
      </div>
      <label class="toggle"><input type="checkbox" id="f-bests"${filter.bests ? ' checked' : ''} /><span>Only sessions that hold a best</span></label>
      <button class="link-button" id="f-clear" type="button" hidden>Clear the search and filters</button>
    </section>`;
}

export function historyScreen(root) {
  root.innerHTML = `
    <main class="screen">
      <header class="app-bar"><a class="back-link" href="#/">${icons.back}Home</a></header>
      <h1 class="screen-title">History</h1>
      <div class="stack" id="h-body"><p class="fine-print">Loading…</p></div>
    </main>`;
  const body = root.querySelector('#h-body');
  let disposed = false;

  getSessionStore()
    .then((store) => store.list())
    .then((sessions) => {
      if (disposed) return;
      if (sessions.length === 0) {
        body.innerHTML = `
          <section class="card empty">
            ${icons.clock}
            <h2>No saved sessions yet</h2>
            <p>A session is saved here, on this device, when it ends with at least one shot. Nothing is uploaded.</p>
          </section>
          <a class="btn btn--primary btn--block" href="#/session">${icons.play}Start session</a>`;
        return;
      }
      const progress = buildProgress(sessions);
      const bests = allBests(sessions);
      const bestIds = new Set(bests.map((best) => best.sessionId));
      body.innerHTML = `
        <div id="h-progress">${progressHtml(progress, chosenProgress)}</div>
        ${bestsHtml(bests)}
        <div class="list-head">
          <h2 class="card__title">Sessions</h2>
          <span class="list-head__side">
            <span class="trend__count" id="h-count" aria-live="polite"></span>
            <button class="icon-btn icon-btn--small" id="h-filter-toggle" type="button" aria-controls="h-filter" aria-expanded="${filterOpen}" aria-label="Search and filter" title="Search and filter">${icons.search}</button>
          </span>
        </div>
        ${filterHtml(sessions, historyFilter)}
        <div class="stack" id="h-list"></div>`;
      const $ = (selector) => body.querySelector(selector);

      // --- Progress ---

      /** Draws the chart for the game and measure chosen, and the list of measures when the game has changed. */
      const showProgress = ({ measuresToo }) => {
        if (!progress.series.length) return;
        const series = progress.series.find((item) => item.key === chosenProgress.key) ?? progress.series[0];
        const measure = series.measures.find((item) => item.key === chosenProgress.measure) ?? series.measures[0];
        if (measuresToo) {
          // A game with one measure has nothing to choose: the list of games takes the whole row.
          const several = series.measures.length > 1;
          $('#h-measure-field').hidden = !several;
          $('#h-progress-controls').classList.toggle('controls--one', !several);
          $('#h-measure').innerHTML = optionsHtml(series.measures.map((item) => ({ value: item.key, label: item.title })), measure.key);
        }
        $('#h-chart').innerHTML = progressChartHtml(measure, series.label);
        attachProgressChart($('#h-chart'), measure);
      };
      $('#h-progress').addEventListener('change', (event) => {
        const select = /** @type {HTMLSelectElement} */ (event.target);
        if (select.id === 'h-combo') {
          chosenProgress = { key: select.value, measure: null };
          showProgress({ measuresToo: true });
        } else if (select.id === 'h-measure') {
          chosenProgress = { key: $('#h-combo').value, measure: select.value };
          showProgress({ measuresToo: false });
        }
      });
      showProgress({ measuresToo: true });

      // --- the list, searched and filtered ---

      /** Draws the sessions the filter lets through, and says how many that is. Leaves the filter's own controls alone. */
      const showList = () => {
        const active = activeFilters(historyFilter);
        const found = filterSessions(sessions, historyFilter, { bestIds });
        // Unfiltered, the first screenful shows and the rest is folded away. A search shows more of what it found.
        const shown = active ? FOUND_SHOWN : SESSIONS_SHOWN;
        const first = found.slice(0, shown);
        const rest = found.slice(shown);
        $('#h-count').textContent = active ? `${found.length} of ${sessions.length}` : String(sessions.length);
        $('#h-filter-toggle').classList.toggle('icon-btn--on', active > 0);
        $('#f-clear').hidden = active === 0 && historyFilter.order === 'new';
        $('#h-list').innerHTML = found.length
          ? `${sessionDaysHtml(first, bestIds)}${rest.length ? `<details class="more"><summary>${rest.length} ${active ? 'more' : 'older'}</summary>${sessionDaysHtml(rest, bestIds)}</details>` : ''}`
          : `<section class="card empty">${icons.search}<h2>No session matches</h2><p>Try fewer words, or clear the filters.</p></section>`;
      };
      const readFilter = () => {
        historyFilter = cleanFilter({
          text: $('#f-text').value,
          target: $('#f-target').value,
          game: $('#f-game').value,
          distance: $('#f-distance')?.value ?? 'all',
          players: $('#f-players').value,
          when: $('#f-when').value,
          order: $('#f-order').value,
          bests: $('#f-bests').checked,
        });
        showList();
      };
      $('#h-filter').addEventListener('input', readFilter);
      $('#h-filter').addEventListener('change', readFilter);
      $('#f-clear').addEventListener('click', () => {
        historyFilter = { ...NO_FILTER };
        $('#f-text').value = '';
        for (const [id, value] of [['f-target', 'all'], ['f-game', 'all'], ['f-distance', 'all'], ['f-players', 'any'], ['f-when', 'any'], ['f-order', 'new']]) {
          const control = $(`#${id}`);
          if (control) control.value = value;
        }
        $('#f-bests').checked = false;
        showList();
      });
      $('#h-filter-toggle').addEventListener('click', () => {
        filterOpen = !filterOpen;
        $('#h-filter').hidden = !filterOpen;
        $('#h-filter-toggle').setAttribute('aria-expanded', String(filterOpen));
        // The search box is where one starts: a text box takes the focus without opening anything.
        if (filterOpen) $('#f-text').focus();
      });
      showList();
    })
    .catch((error) => {
      if (!disposed) body.innerHTML = storageProblemHtml(error);
    });

  return () => {
    disposed = true;
  };
}

export function sessionDetailScreen(root, id) {
  root.innerHTML = `
    <main class="screen">
      <header class="app-bar"><a class="back-link" href="#/history">${icons.back}History</a></header>
      <h1 class="screen-title">Session</h1>
      <p class="banner" id="d-status" role="status" aria-live="polite" hidden></p>
      <div class="stack" id="d-body"><p class="fine-print">Loading…</p></div>
    </main>`;
  const body = root.querySelector('#d-body');
  const statusEl = root.querySelector('#d-status');
  let disposed = false;
  let copyTimer = 0;

  const say = (text) => {
    statusEl.hidden = false;
    statusEl.innerHTML = `${icons.info}<span></span>`;
    statusEl.querySelector('span').textContent = text;
  };

  getSessionStore()
    .then((store) => store.get(id).then((session) => ({ store, session })))
    .then(({ store, session }) => {
      if (disposed) return;
      if (!session) {
        body.innerHTML = `
          <section class="card empty">
            ${icons.clock}
            <h2>Session not found</h2>
            <p>It may have been deleted.</p>
          </section>`;
        return;
      }
      // The buttons sit between the hit map and the details, as on the result of a session just played.
      const actions = `
        <div class="result-actions result-actions--two">
          <button class="btn btn--secondary" id="d-copy" type="button">${icons.copy}<span>Copy as text (JSON)</span></button>
          <button class="icon-btn icon-btn--stop" id="d-delete" type="button" aria-label="Delete this session" title="Delete this session" aria-expanded="false" aria-controls="d-delete-confirm">${icons.trash}</button>
        </div>
        <div class="confirm" id="d-delete-confirm" role="group" aria-label="Delete this session?" hidden>
          <p><strong>Delete this session for good?</strong> It cannot be brought back.</p>
          <div class="actions">
            <button class="btn btn--stop" id="d-delete-yes" type="button">${icons.trash}Delete</button>
            <button class="btn btn--secondary" id="d-delete-no" type="button">Keep it</button>
          </div>
        </div>`;
      body.innerHTML = sessionSummaryHtml(session, { actions });
      attachSessionCharts(body);

      const copyBtn = body.querySelector('#d-copy');
      copyBtn.addEventListener('click', async () => {
        let message = 'Copied';
        try {
          await navigator.clipboard.writeText(JSON.stringify({ app: 'LaserRange', export: 'session', ...session, summary: summarizeSession(session) }, null, 2));
        } catch {
          message = 'Copy was blocked';
        }
        copyBtn.querySelector('span').textContent = message;
        window.clearTimeout(copyTimer);
        copyTimer = window.setTimeout(() => (copyBtn.querySelector('span').textContent = 'Copy as text (JSON)'), 2500);
      });

      // Delete asks first: the square button only opens the question.
      const deleteBtn = body.querySelector('#d-delete');
      const question = body.querySelector('#d-delete-confirm');
      const ask = (asking) => {
        question.hidden = !asking;
        deleteBtn.setAttribute('aria-expanded', String(asking));
        if (asking) {
          question.scrollIntoView({ block: 'nearest' });
          // The safe answer has the focus.
          body.querySelector('#d-delete-no').focus();
        }
      };
      deleteBtn.addEventListener('click', () => ask(question.hidden));
      body.querySelector('#d-delete-no').addEventListener('click', () => {
        ask(false);
        deleteBtn.focus();
      });
      body.querySelector('#d-delete-yes').addEventListener('click', async () => {
        try {
          await store.remove(session.id);
          location.hash = '#/history';
        } catch {
          ask(false);
          say('The session could not be deleted.');
          window.scrollTo(0, 0);
        }
      });
    })
    .catch((error) => {
      if (!disposed) body.innerHTML = storageProblemHtml(error);
    });

  return () => {
    disposed = true;
    window.clearTimeout(copyTimer);
  };
}
