// In-memory app state shared between screens. Deliberately tiny: saved
// sessions live in IndexedDB (sessions/store.js), not here.

import { loadCalibration } from '../calibration/store.js';
import { getTarget, loadTargetId } from '../calibration/targets.js';
import { carryOverGame, loadGame } from '../games/games.js';
import { EVERYDAY_DETECTION } from './detectionOptions.js';
import { loadPlayers } from '../games/match.js';
import { loadDistance } from '../sessions/distance.js';

// The target chosen last time, and the game that target was last played with.
const startTarget = getTarget(loadTargetId());
carryOverGame(startTarget);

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
   * What the next session runs with.
   * source, wall, redDelta, dotLimit and targetMode are the detection settings:
   * set on the Dev settings screen, kept only while the app is open, and the
   * everyday ones otherwise (app/detectionOptions.js).
   * targetMode: 'auto' finds the printed target when the session starts,
   * 'saved' uses the corners placed by hand, 'none' counts hits without a target.
   * game: which game the next session plays, and how it is set. Each target remembers its own
   * (games/games.js), so this is the game of the target in targetId: the session screen reads it
   * again whenever the target changes.
   * targetId: which printed target the session looks for.
   * players: one player or two, and how two take turns (games/match.js).
   * distanceYd: how far the person shooting is from the target, in yards, or null until it has been chosen
   * (sessions/distance.js). Remembered on the device.
   * These three are also remembered on the device (games/games.js, calibration/targets.js, games/match.js).
   * @type {{ source: 'environment' | 'synthetic', wall: boolean, redDelta: number, dotLimit: 'normal' | 'large', targetMode: 'auto' | 'saved' | 'none', game: { id: string, ring?: number }, targetId: string, players: ReturnType<typeof loadPlayers> }}
   */
  sessionOptions: { ...EVERYDAY_DETECTION, game: loadGame(undefined, startTarget), targetId: startTarget.id, players: loadPlayers(), distanceYd: loadDistance() },
};
