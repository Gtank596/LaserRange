import { describe, expect, it } from 'vitest';
import { EVERYDAY_DETECTION, resetDetection, setSourceChoice, sourceChoice, unusualDetection } from './detectionOptions.js';

describe('detection settings', () => {
  it('have nothing unusual about them as they come', () => {
    expect(unusualDetection({ ...EVERYDAY_DETECTION })).toEqual([]);
    // A session's options carry more than these; the rest is not the detector's business.
    expect(unusualDetection({ ...EVERYDAY_DETECTION, game: { id: 'call' }, targetId: 'darts' })).toEqual([]);
    // An older state without `wall` is still the everyday one.
    expect(unusualDetection({ source: 'environment', redDelta: 60, dotLimit: 'normal', targetMode: 'auto' })).toEqual([]);
  });

  it('say in words what has been changed', () => {
    expect(unusualDetection({ ...EVERYDAY_DETECTION, redDelta: 35 })).toEqual(['Sensitivity: High']);
    expect(unusualDetection({ source: 'synthetic', wall: true, redDelta: 90, dotLimit: 'large', targetMode: 'none' })).toEqual([
      'Source: Test pattern: all sheets on a wall',
      'Sensitivity: Low',
      'Dot size limit: Large (5% of view)',
      'Target: No target: count only',
    ]);
  });

  it('treat the two test patterns as one source, told apart by the wall', () => {
    const options = { ...EVERYDAY_DETECTION };
    setSourceChoice(options, 'synthetic-wall');
    expect(options).toMatchObject({ source: 'synthetic', wall: true });
    expect(sourceChoice(options)).toBe('synthetic-wall');
    setSourceChoice(options, 'synthetic');
    expect(options).toMatchObject({ source: 'synthetic', wall: false });
    expect(sourceChoice(options)).toBe('synthetic');
    expect(unusualDetection(options)).toEqual(['Source: Test pattern (simulated)']);
  });

  it('go back to the everyday ones, and leave the rest of the options alone', () => {
    const options = { source: 'synthetic', wall: true, redDelta: 35, dotLimit: 'large', targetMode: 'saved', targetId: 'deer' };
    resetDetection(options);
    expect(options).toEqual({ ...EVERYDAY_DETECTION, targetId: 'deer' });
    expect(unusualDetection(options)).toEqual([]);
  });
});
