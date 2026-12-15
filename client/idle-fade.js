// v1.61: menu music fades away after 3 minutes with no input and comes back on the next tap, click or key (council 15 Dec:
// a player idling on a menu should not have to mute the game). Put the returned gain node between the music and the speakers.
// wake() also brings it back, e.g. when a new screen's music starts after a race steered by tilt (no touches).
export const IDLE_MS = 180000;
export const idleTarget = (idleMs, limit = IDLE_MS) => (idleMs >= limit ? 0 : 1);

export function createIdleFade(ctx, { limit = IDLE_MS, now = () => performance.now(), win = typeof window !== 'undefined' ? window : null } = {}) {
  const node = ctx.createGain(); node.gain.value = 1;
  let last = now(), level = 1, timer = null;
  const set = (target, tau) => { if (target === level) return; level = target; node.gain.setTargetAtTime(target, ctx.currentTime, tau); };
  const check = () => set(idleTarget(now() - last, limit), 2.5); // about 6 s to fade out
  const wake = () => { last = now(); set(1, 0.3); };
  if (win) {
    for (const ev of ['pointerdown', 'keydown', 'touchstart', 'wheel']) win.addEventListener(ev, wake, { passive: true, capture: true });
    timer = setInterval(check, 5000);
  }
  return { node, wake, check, level: () => level, stop: () => clearInterval(timer) };
}
