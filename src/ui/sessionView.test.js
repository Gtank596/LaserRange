import { describe, expect, it } from 'vitest';
import { createSkipCounter, skipWords } from '../sessions/skips.js';
import { summarizeSession } from '../sessions/metrics.js';
import { sessionStatsHtml, sessionSummaryHtml, targetPoints } from './sessionView.js';
import { targetLegend } from './targetOverlay.js';

/** A saved hit on the ring target: ring 10 is the middle, each ring a tenth of the way out. */
const onRing = (ring, tMs) => ({ tMs, x: 0.5, y: 0.5, targetX: (10 - ring + 0.5) / 10, targetY: 0, score: ring, confidence: 1, frames: 5 });
const base = {
  id: 's1',
  schema: 1,
  startedAt: '2026-11-30T10:00:00.000Z',
  endedAt: '2026-11-30T10:01:00.000Z',
  durationMs: 60000,
  pausedMs: 0,
  source: 'environment',
  simulated: false,
  scored: true,
  targetId: 'lr-10',
  game: { id: 'bullseye' },
  settings: { redDelta: 60, dotLimit: 'normal' },
  hits: [onRing(9, 2000), onRing(7, 6000), onRing(5, 12000)],
};
const none = { large: 0, motion: 0, unstable: 0, persistent: 0, cooldown: 0 };
/** The rows of the list of hits: the last table on the result (a match has a table of its own before it). */
const rowsOf = (html) => html.slice(html.lastIndexOf('<tbody>'), html.lastIndexOf('</tbody>')).split('<tr').slice(1);

describe('the list of hits on a result', () => {
  it('is not there when nothing was refused', () => {
    const html = sessionSummaryHtml({ ...base, notCounted: none });
    expect(html).not.toContain('Seen but not counted');
    expect(html).not.toContain('<table');
  });

  it('is folded under what was not counted, when something was', () => {
    const html = sessionSummaryHtml({ ...base, notCounted: { ...none, cooldown: 1 }, refused: [{ tMs: 6100, reason: 'cooldown', targetX: 0.35, targetY: 0 }] });
    expect(html).toContain('<details class="denied">');
    expect(html).toContain('1 too soon after a shot');
    expect(rowsOf(html)).toHaveLength(4);
  });

  it('lists what was not counted among the hits, in the order it happened, marked and in words', () => {
    const session = {
      ...base,
      notCounted: { ...none, cooldown: 1, motion: 1 },
      refused: [
        { tMs: 6100, reason: 'cooldown', targetX: 0.35, targetY: 0 },
        { tMs: 9000, reason: 'motion' },
      ],
      faint: { count: 1, list: [{ tMs: 1000, targetX: 0.05, targetY: 0, rise: 20, need: 30 }] },
    };
    const rows = rowsOf(sessionSummaryHtml(session));
    expect(rows).toHaveLength(6);
    const marked = rows.map((row) => row.includes('hit-table__refused'));
    expect(marked).toEqual([true, false, false, true, true, false]);
    expect(rows[0]).toContain('<strong>Not counted:</strong> too faint · Ring 10');
    expect(rows[3]).toContain('<strong>Not counted:</strong> too soon after a shot · Ring 7');
    // Movement has no place of its own.
    expect(rows[4]).toContain('<strong>Not counted:</strong> movement in view</td>');
    // The hits keep their numbers: what was refused has none.
    expect(rows.filter((row, i) => !marked[i]).map((row) => row.match(/<td>(\d+)<\/td>/)[1])).toEqual(['1', '2', '3']);
    expect(rows[3]).toContain('<td>–</td>');
  });

  it('says so when a session has the counts but not a note of each one', () => {
    const old = sessionSummaryHtml({ ...base, notCounted: { ...none, cooldown: 2 } });
    expect(old).toContain('2 of the ones not counted are not in the list: this session was saved before each one was noted.');
    const long = sessionSummaryHtml({ ...base, notCounted: { ...none, cooldown: 3 }, refused: [{ tMs: 100, reason: 'cooldown' }] });
    expect(long).toContain('2 of the ones not counted are not in the list: only the first of a long run are kept.');
  });

  it('names whose turn it was, with two players', () => {
    const session = {
      ...base,
      players: { names: ['Gabriel', 'Dad'], turn: 5, hitsEach: 10 },
      hits: [{ ...onRing(9, 2000), player: 0 }, { ...onRing(7, 6000), player: 1 }],
      notCounted: { ...none, cooldown: 1 },
      refused: [{ tMs: 6100, reason: 'cooldown', player: 1 }],
    };
    const rows = rowsOf(sessionSummaryHtml(session));
    expect(rows[2]).toContain('hit-table__refused');
    expect(rows[2]).toContain('<td>Dad</td>');
  });
});

