// Small inline icon set. Icons are decorative (aria-hidden); every status that
// uses one also carries text, so nothing is communicated by icon or colour alone.

const stroke = (body) =>
  `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;

export const icons = {
  logo: stroke('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/>'),
  print: stroke('<path d="M7 8V4h10v4"/><rect x="3.5" y="8" width="17" height="8.5" rx="1.5"/><path d="M7 13.5h10V20H7z"/>'),
  gift: stroke('<rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M3 9h18"/><path d="M12 9v11"/><path d="M12 9c-2.5 0-4.5-1-4.5-2.8S10 3.6 12 9c2-5.4 4.5-4.6 4.5-2.8S14.5 9 12 9z"/>'),
  check: stroke('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  circle: stroke('<circle cx="12" cy="12" r="8" stroke-dasharray="3 3.3"/>'),
  alert: stroke('<path d="M12 3.5L2.5 20h19L12 3.5z"/><path d="M12 10v4.5"/><path d="M12 17.3v.2"/>'),
  info: stroke('<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><path d="M12 7.3v.2"/>'),
  play: stroke('<path d="M7 4.5v15l12-7.5-12-7.5z" fill="currentColor"/>'),
  stop: stroke('<rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor"/>'),
  pause: stroke('<rect x="6.5" y="5.5" width="3.5" height="13" rx="1" fill="currentColor"/><rect x="14" y="5.5" width="3.5" height="13" rx="1" fill="currentColor"/>'),
  clock: stroke('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>'),
  camera: stroke('<path d="M3 8.5a2 2 0 0 1 2-2h2.2l1.4-2h6.8l1.4 2H19a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8.5z"/><circle cx="12" cy="13" r="3.6"/>'),
  back: stroke('<path d="M15 5l-7 7 7 7"/>'),
  forward: stroke('<path d="M9 5l7 7-7 7"/>'),
  flask: stroke('<path d="M9 3h6"/><path d="M10 3v6l-5.2 9a2 2 0 0 0 1.7 3h11a2 2 0 0 0 1.7-3L14 9V3"/><path d="M7.5 15h9"/>'),
  copy: stroke('<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M5 15.5V6.5a2 2 0 0 1 2-2h8.5"/>'),
  target: stroke('<circle cx="12" cy="12" r="8"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>'),
  pulse: stroke('<path d="M3 12h4l2.5-6 4 12 2.5-6h5"/>'),
  search: stroke('<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>'),
  trash: stroke('<path d="M4.5 7h15"/><path d="M9.5 7V4.5h5V7"/><path d="M6.5 7l1 12.5h9l1-12.5"/><path d="M10 10.5v6"/><path d="M14 10.5v6"/>'),
  book: stroke('<path d="M12 6.5C10 5 7 4.6 3.5 5v13.5c3.5-.4 6.5 0 8.5 1.5 2-1.5 5-1.9 8.5-1.5V5c-3.5-.4-6.5 0-8.5 1.5z"/><path d="M12 6.5V20"/>'),
  trophy: stroke('<path d="M8 4h8v5a4 4 0 0 1-8 0V4z"/><path d="M8 5.5H5a2.6 2.6 0 0 0 3.2 3.6"/><path d="M16 5.5h3a2.6 2.6 0 0 1-3.2 3.6"/><path d="M12 13v3.5"/><path d="M8.5 20h7"/><path d="M10 16.5h4V20h-4z"/>'),
};
