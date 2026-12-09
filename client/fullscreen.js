// Fullscreen mode (v1.43.1): a small ⛶ button and the F key hide the browser's address bar and tabs.
// It remembers the choice, so the next page (home -> Bridge game) goes fullscreen again on the first tap.
// iPhones can't do web fullscreen: the button explains "Add to Home Screen", which opens the game with no address bar.
const KEY = 'gk-fs';
const de = document.documentElement;
const reqFn = de.requestFullscreen || de.webkitRequestFullscreen;
const exitFn = document.exitFullscreen || document.webkitExitFullscreen;
const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
const standalone = () => matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone === true;
const touchy = () => matchMedia('(pointer:coarse)').matches;
const pref = (v) => { try { if (v === undefined) return localStorage.getItem(KEY) === '1'; localStorage.setItem(KEY, v ? '1' : '0'); } catch { return false; } };

export function enterFull() {
  if (!reqFn || isFull()) return Promise.resolve(false);
  let p; try { p = reqFn.call(de, { navigationUI: 'hide' }); } catch { return Promise.resolve(false); }
  return Promise.resolve(p).then(() => { if (touchy()) screen.orientation?.lock?.('landscape')?.catch?.(() => {}); return true; }).catch(() => false);
}
export function exitFull() { if (isFull()) try { return Promise.resolve(exitFn.call(document)).catch(() => {}); } catch {} }

export const canFull = () => !!reqFn;
export function toggleFull() { if (isFull()) { pref(false); return exitFull(); } pref(true); return enterFull(); }

export function initFullscreen() {
  if (standalone()) return;             // an installed app is already fullscreen
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) && !reqFn;
  if (!reqFn && !ios) return;           // nothing we can do in this browser
  const b = document.createElement('button');
  b.id = 'fsBtn'; b.type = 'button';
  const toast = document.createElement('div'); toast.id = 'fsTip'; toast.hidden = true;
  toast.textContent = 'For fullscreen on iPhone: tap Share, then "Add to Home Screen", and open Chaos Club from there.';
  document.body.append(b, toast);
  const paint = () => { const f = isFull(); b.textContent = f ? '✕' : '⛶'; const sb = document.getElementById('bFull'); if (sb) sb.textContent = f ? 'Exit fullscreen' : 'Fullscreen'; b.title = b.ariaLabel = f ? 'Exit fullscreen (F or Esc)' : 'Fullscreen (F)'; document.body.classList.toggle('isfull', f); };
  const toggle = () => {
    if (ios) { toast.hidden = false; clearTimeout(toggle.t); toggle.t = setTimeout(() => (toast.hidden = true), 6000); return; }
    toggleFull();
  };
  b.addEventListener('click', toggle);
  addEventListener('keydown', (e) => {
    if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) && !e.target?.isContentEditable) toggle();
  });
  let leaving = false; addEventListener('pagehide', () => { leaving = true; });
  const onChange = () => { paint(); if (!isFull() && !leaving && document.visibilityState === 'visible') pref(false); }; // left on purpose (Esc or ✕)
  document.addEventListener('fullscreenchange', onChange); document.addEventListener('webkitfullscreenchange', onChange);
  // a page change drops fullscreen; the first tap or key on the next page brings it back
  if (pref() && !ios) { const again = () => { removeEventListener('pointerdown', again, true); removeEventListener('keydown', again, true); if (pref()) enterFull(); }; addEventListener('pointerdown', again, true); addEventListener('keydown', again, true); }
  paint();
}
