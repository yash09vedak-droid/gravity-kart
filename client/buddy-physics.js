// Blob Buddy body physics: springs for squash/stretch, lean, floppy arms, bouncing eyes, blinking,
// and a cartoon ragdoll tumble when knocked off. Looks only: the game rules live in shared/bridge.js and never read this,
// so online play stays the same on every screen. Pure maths, no three.js (tested in node: tests/buddy-physics.mjs).

const spring = (s, target, k, c, dt) => { s.v += (-k * (s.x - target) - c * s.v) * dt; s.x += s.v * dt; };
const S = (x = 0) => ({ x, v: 0 });
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function createRig(seed = 1) {
  let r = seed * 9301 + 49297;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  return {
    rnd, t: rnd() * 10, phase: rnd() * 6,
    squash: S(1), leanX: S(), leanZ: S(), bob: S(), eye: S(), pop: S(1), tilt: S(),
    arm: [{ x: S(), z: S() }, { x: S(), z: S() }], leg: [S(), S()],
    blink: 0, nextBlink: 1 + rnd() * 3, wasAir: false, wasFall: false, lastVy: 0, cheer: 0,
    tumble: { on: false, rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0 },
  };
}

// one-off kicks from game events
export function kick(rig, kind, dir = 0) {
  switch (kind) {
    case 'jump': rig.squash.v += 3.2; rig.arm.forEach((a) => (a.z.v += 9)); break;
    case 'land': rig.squash.v -= 3.5; rig.eye.v -= 1.2; break;
    case 'hit': rig.leanZ.v += (dir || 1) * 9; rig.leanX.v -= 4; rig.squash.v -= 2.5; rig.eye.v += 1.5; rig.arm.forEach((a, i) => { a.z.v += 14; a.x.v += (i ? 1 : -1) * 6; }); break;
    case 'fire': rig.leanX.v -= 3; rig.squash.v -= 1.2; break;
    case 'cheer': rig.cheer = 0.9; rig.squash.v += 2.5; break;
    case 'mat': rig.squash.v -= 6; rig.eye.v -= 2; rig.tumble.wx *= 0.5; rig.tumble.wz *= 0.5; break;
    case 'respawn': rig.pop.x = 0.25; rig.pop.v = 0; rig.tumble.on = false; rig.tumble.rx = rig.tumble.ry = rig.tumble.rz = 0; break;
  }
}

