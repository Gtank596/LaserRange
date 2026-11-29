// In-memory app state shared between screens. Deliberately tiny: saved
// sessions live in IndexedDB (sessions/store.js), not here.

import { loadCalibration } from '../calibration/store.js';
import { loadTargetId } from '../calibration/targets.js';
import { loadGame } from '../games/games.js';
import { loadPlayers } from '../games/match.js';

export const appState = {
  /**
   * The saved target calibration, or null. Loaded from this device's storage
   * at startup and replaced by the calibration screen.
   * @type {import('../calibration/store.js').SavedCalibration | null}
   */
  calibration: loadCalibration(),

  /**
   * Result of the most recent camera check in this page load, or null.
   * @type {null | { source: string, observedFps: number | null, width: number, height: number, at: string }}
   */
  cameraCheck: null,

  /**
   * Choices made on the session screen, kept for the next session in this
   * page load. Defaults are the everyday ones.
   * targetMode: 'auto' finds the printed target when the session starts,
   * 'saved' uses the corners placed by hand, 'none' counts hits without a target.
   * game: which game the next session plays, and how it is set.
   * targetId: which printed target the session looks for.
   * players: one player or two, and how two take turns (games/match.js).
   * These three are also remembered on the device (games/games.js, calibration/targets.js, games/match.js).
   * @type {{ source: 'environment' | 'synthetic', redDelta: number, dotLimit: 'normal' | 'large', targetMode: 'auto' | 'saved' | 'none', game: { id: string, ring?: number }, targetId: string, players: ReturnType<typeof loadPlayers> }}
   */
  sessionOptions: { source: 'environment', redDelta: 60, dotLimit: 'normal', targetMode: 'auto', game: loadGame(), targetId: loadTargetId(), players: loadPlayers() },
};
