import test from 'node:test';
import assert from 'node:assert/strict';
import { core, v12, makeSim, H } from './lib/helpers.js';

const FIELDS = ['s', 'd', 'psi', 'v', 'steer', 'brake', 'tuck', 'tip', 'fallen', 'ghost', 'slip', 'falls', 'bump', 'wallHit', 'finished', 'finishTime'];
const snap = (race) => race.karts.map((k) => FIELDS.map((f) => k[f]));

// Scripted human who steers, forces turns, brakes and tucks
const script = (i) => {
  const t = i * H;
  return { steer: [0, 1, 0, -1, 0.4, 0][Math.floor(t / 0.7) % 6], brake: Math.floor(t / 3) % 5 === 4 ? 1 : 0, tuck: Math.floor(t / 2) % 2, assist: t % 20 < 10 };
};

// Competent human: copies a skilled bot's choices, so the player actually overtakes
function autopilot(tr) {
  const o = {}, o2 = {};
  return (p) => {
    const ghost = { ...p, skill: 1.05, noMistake: true, offset: 0, hot: 0, panic: 0 };
    core.botControl(ghost, tr, core.TUNE_DEFAULT, o, o2, 0);
    return { steer: Math.max(-0.9, Math.min(0.9, ghost.steer)), brake: ghost.brake, tuck: ghost.tuck, assist: false };
  };
}

test('full races are tick-for-tick identical to v1.2 (with its heading limit and held-key drift switched back on: v1.42.0 lets karts turn all the way round, v1.47 drifts only with the brake)', (t) => {
  core.LEGACY.headingLimit = true; core.LEGACY.heldKeyDrift = true; core.LEGACY.soft148 = false; core.LEGACY.driftCap = false; core.LEGACY.smallBox = true;
  const tr = core.buildTrack();
  let races = 0, falls = 0, overtakes = 0;
  const pilot = autopilot(tr);
  for (const auto of [false, true])
  for (const bots of [0, 1, 5, 7]) for (const seed of [1, 7, 42, 1234, 99999]) {
    const a = makeSim(v12, tr, bots, seed), b = makeSim(core, tr, bots, seed);
    for (let i = 0; i < 120 * 150; i++) {
      const input = auto ? pilot(a.player) : script(i);
      a.step(input); b.step(input);
      if (i % 12 === 0) { assert.deepEqual(snap(b.race), snap(a.race), `auto ${auto} bots ${bots} seed ${seed} tick ${i}`); assert.equal(b.overtakes(), a.overtakes()); }
      if (a.race.karts.every((k) => k.finished)) break;
    }
    assert.deepEqual(snap(b.race), snap(a.race));
    assert.deepEqual(b.race.order.map((k) => k.id), a.race.order.map((k) => k.id));
    races++; falls += b.race.karts.reduce((n, k) => n + k.falls, 0); overtakes += b.overtakes();
  }
  core.LEGACY.headingLimit = false; core.LEGACY.heldKeyDrift = false; core.LEGACY.soft148 = true; core.LEGACY.driftCap = true; core.LEGACY.smallBox = false;
  t.diagnostic(`${races} races identical (${falls} falls, ${overtakes} human overtakes covered)`);
});
