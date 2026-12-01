import './styles/app.css';
import { startRouter } from './app/router.js';
import { calibrateScreen } from './app/screens/calibrate.js';
import { cameraScreen } from './app/screens/camera.js';
import { cardScreen } from './app/screens/card.js';
import { devScreen } from './app/screens/dev.js';
import { historyScreen, sessionDetailScreen } from './app/screens/history.js';
import { homeScreen } from './app/screens/home.js';
import { labScreen } from './app/screens/lab.js';
import { printScreen } from './app/screens/print.js';
import { sessionScreen } from './app/screens/session.js';
import { tutorialScreen } from './app/screens/tutorial.js';
import { welcomeScreen } from './app/screens/welcome.js';
import { hasSeenWelcome } from './app/welcome.js';
import { registerServiceWorker } from './pwa/register.js';

registerServiceWorker();

startRouter(document.getElementById('app'), {
  '': homeScreen,
  calibrate: calibrateScreen,
  print: printScreen,
  dev: devScreen,
  card: cardScreen,
  camera: cameraScreen,
  lab: labScreen,
  session: sessionScreen,
  // #/history is the list; #/history/<id> is one session.
  history: (root, id) => (id ? sessionDetailScreen(root, id) : historyScreen(root)),
  welcome: welcomeScreen,
  // #/tutorial is its first step; #/tutorial/<n> is step n.
  tutorial: tutorialScreen,
}, {
  // Until the welcome and its safety reminder have been acknowledged on this
  // device, they are shown in place of every screen.
  gate: () => (hasSeenWelcome() ? null : welcomeScreen),
});
