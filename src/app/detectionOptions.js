// The detection settings a session runs with. They are set on the Dev
// settings screen and kept in memory only (app/state.js), so they go back to
// the everyday ones whenever the app is closed and opened again: a test setup
// can never be left on by accident for long.
//
// The session screen does not show them. It only says so when they are not the
// everyday ones.

/** What a session runs with unless Dev settings say otherwise. */
export const EVERYDAY_DETECTION = Object.freeze({ source: 'environment', wall: false, redDelta: 60, dotLimit: 'normal', targetMode: 'auto' });

/** The choices on the Dev settings screen, everyday one first. */
export const DETECTION_CHOICES = Object.freeze({
  // The two test patterns are one source: one sheet, or all of them side by side.
  source: [
    { value: 'environment', label: 'Rear camera' },
    { value: 'synthetic', label: 'Test pattern (simulated)' },
    { value: 'synthetic-wall', label: 'Test pattern: all sheets on a wall' },
  ],
  redDelta: [
    { value: 60, label: 'Normal' },
    { value: 35, label: 'High' },
    { value: 90, label: 'Low' },
  ],
  dotLimit: [
    { value: 'normal', label: 'Normal (1% of view)' },
    { value: 'large', label: 'Large (5% of view)' },
  ],
  targetMode: [
    { value: 'auto', label: 'Find it automatically' },
    { value: 'saved', label: 'Corners placed by hand' },
    { value: 'none', label: 'No target: count only' },
  ],
});

/** The source as the Dev settings list names it: the two test patterns are told apart by `wall`. */
export const sourceChoice = (options) => (options.source === 'synthetic' && options.wall ? 'synthetic-wall' : options.source);

/** Sets the source from the Dev settings list. Changes `options`. */
export function setSourceChoice(options, value) {
  options.source = value === 'synthetic-wall' ? 'synthetic' : value;
  options.wall = value === 'synthetic-wall';
}

const labelOf = (choices, value) => choices.find((choice) => choice.value === value)?.label ?? String(value);

/**
 * The settings that are not the everyday ones, in words: "Source: Test pattern
 * (simulated)", "Sensitivity: High". Empty when a session would run as usual.
 * @param {{ source: string, wall?: boolean, redDelta: number, dotLimit: string, targetMode: string }} options
 * @returns {string[]}
 */
export function unusualDetection(options) {
  const out = [];
  if (sourceChoice(options) !== 'environment') out.push(`Source: ${labelOf(DETECTION_CHOICES.source, sourceChoice(options))}`);
  if (options.redDelta !== EVERYDAY_DETECTION.redDelta) out.push(`Sensitivity: ${labelOf(DETECTION_CHOICES.redDelta, options.redDelta)}`);
  if (options.dotLimit !== EVERYDAY_DETECTION.dotLimit) out.push(`Dot size limit: ${labelOf(DETECTION_CHOICES.dotLimit, options.dotLimit)}`);
  if (options.targetMode !== EVERYDAY_DETECTION.targetMode) out.push(`Target: ${labelOf(DETECTION_CHOICES.targetMode, options.targetMode)}`);
  return out;
}

/** Puts the detection settings back to the everyday ones. Changes `options`. */
export function resetDetection(options) {
  Object.assign(options, EVERYDAY_DETECTION);
}
