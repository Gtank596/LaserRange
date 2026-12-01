// Remembers whether the tutorial ("How it works") has been shown on this
// device. It is offered once, straight after the first-run welcome, and can be
// opened from the dashboard at any time after that.
//
// Unlike the welcome it is never forced: it holds no safety reminder, only how
// to use the app, so someone who leaves it half read is not sent back to it.

export const TUTORIAL_VERSION = 1;
const KEY = 'laserrange.tutorial';

const deviceStorage = () => (typeof localStorage === 'undefined' ? null : localStorage);

// When the browser refuses to store anything, it still counts as shown until
// the page is closed.
let shownThisVisit = false;

/** @param {Pick<Storage, 'getItem'> | null} [storage] */
export function hasSeenTutorial(storage = deviceStorage()) {
  if (shownThisVisit) return true;
  try {
    return JSON.parse(storage?.getItem(KEY) ?? 'null')?.version === TUTORIAL_VERSION;
  } catch {
    return false;
  }
}

/**
 * @param {Pick<Storage, 'setItem'> | null} [storage]
 * @returns {boolean} false if the browser refused to store it; it is then remembered for this visit only
 */
export function markTutorialSeen(storage = deviceStorage(), now = new Date()) {
  shownThisVisit = true;
  try {
    if (!storage) return false;
    storage.setItem(KEY, JSON.stringify({ version: TUTORIAL_VERSION, at: now.toISOString() }));
    return true;
  } catch {
    return false;
  }
}

/** For tests: forget that it was shown this visit. */
export function forgetTutorialForTests() {
  shownThisVisit = false;
}
