import { describe, expect, it } from 'vitest';
import { cleanDistance, DISTANCE_CHOICES, formatDistance, loadDistance, saveDistance, sessionDistance } from './distance.js';

const memory = () => {
  const items = new Map();
  return { items, getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, value) };
};

describe('the distance to the target', () => {
  it('is a number of yards, or nothing', () => {
    expect(cleanDistance(7)).toBe(7);
    expect(cleanDistance('10')).toBe(10);
    expect(cleanDistance(7.25)).toBe(7.3);
    for (const bad of [undefined, null, '', ' ', 'far', 0, -3, Number.NaN, Infinity, 301, {}, []]) expect(cleanDistance(bad), String(bad)).toBeNull();
  });

  it('is written in yards', () => {
    expect(formatDistance(7)).toBe('7 yd');
    expect(formatDistance(2.5)).toBe('2.5 yd');
    expect(formatDistance(null)).toBe('');
    expect(formatDistance(undefined)).toBe('');
  });

  it('is offered for every yard up to 15, then the longer ones', () => {
    expect(DISTANCE_CHOICES.slice(0, 15)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
    expect(DISTANCE_CHOICES.slice(15)).toEqual([20, 25, 30, 40, 50]);
    for (const yards of DISTANCE_CHOICES) expect(cleanDistance(yards)).toBe(yards);
  });

  it('is read from a session, which has none if it was saved before distances were asked for', () => {
    expect(sessionDistance({ distanceYd: 5 })).toBe(5);
    expect(sessionDistance({})).toBeNull();
    expect(sessionDistance({ distanceYd: 'x' })).toBeNull();
    expect(sessionDistance(null)).toBeNull();
  });

  it('is not chosen until someone chooses it, and is remembered once they have', () => {
    const storage = memory();
    expect(loadDistance(storage)).toBeNull();
    expect(saveDistance(7, storage)).toBe(true);
    expect(loadDistance(storage)).toBe(7);
    expect(saveDistance(null, storage)).toBe(false);
    expect(loadDistance(storage)).toBe(7);
  });

  it('treats a damaged record as nothing chosen, and reports a refusal to store', () => {
    const storage = memory();
    storage.setItem('laserrange.distance.v1', '{broken');
    expect(loadDistance(storage)).toBeNull();
    expect(loadDistance(null)).toBeNull();
    expect(saveDistance(7, null)).toBe(false);
    expect(
      saveDistance(7, {
        setItem() {
          throw new Error('blocked');
        },
      }),
    ).toBe(false);
  });
});
