import { describe, expect, it } from 'vitest';
import { getTarget } from '../calibration/targets.js';
import { activeFilters, cleanFilter, filterChoices, filterSessions, NO_FILTER } from './search.js';

const rings = getTarget('lr-10');
const darts = getTarget('darts');
const deer = getTarget('deer');
const onRing = (ring, i = 0) => ({ targetX: ((10 - ring + 0.5) / 10) * Math.cos(i), targetY: ((10 - ring + 0.5) / 10) * Math.sin(i), tMs: (i + 1) * 1000 });

const NOW = new Date(2026, 10, 30, 18, 0, 0); // Nov 30, 2026, 6 pm, by the clock of whoever runs this
const ago = (days, hours = 0) => new Date(NOW.getTime() - days * 86400000 - hours * 3600000).toISOString();
const make = (id, startedAt, target, game, extra = {}) => ({ id, startedAt, scored: true, simulated: false, targetId: target.id, game, hits: [9, 8, 9, 7, 9].map(onRing), ...extra });

// Newest first, as the store gives them.
const SESSIONS = [
  make('today', ago(0, 2), rings, { id: 'bullseye' }),
  make('match', ago(1), darts, { id: 'countdown' }, { players: { names: ['Gabriel', 'Dad'], turn: 3, hitsEach: 15 }, hits: [] }),
  make('hunt', ago(3), rings, { id: 'ring', ring: 5 }),
  make('deer', ago(10), deer, { id: 'zones' }, { hits: [{ targetX: 0.22, targetY: 0.19, tMs: 1000 }] }),
  { id: 'count', startedAt: ago(20), scored: false, simulated: false, targetId: null, hits: [{ x: 0.5, y: 0.5, tMs: 1000 }] },
  make('old', ago(40), rings, { id: 'bullseye' }),
];
const ids = (filter, context) => filterSessions(SESSIONS, filter, { now: NOW, ...context }).map((session) => session.id);

