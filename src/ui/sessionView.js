import { CHECK_BAR_MM, inchFraction, safePrintScale } from '../calibration/printScale.js';
import { scoreHit } from '../calibration/scoring.js';
import { getTarget } from '../calibration/targets.js';
import { confidenceWord } from '../detection/params.js';
import { callAfter, COUNTDOWN_START, describeJudged, downShapes, gameLabel, gameRules, GOAL_ZONES, goalShape, judgeHit } from '../games/games.js';
import { hasEnd, matchRules, matchSetup, playerHeadline } from '../games/match.js';
import { formatDistance } from '../sessions/distance.js';
import { summarizeSession } from '../sessions/metrics.js';
import { describePerformance } from '../sessions/records.js';
import { describeSkips, skipWords, totalSkips } from '../sessions/skips.js';
import { zoneAt } from '../targets/zones.js';
import { icons } from './icons.js';
import { sessionChartsHtml } from './sessionCharts.js';
import { targetLegend, targetOverlaySvg } from './targetOverlay.js';

// Shared markup for showing a session: used by the results at the end of a
// session, by History, and by the dashboard.

/** 75000 -> "1:15" */
export function formatClock(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** "Nov 27, 2026, 2:15 PM" in the device's own style. */
export function formatWhen(iso) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

/** The game a scored session played (Bullseye when it was saved before games existed); null when not scored. */
function sessionGame(session) {
  return session.scored ? summarizeSession(session).game : null;
}

/** Labels that must travel with a session wherever it is shown. */
export function sessionTagsHtml(session) {
  const tags = [];
  if (session.simulated) tags.push('<span class="tag">Simulated</span>');
  if (!session.scored) tags.push('<span class="tag tag--plain">Not scored</span>');
  if (session.scored && matchSetup(session.players)) tags.push('<span class="tag tag--plain">2 players</span>');
  const game = sessionGame(session);
  if (game && game.id !== 'bullseye') tags.push(`<span class="tag tag--game">${gameLabel(game, getTarget(session.targetId ?? undefined))}</span>`);
  return tags.join('');
}

/**
 * The three headline tiles. Score and accuracy show a dash when the session
 * was not scored. In a game with a goal of its own the third tile is that:
 * hits on the chosen ring, calls hit, points left in 301, things knocked down.
 */
/**
 * The first headline tile. A hit is a shot that landed on the target's design;
 * a shot on the sheet but off the design is a miss, and is counted under the
 * hits. Without a target there is no telling them apart: every shot is a shot.
 */
function hitsTileHtml(summary) {
  if (!summary.scored) return `<div class="stat"><span class="stat__value">${summary.hits}</span><span class="stat__label">Shots</span></div>`;
  const misses = summary.misses ? `<span class="stat__note">${summary.misses} miss${summary.misses === 1 ? '' : 'es'}</span>` : '';
  return `<div class="stat"><span class="stat__value">${summary.onTarget}</span><span class="stat__label">Hits</span>${misses}</div>`;
}

export function sessionStatsHtml(summary, label = 'Session summary') {
  if (summary.players) {
    // Two players: the hits, and how each of them did. The winner's tile is outlined.
    const tiles = summary.players
      .map((part, i) => {
        const headline = playerHeadline(part, summary.game);
        return `<div class="stat${summary.match.winner === i ? ' stat--goal' : ''}"><span class="stat__value">${headline.value}</span><span class="stat__label">${part.name}: ${headline.unit}</span></div>`;
      })
      .join('');
    return `
    <section class="stats" aria-label="${label}">
      ${hitsTileHtml(summary)}
      ${tiles}
    </section>`;
  }
  const score = summary.scored ? summary.score : '–';
  const accuracy = summary.scored && summary.accuracyPct !== null ? `${summary.accuracyPct}%` : '–';
  const third =
    summary.game?.id === 'ring'
      ? `<div class="stat stat--goal"><span class="stat__value">${summary.onGoal}</span><span class="stat__label">${summary.goalName}</span></div>`
      : summary.game?.id === 'call'
        ? `<div class="stat stat--goal"><span class="stat__value">${summary.onGoal}</span><span class="stat__label">Calls hit</span></div>`
        : summary.game?.id === 'countdown'
          ? `<div class="stat stat--goal"><span class="stat__value">${summary.left}</span><span class="stat__label">Left of ${COUNTDOWN_START}</span></div>`
          : summary.game?.id === 'clear'
            ? `<div class="stat stat--goal"><span class="stat__value">${summary.onGoal}</span><span class="stat__label">Down, of ${summary.onGoal + summary.left}</span></div>`
        : `<div class="stat"><span class="stat__value">${accuracy}</span><span class="stat__label">Accuracy</span></div>`;
  return `
    <section class="stats" aria-label="${label}">
      ${hitsTileHtml(summary)}
      <div class="stat"><span class="stat__value">${score}</span><span class="stat__label">Score</span></div>
      ${third}
    </section>`;
}

/**
 * Hits as target-overlay points. Hits beyond the drawing's edge are left out
 * and counted: on the ring target that is just outside the outer ring, on a
 * tall sheet it is the frame. In a game with a goal, each point says whether
 * it is on it.
 * @param {object} session
 * @param {{ player?: number }} [options] player: with two players, show only this one's hits (0 or 1)
 */
/** How a shot is marked on the map, from what it was judged as: on the game's goal, a plain hit, or a miss. */
const markOf = (zone) => ({ onGoal: GOAL_ZONES.includes(zone), miss: zone === 'off' });

export function targetPoints(session, { player } = {}) {
  const target = getTarget(session.targetId ?? undefined);
  const game = sessionGame(session);
  const both = Boolean(matchSetup(session.players));
  if (both && player !== undefined) session = { ...session, hits: session.hits.filter((hit) => (hit.player === 1 ? 1 : 0) === player) };
  const onDrawing =
    target.kind === 'zones'
      ? (hit) => Math.abs(hit.targetX) <= target.widthMm / 2 / target.unitMm && Math.abs(hit.targetY) <= target.heightMm / 2 / target.unitMm
      : (hit) => Math.hypot(hit.targetX, hit.targetY) <= 1.03;
  const inView = session.hits.filter(onDrawing);
  // Clear the stall: what was down once the last hit had landed.
  const last = session.hits[session.hits.length - 1];
  // With two players each has a stall of their own, so nothing is drawn as down unless one player is being shown.
  const down = game?.id === 'clear' && last && !(both && player === undefined) ? downShapes(target, game, callAfter(target, game, last.call, judgeHit({ x: last.targetX, y: last.targetY }, target, game, last.call))) : [];
  return {
    points: inView.map((hit) => ({
      x: hit.targetX,
      y: hit.targetY,
      ...markOf(judgeHit({ x: hit.targetX, y: hit.targetY }, target, game, hit.call).zone),
    })),
    // Whether any shot was a miss, so the legend can say what the open ring is.
    misses: session.scored ? summarizeSession(session).misses > 0 : false,
    outside: session.hits.length - inView.length,
    // The ring picked out on the ring target; a zone target picks its ring out by shape.
    goalRing: game?.id === 'ring' && target.kind !== 'zones' ? game.ring : null,
    goalShape: game ? goalShape(target, game) : null,
    downShapes: down,
    // What the diamond marker means, in a game that has one.
    goalLabel: session.scored ? summarizeSession(session).goalName : null,
  };
}

/** The hit map card for a scored session, or a plain note for one that was not scored. */
export function sessionMapHtml(session, { title = 'Hit map' } = {}) {
  if (!session.scored) {
    return `
      <section class="card">
        <div class="card__head"><h2 class="card__title">${title}</h2>${sessionTagsHtml(session)}</div>
        <p class="fine-print">This session had no target, so shots were counted but not placed or scored.</p>
      </section>`;
  }
  const target = getTarget(session.targetId ?? undefined);
  const { points, outside, goalRing, goalLabel, goalShape: ringShape, downShapes: down, misses } = targetPoints(session);
  return `
    <section class="card">
      <div class="card__head"><h2 class="card__title">${title}</h2>${sessionTagsHtml(session)}</div>
      ${targetOverlaySvg({ hits: points, target, goalRing, goalShape: ringShape, downShapes: down, label: `Target with ${points.length} shot${points.length === 1 ? '' : 's'} marked${goalRing ? `, ring ${goalRing} picked out` : ''}` })}
      ${targetLegend({ goalRing, goalLabel, misses })}
      ${outside ? `<p class="fine-print">${outside} shot${outside === 1 ? '' : 's'} landed outside the ${target.kind === 'zones' ? 'sheet' : 'rings'} and ${outside === 1 ? 'is' : 'are'} not drawn.</p>` : ''}
    </section>`;
}

/** Called shot: the hits that were not on the call. "2 on the target but not the one called · 1 missed". */
function callMissesText(summary, target) {
  const counts = summary.zoneCounts;
  const parts = [];
  if (counts.wrong) parts.push(`${counts.wrong} on the target but not the one called`);
  for (const zone of target.zones ?? []) if (zone.points < 0 && counts[zone.id]) parts.push(`${counts[zone.id]} on ${zone.name.toLowerCase()}`);
  if (counts.off) parts.push(`${counts.off} missed`);
  return parts.join(' · ') || 'none';
}

/** What the millimetre figure rests on: the bar's usual printed length, one chosen on the print screen, or a full-size print. */
function groupBasis(session) {
  const scale = safePrintScale(session.printScale);
  const barMm = Math.round(scale * CHECK_BAR_MM * 10) / 10;
  if (session.printScaleBy === 'usual') return `taking the sheet’s bar as ${inchFraction(barMm)} in, its usual printed length`;
  return scale === 1 ? 'if the target was printed at full size' : `with the sheet’s bar set to ${barMm} mm`;
}

/** With two players: who won, and how each of them did. */
function matchHtml(summary) {
  const { match, players, game } = summary;
  const result = !match.done ? 'Not played out, so there is no winner' : match.winner === 'draw' ? 'A draw' : `${players[match.winner].name} wins`;
  const rows = players
    .map((part, i) => {
      const headline = playerHeadline(part, game);
      const share = !hasEnd(game) && game.id !== 'call' && part.accuracyPct !== null ? ` <small>${part.accuracyPct}% of the points</small>` : '';
      return `<tr><td>${part.name}${match.winner === i ? ' <small>winner</small>' : ''}</td><td>${part.hits}</td><td>${headline.value} ${headline.unit}${share}</td></tr>`;
    })
    .join('');
  return `
    <section class="card">
      <div class="card__head"><h2 class="card__title">Match</h2></div>
      <p class="match-result">${match.done && match.winner !== 'draw' ? icons.trophy : icons.info}<strong>${result}</strong></p>
      <table class="hit-table">
        <thead><tr><th scope="col">Player</th><th scope="col">Shots</th><th scope="col">Result</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <p class="fine-print">${matchRules(match, game)}${hasEnd(game) ? ` A turn was ${match.turn === 'all' ? 'the whole go' : `${match.turn} shots`}.` : ''}</p>
    </section>`;
}

/** A record the session set (sessions/records.js), as a line at the top of its results. */
function bestsHtml(bests) {
  const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
  return bests
    .map(({ performance, previous }) => {
      const title = `${previous ? 'New best' : 'First on record'}${performance.by ? ` for ${performance.by}` : ''}.`;
      const rest = previous ? `. The best before was ${describePerformance(previous)}${previous.by ? ` (${previous.by})` : ''}.` : ', the first in this game on this target.';
      return `<p class="banner banner--ok" role="note">${icons.trophy}<span><strong>${title}</strong> ${capital(describePerformance(performance))}${rest}</span></p>`;
    })
    .join('');
}

/** Where something not counted was, in the target's own words, or nothing when the app does not know. */
function refusedPlace(target, entry, scored) {
  if (!scored || !Number.isFinite(entry.targetX) || !Number.isFinite(entry.targetY)) return '';
  if (target.kind === 'zones') return zoneAt(target, entry.targetX * target.unitMm, entry.targetY * target.unitMm)?.name ?? 'Off the target';
  const ring = scoreHit({ x: entry.targetX, y: entry.targetY }, target);
  return ring > 0 ? `Ring ${ring}` : 'Outside the rings';
}

/**
 * The rows of the list of hits: every hit that was counted, numbered, and among
 * them, in the order they happened, each thing the app saw and did not count.
 * Those rows are marked, and say "Not counted" in words.
 */
function hitRowsHtml(session) {
  const target = getTarget(session.targetId ?? undefined);
  const game = sessionGame(session);
  const names = session.scored ? matchSetup(session.players)?.names : null;
  const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
  const whoCell = (entry) => (names ? `<td>${entry.player === 0 || entry.player === 1 ? names[entry.player] : ''}</td>` : '');
  const rows = session.hits.map((hit, i) => {
    const where = session.scored
      ? capital(describeJudged(judgeHit({ x: hit.targetX, y: hit.targetY }, target, game, hit.call), game, target))
      : `${Math.round(hit.x * 100)}% across, ${Math.round(hit.y * 100)}% down`;
    const who = names ? `<td>${names[hit.player === 1 ? 1 : 0]}</td>` : '';
    return { tMs: hit.tMs, html: `<tr><td>${i + 1}</td><td>${formatClock(hit.tMs)}</td>${who}<td>${where}</td><td>${confidenceWord(hit.confidence)}</td></tr>` };
  });
  const refusedRow = (entry, why) => {
    const place = refusedPlace(target, entry, session.scored);
    return {
      tMs: entry.tMs,
      html: `<tr class="hit-table__refused"><td>–</td><td>${formatClock(entry.tMs)}</td>${whoCell(entry)}<td><strong>Not counted:</strong> ${why}${place ? ` · ${place}` : ''}</td><td>–</td></tr>`,
    };
  };
  for (const entry of session.refused ?? []) rows.push(refusedRow(entry, skipWords(entry.reason)));
  for (const entry of session.faint?.list ?? []) rows.push(refusedRow(entry, 'too faint'));
  // In the order they happened. At the same moment, a hit comes before what was refused.
  return rows
    .map((row, i) => ({ ...row, i }))
    .sort((p, q) => p.tMs - q.tMs || p.i - q.i)
    .map((row) => row.html)
    .join('');
}

/**
 * Everything about one finished session: tiles, hit map, and the details with their graphs. The list of
 * hits is tucked under what the app saw and did not count, and is only there when there was something.
 * @param {import('../sessions/metrics.js').SessionRecord} session
 * @param {{ bests?: object[], actions?: string }} [options] bests: the records this session set, when it has just
 *   finished. actions: markup for the screen's own buttons, placed between the hit map and the details
 */
export function sessionSummaryHtml(session, { bests = [], actions = '' } = {}) {
  const summary = summarizeSession(session);
  // The game, for the lines that only make sense for one player's hits.
  const solo = summary.players ? null : summary.game?.id;
  const target = getTarget(session.targetId ?? undefined);
  const group =
    summary.scored && summary.groupMm !== null
      ? `${summary.groupMm.toFixed(0)} mm <small>widest distance between two shots, ${groupBasis(session)}</small>`
      : summary.scored
        ? 'needs two shots'
        : 'needs a calibration';
  // What the app saw and would not count: refused outright, or too faint. Only then is the list of hits offered.
  const refused = totalSkips(session.notCounted);
  const faint = session.faint?.count ?? 0;
  const denied = [refused ? describeSkips(session.notCounted) : '', faint ? `${faint} too faint to count` : ''].filter(Boolean).join(' · ');
  // How many of those have a note of their own to list. An older session has only the counts, and only the first of a long run are kept.
  const unlisted = refused + faint - (session.refused?.length ?? 0) - (session.faint?.list?.length ?? 0);
  return `
    ${
      session.simulated
        ? `<p class="banner banner--sample" role="note"><span><strong>Simulated session.</strong> These shots were drawn by the app's test pattern, not seen by a camera.</span></p>`
        : ''
    }
    ${bestsHtml(bests)}
    ${sessionStatsHtml(summary)}
    ${summary.players ? matchHtml(summary) : ''}
    ${sessionMapHtml(session)}
    ${actions}
    <section class="card">
      <div class="card__head"><h2 class="card__title">Details</h2></div>
      ${sessionChartsHtml(session)}
      <dl class="metrics">
        <div class="metric metric--wide"><dt>Started</dt><dd>${formatWhen(session.startedAt)}</dd></div>
        ${formatDistance(session.distanceYd) ? `<div class="metric metric--wide"><dt>Distance</dt><dd>${formatDistance(session.distanceYd)} <small>as chosen before the session</small></dd></div>` : ''}
        <div class="metric"><dt>Length</dt><dd>${formatClock(session.durationMs)}${session.pausedMs >= 1000 ? ` <small>plus ${formatClock(session.pausedMs)} paused</small>` : ''}</dd></div>
        <div class="metric"><dt>Shots</dt><dd>${summary.hits}${summary.scored ? ` <small>${summary.onTarget} hit${summary.onTarget === 1 ? '' : 's'}, ${summary.misses} miss${summary.misses === 1 ? '' : 'es'}</small>` : ''}</dd></div>
        ${
          summary.scored
            ? `<div class="metric metric--wide"><dt>${summary.game.id === 'zones' ? 'Target' : 'Game'}</dt><dd>${gameLabel(summary.game, target)} <small>${gameRules(summary.game, target)}</small></dd></div>`
            : ''
        }
        ${solo === 'zones' ? `<div class="metric"><dt>Points</dt><dd>${summary.score} of ${summary.maxScore}</dd></div>` : ''}
        ${
          solo === 'call'
            ? `<div class="metric"><dt>Calls hit</dt><dd>${summary.onGoal} <small>in ${summary.hits} shot${summary.hits === 1 ? '' : 's'}</small></dd></div>
               <div class="metric"><dt>Time per call</dt><dd>${summary.avgCallMs === null ? 'needs two calls hit' : `${(summary.avgCallMs / 1000).toFixed(1)} s <small>on average</small>`}</dd></div>
               <div class="metric metric--wide"><dt>The other shots</dt><dd>${callMissesText(summary, target)}</dd></div>
               <div class="metric"><dt>Points</dt><dd>${summary.score} of ${summary.maxScore}${summary.accuracyPct !== null ? ` <small>${summary.accuracyPct}%</small>` : ''}</dd></div>`
            : ''
        }
        ${
          solo === 'ring'
            ? `<div class="metric"><dt>${summary.goalName}</dt><dd>${summary.onGoal} of ${summary.hits}</dd></div>
               <div class="metric"><dt>Points</dt><dd>${summary.score} of ${summary.maxScore}${summary.accuracyPct !== null ? ` <small>${summary.accuracyPct}%</small>` : ''}</dd></div>`
            : ''
        }
        ${
          solo === 'countdown'
            ? `<div class="metric metric--wide"><dt>How it went</dt><dd>${summary.finished ? `Finished: ${COUNTDOWN_START} down to 0 in ${summary.hits} shot${summary.hits === 1 ? '' : 's'}` : `${summary.left} left of ${COUNTDOWN_START} <small>not finished</small>`}</dd></div>
               <div class="metric"><dt>Busts</dt><dd>${summary.zoneCounts.bust ?? 0}</dd></div>
               <div class="metric"><dt>Missed the board</dt><dd>${summary.zoneCounts.off ?? 0}</dd></div>`
            : ''
        }
        ${
          solo === 'clear'
            ? `<div class="metric metric--wide"><dt>How it went</dt><dd>${summary.finished ? `Stall cleared: all ${summary.onGoal} down in ${summary.hits} shot${summary.hits === 1 ? '' : 's'}` : `${summary.onGoal} down, ${summary.left} still standing <small>not finished</small>`}</dd></div>
               <div class="metric"><dt>On something already down</dt><dd>${summary.zoneCounts.again ?? 0}</dd></div>
               <div class="metric"><dt>Missed</dt><dd>${summary.zoneCounts.off ?? 0}</dd></div>
               <div class="metric"><dt>Points</dt><dd>${summary.score} of ${summary.maxScore}</dd></div>`
            : ''
        }
        <div class="metric metric--wide"><dt>Group size</dt><dd>${group}</dd></div>
      </dl>
      ${
        denied
          ? `<details class="denied">
              <summary><span class="denied__label">Seen but not counted</span><span class="denied__what">${denied}</span></summary>
              <p class="fine-print">Every shot that was counted, and among them, marked, each time the app saw something and did not count it. A flash the camera never caught is not here.${
                unlisted > 0 ? ` ${unlisted} of the ones not counted ${unlisted === 1 ? 'is' : 'are'} not in the list: ${session.refused || !refused ? 'only the first of a long run are kept' : 'this session was saved before each one was noted'}.` : ''
              }</p>
              <table class="hit-table">
                <thead><tr><th scope="col">#</th><th scope="col">Time</th>${summary.players ? '<th scope="col">Who</th>' : ''}<th scope="col">${session.scored ? 'Score' : 'Place in the picture'}</th><th scope="col">Signal</th></tr></thead>
                <tbody>${hitRowsHtml(session)}</tbody>
              </table>
            </details>`
          : ''
      }
    </section>`;
}
