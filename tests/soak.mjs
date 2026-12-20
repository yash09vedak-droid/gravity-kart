// v1.47: a headless test drive of every track and length. Bots plus one "keyboard player" (the bots' own line, pressed as
// on/off keys) race to the end while every tick is watched for glitches. It fails on real faults (numbers going bad, teleports,
// karts through walls, karts stuck, a held key drifting) and prints the rest (tip-overs, hard wall hits) as a baseline.
import test from 'node:test';
import assert from 'node:assert/strict';
import { trackFor, createRace, stepRace, botControl, TUNE_DEFAULT as T, LEGACY } from '../shared/core.js';
import { TRACKS, lengthsOf } from '../shared/tracks.js';

const H = 1 / 120;
// strict (v1.48): nobody makes a mistake (bots never "go in hot") and the keyboard player lets go of the key once the kart has turned as much as the
// line asks, as a person does. A held key to full lock tips a kart in a tight corner by design, so the first (report-only) pass still holds it down.
function drive(id, L, seed = 7, strict = false) {
  const tr = trackFor(id, { length: L }), race = createRace(tr, { ...T, bots: 3 }, 3, { humans: 1, seed });
  const me = race.karts.find((k) => !k.isBot), o = {}, o2 = {}, inputs = new Map();
  if (strict) for (const k of race.karts) k.noMistake = true;
  const st = { teleports: 0, nan: 0, through: 0, stuck: 0, heldDrift: 0, tips: 0, offs: 0, botTips: 0, botOffs: 0, hardWalls: 0, maxH: 0, ticks: 0 };
  const prev = race.karts.map((k) => ({ s: k.s, d: k.d, fallen: k.fallen, falls: k.falls, still: 0, steer: 0 }));
  const limit = Math.max(240, tr.len / 9) * 120;
  while (!race.karts.every((k) => k.finished) && st.ticks < limit) {
    // the keyboard player: ask the bot brain what it would do, then press keys (full left / right / none, brake on / off)
    const ghost = { ...me, rng: () => 0.5, hot: 0, noMistake: true }; botControl(ghost, tr, T, o, o2, 0);
    const want = Math.abs(ghost.steer) > 0.3 ? Math.sign(ghost.steer) : 0;
    const key = strict && want && Math.sign(me.steer) === want && Math.abs(me.steer) >= Math.min(Math.abs(ghost.steer), 1) - 0.02 ? 0 : want;
    inputs.set(me.id, { steer: key, brake: ghost.brake > 0.3 ? 1 : 0, tuck: ghost.tuck, assist: false });
    stepRace(race, tr, T, H, inputs); st.ticks++;
    race.karts.forEach((k, i) => {
      const p = prev[i];
      for (const f of ['s', 'd', 'v', 'psi', 'h']) if (!Number.isFinite(k[f])) st.nan++;
      const respawned = k.fallen !== p.fallen && (k.fallen === 0 || p.fallen === 0);
      if (!respawned && !(tr.snow && p.fly) && !k.finished && (Math.abs(k.s - p.s) > Math.abs(k.v) * H + 0.5 || Math.abs(k.d - p.d) > Math.abs(k.v) * H + 0.5)) st.teleports++;
      if (!k.over && !(k.h > 0.6) && !k.finished && !(k.fallen > 0) && Math.abs(k.d) > (tr.halfW || 4.2) + 0.05) st.through++;
      if (race.started && !k.finished && !(k.fallen > 0) && Math.abs(k.v) < 0.5) { if (++p.still > 120 * 6) { st.stuck++; p.still = -1e9; } } else p.still = Math.min(p.still, 0);
      if (k === me && Math.abs(k.steer) > 1.001 && Math.abs(k.steer) > Math.abs(p.steer) && !(inputs.get(me.id).brake > 0.5)) st.heldDrift++; // past full lock and still growing, with no brake
      if (k.falls > p.falls) { if (k.out) { st.offs++; if (k.isBot) st.botOffs++; } else { st.tips++; if (k.isBot) st.botTips++; } }
      if (k.wallHit > 12) st.hardWalls++;
      st.maxH = Math.max(st.maxH, k.h || 0);
      p.s = k.s; p.fly = k.fly ? 360 : Math.max(0, (p.fly | 0) - 1); p.d = k.d; p.fallen = k.fallen; p.falls = k.falls; p.steer = k.steer;
    });
  }
  st.finished = race.karts.every((k) => k.finished); st.time = Math.round(st.ticks / 120);
  return st;
}

test('test drive: every track and length, bots plus a keyboard player, no glitches', (t) => {
  for (let id = 0; id < TRACKS.length; id++) for (const L of lengthsOf(id)) {
    const r = drive(id, L), name = `${TRACKS[id].name} ${L}x`;
    t.diagnostic(`${name.padEnd(17)} ${String(r.time).padStart(4)} s  tips ${r.tips}  off-road ${r.offs}  hard wall hits ${r.hardWalls}  max air ${r.maxH.toFixed(1)} m`);
    assert.ok(r.finished, `${name}: not everyone finished`);
    assert.equal(r.nan, 0, `${name}: a number went bad`);
    assert.equal(r.teleports, 0, `${name}: a kart jumped`);
    assert.equal(r.through, 0, `${name}: a kart went through a wall`);
    assert.equal(r.stuck, 0, `${name}: a kart got stuck`);
    if (!LEGACY.heldKeyDrift) assert.equal(r.heldDrift, 0, `${name}: a held key made the kart drift`); // v1.47.1 restored the original held-key steering
  }
});

test('strict test drive: with no mistakes, no bot tips or leaves the road on any track or length', (t) => {
  for (let id = 0; id < TRACKS.length; id++) for (const L of lengthsOf(id)) {
    const r = drive(id, L, 7, true), name = `${TRACKS[id].name} ${L}x`;
    t.diagnostic(`${name.padEnd(17)} ${String(r.time).padStart(4)} s  bots: tips ${r.botTips} off-road ${r.botOffs}  keyboard player: tips ${r.tips - r.botTips} off-road ${r.offs - r.botOffs}  hard wall hits ${r.hardWalls}`);
    assert.ok(r.finished, `${name}: not everyone finished`);
    assert.equal(r.botTips, 0, `${name}: a bot tipped over`); // the keyboard player is report-only: a digital key flicks full lock, which tips or throws it at speed
    assert.equal(r.botOffs, 0, `${name}: a bot left the road`);
    assert.equal(r.hardWalls, 0, `${name}: a hard wall hit`);
  }
});
