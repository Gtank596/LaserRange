import { beforeEach, describe, expect, it } from 'vitest';
import { TARGET_IDS } from '../calibration/targets.js';
import { TUTORIAL_STEPS, tutorialStepHtml } from './screens/tutorial.js';
import { forgetTutorialForTests, hasSeenTutorial, markTutorialSeen, TUTORIAL_VERSION } from './tutorial.js';

/** A stand-in for localStorage. */
function fakeStorage(initial = {}) {
  const items = new Map(Object.entries(initial));
  return {
    items,
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => items.set(key, String(value)),
  };
}

const refusing = {
  getItem() {
    throw new Error('storage is blocked');
  },
  setItem() {
    throw new Error('storage is blocked');
  },
};

describe('whether "How it works" has been shown', () => {
  beforeEach(() => forgetTutorialForTests());

  it('has not been, on a fresh device', () => {
    expect(hasSeenTutorial(fakeStorage())).toBe(false);
  });

  it('is remembered on the device once shown', () => {
    const storage = fakeStorage();
    expect(markTutorialSeen(storage, new Date('2026-11-30T20:00:00Z'))).toBe(true);
    forgetTutorialForTests(); // as if the app had been closed and opened again
    expect(hasSeenTutorial(storage)).toBe(true);
    expect(JSON.parse(storage.items.get('laserrange.tutorial'))).toEqual({ version: TUTORIAL_VERSION, at: '2026-11-30T20:00:00.000Z' });
  });

  it('is kept apart from the welcome, which has its own record', () => {
    expect(hasSeenTutorial(fakeStorage({ 'laserrange.welcome': JSON.stringify({ version: 1, at: '2026-11-27T20:00:00.000Z' }) }))).toBe(false);
  });

  it('treats a damaged record as not shown', () => {
    expect(hasSeenTutorial(fakeStorage({ 'laserrange.tutorial': '{not json' }))).toBe(false);
    expect(hasSeenTutorial(fakeStorage({ 'laserrange.tutorial': '"yes"' }))).toBe(false);
  });

  it('holds for this visit when the browser refuses to store anything, or there is no storage', () => {
    expect(hasSeenTutorial(refusing)).toBe(false);
    expect(markTutorialSeen(refusing)).toBe(false);
    expect(hasSeenTutorial(refusing)).toBe(true);
    forgetTutorialForTests();
    expect(markTutorialSeen(null)).toBe(false);
    expect(hasSeenTutorial(null)).toBe(true);
  });
});

/** What a step says: its markup with the tags taken out. */
const wordsOf = (html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').replace(/ ([,.:])/g, '$1').trim();
const everyStep = TUTORIAL_STEPS.map((step, i) => tutorialStepHtml(i));
const allWords = everyStep.map(wordsOf).join(' ');
// What is read aloud in place of the pictures counts as what the tutorial says.
const allLabels = everyStep.join(' ').match(/aria-label="[^"]*"/g).join(' ');

describe('what "How it works" says', () => {
  it('goes from printing a target to what to try when shots are not counting', () => {
    expect(TUTORIAL_STEPS.map((step) => step.id)).toEqual(['print', 'phone', 'choose', 'shoot', 'review', 'trouble']);
    expect(new Set(TUTORIAL_STEPS.map((step) => step.title)).size).toBe(TUTORIAL_STEPS.length);
  });

  it('gives every step a picture, a heading and something to read', () => {
    everyStep.forEach((html, i) => {
      expect(html).toContain(`<h2 class="tutorial__title" id="t-title">${TUTORIAL_STEPS[i].title}</h2>`);
      expect(html).toMatch(/<div class="tutorial__figure">\s*<(div|svg)/);
      expect(wordsOf(TUTORIAL_STEPS[i].body()).length).toBeGreaterThan(60);
    });
  });

  it('keeps each step short', () => {
    for (const step of TUTORIAL_STEPS) expect(wordsOf(step.body()).split(' ').length).toBeLessThan(75);
  });

  it('does not repeat the welcome’s safety reminder, and says nothing about a firearm', () => {
    for (const text of [allWords, allLabels]) {
      expect(text).not.toMatch(/firearm|pistol|gun\b|glock|unloaded|\bloaded|\bsafe\b|safety|trigger|ammunition|\beyes?\b/i);
    }
  });

  it('does not say how the cartridge is set off', () => {
    expect(allWords).not.toMatch(/\bfire\b|firing|chamber|dry[- ]fire|pull/i);
    expect(allWords).toContain('every flash from the cartridge that lands on the sheet is a shot');
  });

  it('says how many targets there are, from the list of them', () => {
    expect(wordsOf(tutorialStepHtml(0))).toContain(`Print any of the ${TARGET_IDS.length} targets`);
  });

  it('uses the app’s own words for a hit and a miss', () => {
    const shoot = wordsOf(tutorialStepHtml(3));
    expect(shoot).toContain('A shot on the target is a hit, drawn as a dot.');
    expect(shoot).toContain('A shot on the sheet but off the target is a miss, drawn as an open ring.');
  });

  it('labels its example result as a sample', () => {
    const review = tutorialStepHtml(4);
    expect(review).toContain('<span class="tag">Sample</span>');
    expect(review).toContain('aria-label="A sample result, not from a real session"');
    // The sample has a miss in it, shown under the hits as it is after a session.
    expect(review).toContain('<span class="stat__note">1 miss</span>');
  });

  it('points only at screens that exist', () => {
    const links = everyStep.join(' ').match(/href="#\/[a-z]*/g).map((link) => link.slice(8));
    expect([...new Set(links)].sort()).toEqual(['history', 'print']);
  });
});
