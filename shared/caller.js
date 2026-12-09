// The Caller (v1.42.5): the scared marshal Buddy who starts a Gravity race, now with hit physics.
// Render-free, track coordinates (s along the road, d across it, h above it). Looks only: a hit never changes a kart,
// so the server's race stays authoritative and every client can run its own Caller from the karts it sees.
export const CALLER = {
  s: 38,        // where he stands: 6 m ahead of the front row (s = 32); karts start with a 3.5 m/s push
  run: 2.8,     // m/s scramble to the wall: front karts in their start lanes just miss, karts that swerve to his side hit him
  delay: 0.3,   // s after GO before he runs (the arm swing takes 0.16 s)
  jumpT: 0.72, hop: 1.0, out: 2.0, // the vault over the wall
  r: 0.4,       // body radius for walls
  hitW: 0.95,   // |d| gap that counts as a hit (half a kart + his body)
  hitH: 0.9,    // a kart can't hit him if he is higher than this above it
  getUp: 1.6,   // s lying down before he gets up and runs again
  wallTop: 0.55, g: 9.81, cool: 0.45,
};

export function createCaller(seed, hw) {
  return { mode: 'stand', s: CALLER.s, d: 0, h: 0, vs: 0, vd: 0, vh: 0, side: (seed & 1) ? 1 : -1, hw, rot: 0, spin: 0, roll: 0, rest: 0, t0: 0, hits: 0, cool: new Map() };
}

const hittable = (c) => c.mode === 'stand' || c.mode === 'run' || c.mode === 'down' || c.mode === 'fly' || (c.mode === 'vault' && c.h < CALLER.hitH);

// Advance by dt at race time t. karts: [{ id, s, d, v, h }]. Returns the hits this step: [{ id, v }].
export function stepCaller(c, t, dt, karts) {
  const K = CALLER, hw = c.hw, hits = [];
  if (t < 0) return hits;
  for (const [id, until] of c.cool) if (until <= t) c.cool.delete(id);
  switch (c.mode) {
    case 'stand': if (t >= K.delay) { c.mode = 'run'; } break;
    case 'run': {
      c.d += c.side * K.run * dt;
      if (Math.abs(c.d) >= hw - 0.2) { c.d = c.side * (hw - 0.2); c.mode = 'vault'; c.t0 = t; }
      break;
    }
    case 'vault': {
      const u = Math.min(1, (t - c.t0) / K.jumpT);
      c.d = c.side * ((hw - 0.2) + (K.out + 0.2) * u); c.h = K.hop * 4 * u * (1 - u);
      if (u >= 1) { c.mode = 'safe'; c.h = 0; }
      break;
    }
    case 'fly': {
      const inside = Math.abs(c.d) < hw;
      c.vh -= K.g * dt; c.s += c.vs * dt; c.d += c.vd * dt; c.h += c.vh * dt; c.rot += c.spin * dt;
      if (inside && Math.abs(c.d) > hw - K.r) {
        if (c.h < K.wallTop) { c.d = Math.sign(c.d) * (hw - K.r); c.vd = -c.vd * 0.4; c.spin *= -0.6; } // bounces off the barrier
        // else he sails over it
      }
      if (c.h <= 0) {
        c.h = 0;
        if (Math.abs(c.d) >= hw) { c.mode = 'out'; c.vh = 0; c.rest = 0; c.d = Math.sign(c.d) * Math.min(Math.abs(c.d), hw + 2.5); } // lands in the bushes
        else if (c.vh < -2.2) { c.vh = -c.vh * 0.35; c.vs *= 0.6; c.vd *= 0.6; c.spin *= 0.5; } // bounces on the concrete
        else { c.mode = 'down'; c.vh = 0; c.rest = 0; }
      }
      break;
    }
    case 'down': { // flat on the road, sliding to a stop: karts behind can hit him again
      const sp = Math.hypot(c.vs, c.vd), dec = 7 * dt;
      if (sp > dec) { c.vs -= c.vs / sp * dec; c.vd -= c.vd / sp * dec; } else { c.vs = 0; c.vd = 0; }
      c.s += c.vs * dt; c.d += c.vd * dt; c.d = Math.max(-(hw - K.r), Math.min(hw - K.r, c.d));
      c.rest += dt; c.rot = 0;
      if (c.rest >= K.getUp) { c.mode = 'run'; c.side = c.d === 0 ? c.side : Math.sign(c.d); } // up, dizzy, and off to the nearest wall
      break;
    }
    case 'out': c.rest += dt; if (c.rest >= K.getUp) c.mode = 'safe'; break;
  }
  if (!hittable(c)) return hits;
  for (const k of karts) {
    if (c.cool.has(k.id) || !(k.v > 0.5)) continue;
    const ds = c.s - k.s, dd = c.d - k.d;
    if (ds < -0.9 || ds > 1.3 || Math.abs(dd) > K.hitW || (k.h || 0) + K.hitH < c.h) continue;
    // Hit. The nearer the kart's edge, the more he flies sideways: from the outer edge he goes over the wall,
    // from the middle he flies ahead and lands on the road for the karts behind.
    const off = Math.max(-1, Math.min(1, dd / K.hitW)) || (k.d > 0 ? -0.3 : 0.3);
    const v = k.v;
    c.mode = 'fly'; c.s = Math.max(c.s, k.s + 1.0);
    c.vs = v * 1.2 + 1.5; c.vd = off * (3 + v * 0.5); c.vh = 4 + v * 0.2;
    c.spin = (7 + v * 0.5) * (off >= 0 ? 1 : -1); c.roll = off;
    c.hits++; c.cool.set(k.id, t + K.cool);
    hits.push({ id: k.id, v });
    break;
  }
  return hits;
}
