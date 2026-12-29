// v1.59: GTA-style mouse camera, shared by all three games. Mouse right turns the view right, mouse up looks up.
// Settings (shared gk-settings, so one choice covers every game): mouseInv 'off' | 'on' (invert up/down), mouseSpd 'slow' | 'normal' | 'fast'.
export const MOUSE_SPEEDS = { slow: 0.55, normal: 1, fast: 1.7 };
// Mouse movement (pixels) -> look change in radians: yaw + = look right, pitch + = look up.
// v1.84.0: while the mouse is captured, Chrome on Windows sometimes reports a false move of about half a window (the hidden pointer reached the
// edge and was put back), which spun the camera. steady() drops such a jump: far bigger than any hand movement in one event AND far bigger than
// the moves just before it. A real fast flick builds up over several events, so it passes.
export function createSteady(width = () => (typeof innerWidth === 'number' ? innerWidth : 1280)) {
  const recent = { x: 0, y: 0 };
  const one = (k, d) => { const a = Math.abs(d), lim = Math.max(200, width() * 0.22), bad = a > lim && a > recent[k] * 3 + 40; recent[k] = recent[k] * 0.6 + Math.min(a, lim) * 0.4; return bad ? 0 : d; };
  return (dx, dy) => { const x = one('x', dx), y = one('y', dy); return x !== dx || y !== dy ? [0, 0] : [x, y]; };
}
const steady = createSteady();
export function mouseDelta(e, S, base = 0.0022) {
  const k = MOUSE_SPEEDS[S?.mouseSpd] || 1, inv = S?.mouseInv === 'on';
  const [mx, my] = steady(e.movementX || 0, e.movementY || 0);
  return { yaw: mx * base * k, pitch: (inv ? 1 : -1) * my * base * 0.85 * k };
}
// An orbit camera for the kart games: click the game view to capture the mouse, move it to look round your kart, Esc frees it.
// Like GTA driving, the view eases back behind you once the mouse has been still for `idle` seconds.
// getS() -> settings; active() -> true while you are driving. Read o.yaw / o.pitch each frame; call o.tick(dt) once a frame.
export function createOrbit(el, getS, active, { yawMax = 2.6, pitchMin = -0.5, pitchMax = 0.45, idle = 1.5 } = {}) {
  const o = { yaw: 0, pitch: 0, quiet: 99, locked: () => document.pointerLockElement === el };
  el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button === 0 && active() && !o.locked()) el.requestPointerLock?.(); });
  document.addEventListener('mousemove', (e) => {
    if (!o.locked() || !active() || (!e.movementX && !e.movementY)) return; // zero moves (sent while the mouse is captured) do not count
    const d = mouseDelta(e, getS());
    o.yaw = Math.max(-yawMax, Math.min(yawMax, o.yaw + d.yaw)); o.pitch = Math.max(pitchMin, Math.min(pitchMax, o.pitch + d.pitch)); o.quiet = 0;
  });
  o.tick = (dt) => {
    o.quiet += dt;
    if (!active() && o.locked()) document.exitPointerLock?.(); // race over: give the mouse back for the menus
    if (!active() || o.quiet > idle) { const k = Math.exp(-dt * 3); o.yaw *= k; o.pitch *= k; if (Math.abs(o.yaw) < 1e-3) o.yaw = 0; if (Math.abs(o.pitch) < 1e-3) o.pitch = 0; }
  };
  o.moving = () => o.quiet < 0.3; // the mouse is being moved right now: the camera follows it tightly
  return o;
}
