import { scoreHit } from '../calibration/scoring.js';
import { getTarget } from '../calibration/targets.js';
import { callAfter, cleanGame, COUNTDOWN_START, judgeHit, leftToDo } from '../games/games.js';
import { matchSetup } from '../games/match.js';
import { zoneAt } from '../targets/zones.js';

// The numbers behind the two graphs on a session's result: how the game went
// hit by hit, and where on the target the hits landed. Worked out from the
// saved hits, like every other total, so they follow any change to the rules.
// Drawing them is ui/sessionCharts.js.

/** "Treble 20" -> "Trebles": the dartboard's sixty pieces are counted by kind. Other names are kept as they are. */
function landingName(zone) {
  const kind = zone.name.replace(/ \d+$/, '');
  return kind === zone.name ? zone.name : `${kind}s`;
}

/**
 * Where the hits landed on the target, whatever the game made of them: how
 * many on each ring, or in each zone, and how many off it. Rows with no hits
 * are left out. In the target's own order, best first, misses last.
 * @param {import('./metrics.js').SessionRecord} session
 * @returns {{ label: string, count: number }[] | null} null for a session that was not scored
 */
export function landings(session) {
  if (!session.scored) return null;
  const target = getTarget(session.targetId ?? undefined);
  const counts = new Map();
  const add = (label) => counts.set(label, (counts.get(label) ?? 0) + 1);
  let order;
  if (target.kind === 'zones') {
    order = [...new Set(target.zones.map(landingName)), 'Missed'];
    for (const hit of session.hits) {
      const zone = zoneAt(target, hit.targetX * target.unitMm, hit.targetY * target.unitMm);
      add(zone ? landingName(zone) : 'Missed');
    }
  } else {
    order = [...Array.from({ length: target.ringCount }, (_, i) => `Ring ${target.ringCount - i}`), 'Off the rings'];
    for (const hit of session.hits) {
      const ring = scoreHit({ x: hit.targetX, y: hit.targetY }, target);
      add(ring > 0 ? `Ring ${ring}` : 'Off the rings');
    }
  }
  return order.filter((label) => counts.has(label)).map((label) => ({ label, count: counts.get(label) }));
}

/**
 * How the game went, one hit after another. What is drawn depends on the game:
 * - 301: the points left after each hit, as a line going down from 301.
 * - Clear the stall: the things still standing after each hit.
 * - Called shot, one player: the seconds each call took, from the call before it being hit.
 * - Everything else: the points each hit scored.
 * With two players, a line each, or each column marked with whose hit it was.
 *
 * @returns {null | {
 *   kind: 'steps' | 'columns', title: string, unit: string, xName: string, yMin: number, yMax: number,
 *   names: [string, string] | null,
 *   lines?: { x: number, y: number }[][],
 *   bars?: { x: number, y: number, who: number }[],
 * }} null when there is nothing to draw
 */
export function hitByHit(session) {
  if (!session.scored || !session.hits.length) return null;
  const target = getTarget(session.targetId ?? undefined);
  const game = cleanGame(session.game, target);
  const setup = matchSetup(session.players);
  const names = setup ? setup.names : null;
  const who = (hit) => (setup && hit.player === 1 ? 1 : 0);
  const judged = (hit) => judgeHit({ x: hit.targetX, y: hit.targetY }, target, game, hit.call);

  if (game.id === 'countdown' || game.id === 'clear') {
    const start = game.id === 'countdown' ? COUNTDOWN_START : (target.things ?? []).length;
    // Each player's line starts from the whole of it, before their first hit.
    const lines = (names ?? [null]).map(() => [{ x: 0, y: start }]);
    for (const hit of session.hits) {
      const line = lines[who(hit)];
      line.push({ x: line.length, y: leftToDo(target, game, callAfter(target, game, hit.call, judged(hit))) });
    }
    return game.id === 'countdown'
      ? { kind: 'steps', title: 'Points left, shot by shot', unit: 'left', xName: 'Shot', yMin: 0, yMax: start, names, lines }
      : { kind: 'steps', title: 'Still standing, shot by shot', unit: 'standing', xName: 'Shot', yMin: 0, yMax: start, names, lines };
  }

  if (game.id === 'call' && !setup) {
    const times = session.hits.filter((hit) => judged(hit).zone === 'called').map((hit) => hit.tMs);
    // The first call's clock starts while the session is still settling, so it is left out, as in the average.
    if (times.length < 2) return null;
    const bars = times.slice(1).map((t, i) => ({ x: i + 2, y: Math.round((t - times[i]) / 100) / 10, who: 0 }));
    return { kind: 'columns', title: 'Seconds for each call', unit: 's', xName: 'Call', yMin: 0, yMax: Math.max(...bars.map((bar) => bar.y)), names: null, bars };
  }

  const each = session.hits.map((hit) => judged(hit));
  const bars = session.hits.map((hit, i) => ({ x: i + 1, y: each[i].points, who: who(hit) }));
  return {
    kind: 'columns',
    title: 'Points, shot by shot',
    unit: 'points',
    xName: 'Shot',
    yMin: Math.min(0, ...bars.map((bar) => bar.y)),
    // The most one hit can score in this game, so a good hit reaches the top of the plot.
    yMax: Math.max(1, ...each.map((item) => item.max), ...bars.map((bar) => bar.y)),
    names,
    bars,
  };
}