describe('searching and filtering the sessions', () => {
  it('lets everything through, newest first, when nothing is set', () => {
    expect(ids(NO_FILTER)).toEqual(['today', 'match', 'hunt', 'deer', 'count', 'old']);
    expect(ids(null)).toEqual(['today', 'match', 'hunt', 'deer', 'count', 'old']);
    expect(activeFilters(NO_FILTER)).toBe(0);
  });

  it('keeps one target, or one game', () => {
    expect(ids({ target: 'lr-10' })).toEqual(['today', 'hunt', 'old']);
    expect(ids({ game: 'bullseye' })).toEqual(['today', 'old']);
    expect(ids({ target: 'lr-10', game: 'ring' })).toEqual(['hunt']);
    expect(ids({ target: 'none' })).toEqual(['count']);
    expect(ids({ target: 'darts', game: 'bullseye' })).toEqual([]);
  });

  it('keeps matches, or sessions of one player', () => {
    expect(ids({ players: '2' })).toEqual(['match']);
    expect(ids({ players: '1' })).toEqual(['today', 'hunt', 'deer', 'count', 'old']);
  });

  it('keeps today, the last week or the last month', () => {
    expect(ids({ when: 'today' })).toEqual(['today']);
    expect(ids({ when: '7' })).toEqual(['today', 'match', 'hunt']);
    expect(ids({ when: '30' })).toEqual(['today', 'match', 'hunt', 'deer', 'count']);
  });

  it('keeps only the sessions that hold a best', () => {
    expect(ids({ bests: true }, { bestIds: new Set(['hunt', 'old']) })).toEqual(['hunt', 'old']);
    expect(ids({ bests: true })).toEqual([]);
  });

  it('finds words in what was played, how it came out and who played, in any order and any case', () => {
    expect(ids({ text: 'darts' })).toEqual(['match']);
    expect(ids({ text: 'DAD' })).toEqual(['match']);
    expect(ids({ text: 'hunt rings' })).toEqual(['hunt']);
    expect(ids({ text: 'ring' })).toEqual(['today', 'hunt', 'old']); // "Rings" and "Ring hunt"
    expect(ids({ text: 'free aim' })).toEqual(['deer']);
    expect(ids({ text: '42 of 50' })).toEqual(['today', 'hunt', 'old'].filter((id) => id !== 'hunt')); // Bullseye sessions scoring 42 of 50
    expect(ids({ text: 'no target' })).toEqual(['count']);
    expect(ids({ text: 'nothing like this' })).toEqual([]);
    expect(ids({ text: '   ' })).toHaveLength(6);
  });

  it('puts everything asked for together', () => {
    expect(ids({ text: 'bullseye', target: 'lr-10', when: '7', players: '1' })).toEqual(['today']);
  });

  it('can put the oldest first', () => {
    expect(ids({ order: 'old' })).toEqual(['old', 'count', 'deer', 'hunt', 'match', 'today']);
    expect(ids({ order: 'old', target: 'lr-10' })).toEqual(['old', 'hunt', 'today']);
    // The list handed in is left as it was.
    expect(SESSIONS[0].id).toBe('today');
  });

  it('counts what narrows the list, which the order does not', () => {
    expect(activeFilters({ text: 'deer', target: 'deer', bests: true })).toBe(3);
    expect(activeFilters({ order: 'old' })).toBe(0);
    expect(activeFilters({ text: '  ' })).toBe(0);
  });

  it('offers only the targets and games that were played, in the app’s own order', () => {
    const choices = filterChoices(SESSIONS);
    expect(choices.targets.map((item) => item.label)).toEqual(['Rings', 'Deer', 'Darts', 'No target']);
    expect(choices.games.map((item) => item.label)).toEqual(['Bullseye', 'Ring hunt', 'Free aim', '301']);
    expect(filterChoices([])).toEqual({ targets: [], games: [], distances: [] });
  });

  it('makes a usable filter of anything', () => {
    expect(cleanFilter(undefined)).toEqual(NO_FILTER);
    expect(cleanFilter({ text: 5, players: '3', when: 'never', order: 'sideways', bests: 'yes' })).toEqual(NO_FILTER);
    expect(cleanFilter({ text: 'x', target: 'deer', game: 'zones', distance: '7', players: '2', when: '7', bests: true, order: 'old' })).toEqual({ text: 'x', target: 'deer', game: 'zones', distance: '7', players: '2', when: '7', bests: true, order: 'old' });
  });
});

describe('filtering by distance', () => {
  const near = make('near', ago(1), rings, { id: 'bullseye' }, { distanceYd: 3 });
  const far = make('far', ago(2), rings, { id: 'bullseye' }, { distanceYd: 10 });
  const unknown = make('unknown', ago(3), rings, { id: 'bullseye' });
  const all = [near, far, unknown];
  const found = (filter) => filterSessions(all, filter, { now: NOW }).map((session) => session.id);

  it('keeps the sessions shot from one distance, or the ones that have none', () => {
    expect(found({ distance: '3' })).toEqual(['near']);
    expect(found({ distance: '10' })).toEqual(['far']);
    expect(found({ distance: 'none' })).toEqual(['unknown']);
    expect(found({ distance: 'all' })).toEqual(['near', 'far', 'unknown']);
    expect(activeFilters({ distance: '3' })).toBe(1);
  });

  it('offers the distances that were used, nearest first, and "No distance" when some sessions have none', () => {
    expect(filterChoices(all).distances).toEqual([
      { value: '3', label: '3 yd' },
      { value: '10', label: '10 yd' },
      { value: 'none', label: 'No distance' },
    ]);
    expect(filterChoices([near, far]).distances.map((item) => item.label)).toEqual(['3 yd', '10 yd']);
    // With no distance anywhere there is nothing to choose between.
    expect(filterChoices([unknown]).distances).toEqual([]);
  });

  it('finds a distance typed as words', () => {
    expect(found({ text: '10 yd' })).toEqual(['far']);
    expect(found({ text: '3 yards' })).toEqual(['near']);
  });
});
