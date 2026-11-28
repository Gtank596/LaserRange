import { icons } from '../../ui/icons.js';
import { attachBuildFooter, buildFooterHtml } from '../build.js';

// Dev settings: the tools used to build and test the app, kept off the
// dashboard. Nothing here is needed to run a session.

export function devScreen(root) {
  root.innerHTML = `
    <main class="screen">
      <header class="app-bar"><a class="back-link" href="#/">${icons.back}Home</a></header>
      <h1 class="screen-title">Dev settings</h1>
      <p class="lede">Tools for building and testing the app. Nothing here is needed to run a session.</p>

      <a class="row-link" href="#/camera">
        ${icons.camera}
        <span class="row-link__text">Camera check<small>Measure real frame timing on this device</small></span>
        ${icons.forward}
      </a>

      <a class="row-link" href="#/lab">
        ${icons.pulse}
        <span class="row-link__text">Detection lab<small>Try flash detection and read its measurements</small></span>
        ${icons.forward}
      </a>

      <a class="row-link" href="#/card">
        ${icons.gift}
        <span class="row-link__text">Gift card<small>A card to print, with the code that opens the app</small></span>
        ${icons.forward}
      </a>

      ${buildFooterHtml}
    </main>`;

  attachBuildFooter(root);
}
