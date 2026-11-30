import { playerHeadline } from '../../games/match.js';
import { summarizeSession } from '../../sessions/metrics.js';
import { getSessionStore } from '../../sessions/store.js';
import { buildTrends, MIN_TREND_POINTS } from '../../sessions/trends.js';
import { icons } from '../../ui/icons.js';
import { attachSessionCharts } from '../../ui/sessionCharts.js';
import { formatClock, formatWhen, sessionSummaryHtml, sessionTagsHtml } from '../../ui/sessionView.js';
import { attachTrendCharts, trendCardHtml } from '../../ui/trendChart.js';

// Saved sessions: the list, and one session in full. Everything shown here is
// read from this device's own storage.

const storageProblemHtml = (error) => `
  <section class="card empty">
    ${icons.alert}
    <h2>Saved sessions could not be read</h2>
    <p>${error?.message ?? 'The browser refused access to its on-device storage.'} Private browsing can cause this.</p>
  </section>`;

/** One line of plain words for a session in the list. */
function listLine(session) {
  const summary = summarizeSession(session);
  const hits = `${summary.hits} hit${summary.hits === 1 ? '' : 's'}`;
  // Two players: how each of them did, in place of one score.
  const score = summary.players
    ? ` · ${summary.players.map((part) => `${part.name} ${playerHeadline(part, summary.game).value}`).join(', ')}`
    : summary.scored
      ? ` · ${summary.score} of ${summary.maxScore} points`
      : '';
  return `${hits}${score} · ${formatClock(session.durationMs)}`;
}

/** The trend charts, plus a plain note about what is missing from them and why. */
function trendsHtml(sessions, { trends, simulatedLeftOut }) {
  const real = sessions.length - simulatedLeftOut;
  const notes = [];
  if (real < MIN_TREND_POINTS) {
    notes.push(`Trend charts appear here once ${MIN_TREND_POINTS} sessions are saved${simulatedLeftOut ? ', not counting simulated ones' : ''}.`);
  } else if (!trends.some((trend) => trend.key === 'accuracy')) {
    notes.push('Accuracy and group size charts appear once two sessions have been run with a target calibration.');
  }
  if (simulatedLeftOut && trends.length) {
    notes.push(`${simulatedLeftOut} simulated session${simulatedLeftOut === 1 ? ' is' : 's are'} left out of the charts.`);
  }
  return `
    ${trends.map(trendCardHtml).join('')}
    ${notes.length ? `<p class="fine-print">${notes.join(' ')}</p>` : ''}`;
}

export function historyScreen(root) {
  root.innerHTML = `
    <main class="screen">
      <header class="app-bar"><a class="back-link" href="#/">${icons.back}Home</a></header>
      <h1 class="screen-title">History</h1>
      <div class="stack" id="h-body" aria-live="polite"><p class="fine-print">Loading…</p></div>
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
            <p>A session is saved here, on this device, when it ends with at least one hit. Nothing is uploaded.</p>
          </section>
          <a class="btn btn--primary btn--block" href="#/session">${icons.play}Start session</a>`;
        return;
      }
      const trendData = buildTrends(sessions);
      body.innerHTML = `
        ${trendsHtml(sessions, trendData)}
        <p class="fine-print">${sessions.length} session${sessions.length === 1 ? '' : 's'} saved on this device, newest first.</p>
        <ul class="session-list">
          ${sessions
            .map(
              (session) => `
            <li>
              <a class="row-link" href="#/history/${encodeURIComponent(session.id)}">
                ${icons.target}
                <span class="row-link__text">${formatWhen(session.startedAt)}<small>${listLine(session)}</small><span class="row-link__tags">${sessionTagsHtml(session)}</span></span>
                ${icons.forward}
              </a>
            </li>`,
            )
            .join('')}
        </ul>`;
      attachTrendCharts(body, trendData.trends);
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
