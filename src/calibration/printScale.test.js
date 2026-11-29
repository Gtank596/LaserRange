import { describe, expect, it } from 'vitest';
import { groupSizeMm, summarizeSession } from '../sessions/metrics.js';
import { barChoices, barIsUsual, clearBarMm, inchFraction, loadBarMm, loadPrintScale, parseBarMm, printScaleFromBar, safePrintScale, saveBarMm, USUAL_BAR_MM } from './printScale.js';
import { getTarget } from './targets.js';

function fakeStorage() {
  const items = new Map();
  return {
    items,
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => items.set(key, String(value)),
    removeItem: (key) => items.delete(key),
  };
}

describe('parseBarMm', () => {
  it('reads a ruler measurement, with a point or a comma', () => {
    expect(parseBarMm('47.5')).toBe(47.5);
    expect(parseBarMm(' 47,5 ')).toBe(47.5);
    expect(parseBarMm(50)).toBe(50);
  });

  it('keeps one decimal place: a ruler reads no finer', () => {
    expect(parseBarMm('47.449')).toBe(47.4);
  });

  it('refuses anything that cannot be a print scale', () => {
    for (const bad of ['', 'abc', '0', '-5', '4.75', '475', 'NaN']) expect(parseBarMm(bad)).toBeNull();
  });
});

describe('print scale', () => {
  it('is the measured bar over 50 mm', () => {
    expect(printScaleFromBar(47.5)).toBeCloseTo(0.95, 10);
    expect(printScaleFromBar(47.6)).toBe(0.952);
    expect(printScaleFromBar(50)).toBe(1);
  });

  it('is 1 when there is no usable measurement', () => {
    expect(printScaleFromBar(null)).toBe(1);
    expect(printScaleFromBar('nonsense')).toBe(1);
  });

  it('is 1 for a damaged value in a saved session', () => {
    expect(safePrintScale(0.95)).toBe(0.95);
    for (const bad of [undefined, null, Number.NaN, 0, -1, 9]) expect(safePrintScale(bad)).toBe(1);
  });
});

describe('the lengths the bar can be set to', () => {
  it('reads millimetres as an inch ruler would, to the nearest sixteenth', () => {
    expect(inchFraction(47.625)).toBe('1 7/8');
    expect(inchFraction(49.2125)).toBe('1 15/16');
    expect(inchFraction(50.8)).toBe('2');
    expect(inchFraction(12.7)).toBe('1/2');
  });

  it('are the sixteenths from 1 5/8 to 2 1/8 in, and full size, shortest first', () => {
    const choices = barChoices();
    expect(choices.map((choice) => choice.mm)).toEqual([41.3, 42.9, 44.4, 46, 47.6, 49.2, 50, 50.8, 52.4, 54]);
    expect(choices.find((choice) => choice.usual)).toMatchObject({ mm: USUAL_BAR_MM, label: '1 7/8 in (47.6 mm), the usual' });
    expect(choices.find((choice) => choice.mm === 50).label).toBe('50 mm, full size (just under 2 in)');
    // Every one can be saved.
    for (const choice of choices) expect(parseBarMm(choice.mm)).toBe(choice.mm);
  });
});

describe('the length chosen for the bar', () => {
  it('is absent on a fresh device, so the bar is taken as its usual 1 7/8 in: 95.2% of full size', () => {
    const storage = fakeStorage();
    expect(loadBarMm(storage)).toBeNull();
    expect(USUAL_BAR_MM).toBe(47.6);
    expect(loadPrintScale(storage)).toBe(0.952);
    expect(loadPrintScale(null)).toBe(0.952);
    expect(barIsUsual(storage)).toBe(true);
    // 1 7/8 in entered by hand before it was the usual: still the usual.
    saveBarMm(47.6, storage);
    expect(barIsUsual(storage)).toBe(true);
    saveBarMm(50, storage);
    expect(barIsUsual(storage)).toBe(false);
  });

  it('is saved, read back and cleared', () => {
    const storage = fakeStorage();
    expect(saveBarMm('47.5', storage)).toBe(true);
    expect(loadBarMm(storage)).toBe(47.5);
    expect(loadPrintScale(storage)).toBeCloseTo(0.95, 10);
    expect(saveBarMm(50, storage)).toBe(true);
    expect(loadPrintScale(storage)).toBe(1);
    clearBarMm(storage);
    expect(loadBarMm(storage)).toBeNull();
    expect(loadPrintScale(storage)).toBe(0.952);
  });

  it('does not save an unusable measurement', () => {
    const storage = fakeStorage();
    expect(saveBarMm('abc', storage)).toBe(false);
    expect(storage.items.size).toBe(0);
  });

  it('treats a damaged record as absent, and reports a refusal to store', () => {
    const storage = fakeStorage();
    storage.items.set('laserrange.print.v1', '{broken');
    expect(loadBarMm(storage)).toBeNull();
    const refusing = {
      setItem() {
        throw new Error('blocked');
      },
    };
    expect(saveBarMm(47.5, refusing)).toBe(false);
    expect(saveBarMm(47.5, null)).toBe(false);
  });
});

describe('millimetres follow the print scale; scores do not', () => {
  const target = getTarget('lr-10'); // outer ring radius 80 mm at full size
  const hit = (targetX, targetY, score) => ({ tMs: 0, x: 0.5, y: 0.5, targetX, targetY, score, confidence: 1, frames: 1 });
  const hits = [hit(0, 0, 10), hit(0.5, 0, 6)];

  it('group size shrinks with the sheet', () => {
    expect(groupSizeMm(hits, target)).toBeCloseTo(40, 6);
    expect(groupSizeMm(hits, target, 0.95)).toBeCloseTo(38, 6);
  });

  it('a session run on a sheet printed at 95% reports 95% of the millimetres and the same score', () => {
    const full = summarizeSession({ hits, scored: true, targetId: 'lr-10' });
    const small = summarizeSession({ hits, scored: true, targetId: 'lr-10', printScale: 0.95 });
    expect(full.groupMm).toBeCloseTo(40, 6);
    expect(small.groupMm).toBeCloseTo(38, 6);
    expect(small.score).toBe(full.score);
    expect(small.accuracyPct).toBe(full.accuracyPct);
  });
});
