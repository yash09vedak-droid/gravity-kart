import * as core from '../../shared/core.js';
import * as v12 from '../baseline/core-v1.2.js';

export { core, v12 };
export const H = 1 / 120;

// Straight, unbanked test road with a constant grade
export function straight(grade = 0.075, n = 1229) {
  const z = () => new Float32Array(n), f = (v) => z().fill(v);
  return { n, len: n - 1, px: z(), py: z(), pz: z(), tx: f(1), tz: z(), kap: z(), grade: f(grade), bank: z() };
}

// One adapter so the same scenario drives the v1.2 core and the new one
export function makeSim(c, tr, bots, seed, tune = c.TUNE_DEFAULT) {
  const old = c === v12;
  const rng = core.makeRng(seed);
  const withRng = (fn) => { // v1.2 used Math.random: feed it the same sequence
    if (!old) return fn();
    const real = Math.random; Math.random = rng;
    try { return fn(); } finally { Math.random = real; }
  };
  const race = withRng(() => (old ? c.createRace(tr, tune, bots) : c.createRace(tr, tune, bots, { seed })));
  const player = race.karts[race.karts.length - 1];
  const o = {}, o2 = {}, map = new Map();
  return {
    race, player,
    step(input) {
      map.set(player.id, input);
      withRng(() => (old ? c.stepRace(race, tr, tune, H, input, o, o2) : c.stepRace(race, tr, tune, H, map)));
    },
    overtakes: () => (old ? race.overtakes : player.overtakes),
  };
}

// Light taps at 72 km/h: 0.1 s taps, alternating sides, every 0.5 s, for 3 s
export function tapTest(c, taps = true) {
  const sim = makeSim(c, straight(), 0, 1);
  sim.race.time = 0; sim.race.started = true;
  const p = sim.player; p.s = 100; p.d = 0; p.v = 20;
  for (let i = 0; i < 360; i++) {
    const phase = i % 120;
    const steer = !taps ? 0 : phase < 12 ? 1 : phase >= 60 && phase < 72 ? -1 : 0;
    sim.step({ steer, brake: 0, tuck: 0, assist: true });
  }
  return p.v * 3.6;
}

// Steering held at a fixed value from 72 km/h on a flat straight (walls ignored)
export function holdTest(c, steer, seconds = 2) {
  const tr = straight(0), o = {};
  const k = c.makeKart(0, 100, 0, false, 1); k.v = 20; k.steer = steer;
  for (let i = 1; i <= seconds * 120; i++) {
    k.d = 0; k.psi = 0; c.stepKart(k, tr, c.TUNE_DEFAULT, H, o);
    if (k.falls) return { fellAt: i * H, kmh: k.v * 3.6 };
  }
  return { fellAt: null, kmh: k.v * 3.6 };
}

// Solo bot lap on the real track with a fixed line: 1 inside, 0 middle, -1 outside
export function lineTest(c, line) {
  const tr = c.buildTrack(), o = {}, o2 = {};
  const k = c.makeKart(0, 32, 0, true, 0.92);
  Object.assign(k, { line, offset: 0, noMistake: true, v: 3.5 });
  let t = 0;
  while (k.s < tr.len - c.FINISH_PAD && t < 200) {
    c.botControl(k, tr, c.TUNE_DEFAULT, o, o2, H); c.stepKart(k, tr, c.TUNE_DEFAULT, H, o); t += H;
  }
  return { time: t, falls: k.falls };
}