// state: { speed (m/s, signed), air, vy, steer, falling, dive (0 none, 1 flying, 2 sliding, 3 getting up), accel (m/s²) }
// returns the pose to put on the model
export function stepRig(rig, dtAll, st) {
  const P = { squash: 1, leanX: 0, leanZ: 0, bob: 0, arms: [[0, 0], [0, 0]], legs: [0, 0], eyeY: 0, blink: 1, scale: 1, tumble: [0, 0, 0], prop: 0, tilt: 0 };
  let left = Math.min(0.1, dtAll);
  while (left > 1e-6) {
    const dt = Math.min(left, 1 / 90); left -= dt; rig.t += dt;
    const sp = Math.abs(st.speed || 0), run = clamp(sp / 3.2, 0, 1), dir = Math.sign(st.speed || 0) || 1;
    // events detected from the state
    const diving = st.dive === 1 || st.dive === 2;
    if (st.air && !rig.wasAir && !st.falling && !diving) kick(rig, 'jump');
    if (!st.air && rig.wasAir && !st.falling) { kick(rig, 'land'); if (rig.lastVy < -5) rig.squash.v -= 2; } // harder landings squash more
    if (st.falling && !rig.wasFall) { const T = rig.tumble; T.on = true; T.wx = (rig.rnd() < 0.5 ? -1 : 1) * (5 + rig.rnd() * 4); T.wy = (rig.rnd() - 0.5) * 6; T.wz = (rig.rnd() - 0.5) * 10; }
    if (st.falling && rig.lastVy < -1 && st.vy >= 0) kick(rig, 'mat'); // bounced on the crash mat
    rig.wasAir = !!st.air; rig.wasFall = !!st.falling; rig.lastVy = st.vy || 0;
    // gait
    rig.phase += dt * (2.2 + sp * 3.3);
    const swing = st.air || st.falling || st.dive ? 0 : Math.sin(rig.phase) * run * 0.95 * dir;
    // body springs
    const breathe = 1 + Math.sin(rig.t * 2.1) * 0.018 * (1 - run);
    const sqT = st.falling ? 1 : st.air ? (st.vy > 0 ? 1.1 : 0.96) : breathe - Math.abs(Math.cos(rig.phase)) * 0.05 * run;
    spring(rig.squash, sqT, 260, 9, dt);
    spring(rig.leanX, -0.16 * run * dir - (rig.cheer > 0 ? 0.15 : 0) - clamp((st.accel || 0) * 0.025, -0.25, 0.25), 120, 11, dt); // leans into speeding up, back when braking
    spring(rig.tilt, diving ? 1.42 : 0, diving ? 220 : 90, diving ? 20 : 13, dt); // dive: flat on the belly
    spring(rig.leanZ, (st.steer || 0) * -0.14, 140, 8, dt);
    spring(rig.bob, st.air || st.falling ? 0 : Math.abs(Math.sin(rig.phase)) * 0.06 * run, 300, 22, dt);
    spring(rig.eye, 0, 220, 6, dt);
    spring(rig.pop, 1, 180, 10, dt);
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1, a = rig.arm[i];
      let tx = -swing * 0.9 * (i ? -1 : 1), tz = 0.15 + run * 0.2;
      if (st.air && !st.falling) tz = 1.6, tx = -0.6;
      if (rig.cheer > 0) tz = 2.5, tx = -0.4;
      if (st.falling) { tz = 1.2 + Math.sin(rig.t * 17 + i * 2) * 1.2; tx = Math.sin(rig.t * 13 + i) * 1.4; }
      if (diving) { tx = -2.9; tz = 0.25; } // arms stretched out ahead
      spring(a.x, tx, 160, 7, dt); spring(a.z, tz, 160, 6, dt);
      const legT = diving ? 0.35 + Math.sin(rig.t * 20 + i * 3) * (st.dive === 1 ? 0.25 : 0.05) : st.falling ? Math.sin(rig.t * 15 + i * 3) * 1.0 : st.air ? (i ? 0.5 : -0.7) : swing * (i ? -1 : 1);
      spring(rig.leg[i], legT, 300, 16, dt);
    }
    if (rig.cheer > 0) rig.cheer -= dt;
    // blink every few seconds
    rig.nextBlink -= dt; if (rig.nextBlink <= 0) { rig.blink = 0.14; rig.nextBlink = 1.8 + rig.rnd() * 3.5; }
    if (rig.blink > 0) rig.blink -= dt;
    // tumble
    const T = rig.tumble;
    if (T.on) { T.rx += T.wx * dt; T.ry += T.wy * dt; T.rz += T.wz * dt; const d = Math.exp(-0.6 * dt); T.wx *= d; T.wy *= d; T.wz *= d; }
  }
  const sq = clamp(rig.squash.x, 0.55, 1.5);
  P.squash = sq; P.leanX = clamp(rig.leanX.x, -1, 1); P.leanZ = clamp(rig.leanZ.x, -1, 1); P.bob = rig.bob.x;
  P.arms = rig.arm.map((a, i) => [clamp(a.x.x, -2.5, 2.5), (i ? 1 : -1) * clamp(a.z.x, -0.6, 2.8)]); // z: left arm out = negative, right arm out = positive
  P.legs = rig.leg.map((l) => clamp(l.x, -1.4, 1.4)); P.eyeY = clamp(rig.eye.x, -0.12, 0.12);
  P.blink = rig.blink > 0 ? 0.12 : 1; P.scale = clamp(rig.pop.x, 0.2, 1.4);
  P.tumble = rig.tumble.on ? [rig.tumble.rx, rig.tumble.ry, rig.tumble.rz] : [0, 0, 0];
  P.prop = rig.t * (8 + Math.abs(st.speed || 0) * 6); P.tilt = clamp(rig.tilt.x, -0.3, 1.7);
  return P;
}