describe('noting each thing that was not counted', () => {
  it('says which reasons a frame added to, so each can be noted where it happened', () => {
    const skips = createSkipCounter();
    expect(skips.note('ok')).toEqual([]);
    expect(skips.note('motion')).toEqual(['motion']);
    expect(skips.note('motion')).toEqual([]); // the same spell
    expect(skips.note('ok', { accepted: false, reason: 'cooldown' })).toEqual(['cooldown']);
    expect(skips.note('ok', { accepted: true })).toEqual([]);
    expect(skips.counts()).toMatchObject({ motion: 1, cooldown: 1 });
  });

  it('has words for each reason', () => {
    expect(skipWords('cooldown')).toBe('too soon after a shot');
    expect(skipWords('large')).toBe('too big to be a shot');
    expect(skipWords('something else')).toBe('something else');
  });
});

describe('shots, hits and misses', () => {
  // The carnival: a duck, the gap between two ducks, a can, and the white paper beside the stack.
  const at = (xMm, yMm, tMs) => ({ tMs, x: 0.5, y: 0.5, targetX: xMm / 100, targetY: yMm / 100, confidence: 1, frames: 5 });
  const stall = { ...base, targetId: 'carnival', game: { id: 'zones' }, hits: [at(-54, -67, 1000), at(-27, -67, 2000), at(0, 88, 3000), at(40, 50, 4000)], notCounted: none };

  it('counts a shot on the design as a hit and a shot beside it as a miss', () => {
    expect(summarizeSession(stall)).toMatchObject({ hits: 4, onTarget: 2, misses: 2 });
    expect(summarizeSession({ ...base, notCounted: none })).toMatchObject({ hits: 3, onTarget: 3, misses: 0 });
  });

  it('heads the result with the hits, and the misses under them', () => {
    const tiles = sessionStatsHtml(summarizeSession(stall));
    expect(tiles).toContain('<span class="stat__value">2</span><span class="stat__label">Hits</span><span class="stat__note">2 misses</span>');
    const clean = sessionStatsHtml(summarizeSession({ ...base, notCounted: none }));
    expect(clean).toContain('<span class="stat__value">3</span><span class="stat__label">Hits</span></div>');
    expect(clean).not.toContain('stat__note');
    const one = sessionStatsHtml(summarizeSession({ ...stall, hits: stall.hits.slice(0, 2) }));
    expect(one).toContain('1 miss<');
  });

  it('calls them shots where there is no target to hit or miss', () => {
    const summary = summarizeSession({ ...base, scored: false, targetId: null });
    expect(summary.misses).toBeNull();
    expect(sessionStatsHtml(summary)).toContain('<span class="stat__value">3</span><span class="stat__label">Shots</span>');
  });

  it('says in the details how the shots divide', () => {
    const html = sessionSummaryHtml(stall);
    expect(html).toContain('<dt>Shots</dt><dd>4 <small>2 hits, 2 misses</small></dd>');
  });

  it('marks a miss differently on the map, and says what the mark is', () => {
    const marks = targetPoints(stall);
    expect(marks.points.map((point) => point.miss)).toEqual([false, true, false, true]);
    expect(marks.misses).toBe(true);
    expect(targetPoints({ ...base, notCounted: none }).misses).toBe(false);
    const html = sessionSummaryHtml(stall);
    expect(html.split('class="target__miss"').length - 1).toBe(3); // two on the map, one in the legend
    expect(targetLegend({ misses: true })).toContain('Miss</li>');
    expect(targetLegend()).not.toContain('Miss</li>');
  });

  it('still judges a hit on something that costs points as a hit', () => {
    const rescue = { ...base, targetId: 'rescue', game: { id: 'zones' }, hits: [at(20, 62, 1000)], notCounted: none };
    expect(summarizeSession(rescue)).toMatchObject({ onTarget: 1, misses: 0, score: -10 });
  });
});

describe('the distance on a result', () => {
  it('is shown as it was chosen, and left out of a session that has none', () => {
    expect(sessionSummaryHtml({ ...base, notCounted: none, distanceYd: 7 })).toContain('<dt>Distance</dt><dd>7 yd <small>as chosen before the session</small></dd>');
    expect(sessionSummaryHtml({ ...base, notCounted: none })).not.toContain('<dt>Distance</dt>');
  });
});

