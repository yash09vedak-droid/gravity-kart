// v1.68.1: bot level 1-10, and karts no longer drive through each other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { trackFor, createRace, stepRace, BOT_LEVELS, levelToSkill, skillToLevel, BUMP_LEN, BUMP_WID, TUNE_DEFAULT as T } from '../shared/core.js';
import { Room } from '../server/room.js';

const H = 1 / 120;
const winner = (skill, seed) => {
  const tr = trackFor(0), tune = { ...T, skill }, r = createRace(tr, tune, 8, { humans: 0, seed });
  for (let t = 0; t < 200 * 120 && !r.karts.every((k) => k.finished); t++) stepRace(r, tr, tune, H, {});
  assert.ok(r.karts.every((k) => k.finished), `all finish at skill ${skill}`);
  return Math.min(...r.karts.map((k) => k.finishTime));
};

test('bot levels: ten steps, rising, level 7 is the old default, and they map both ways', () => {
  assert.equal(BOT_LEVELS.length, 10);
  for (let i = 1; i < 10; i++) assert.ok(BOT_LEVELS[i] > BOT_LEVELS[i - 1]);
  assert.equal(levelToSkill(7), T.skill);
  for (let n = 1; n <= 10; n++) assert.equal(skillToLevel(levelToSkill(n)), n);
  assert.equal(levelToSkill(0), levelToSkill(7), 'nonsense falls back to 7'); assert.equal(levelToSkill(99), BOT_LEVELS[9]);
  assert.equal(skillToLevel(0.92), 7); assert.equal(skillToLevel(0.3), 1); assert.equal(skillToLevel(5), 10);
});

test('a higher bot level is a faster field: level 1 is clearly slower than 5, which is slower than 10', () => {
  const w = [1, 5, 10].map((n) => winner(levelToSkill(n), 3));
  assert.ok(w[0] > w[1] + 4 && w[1] > w[2] + 2, `winner times ${w.map((x) => x.toFixed(1))}`);
});

test('the host can set bot skill down to level 1; the room clamps nonsense', () => {
  const room = new Room('TEST', () => {});
  room.setTune({ skill: levelToSkill(1) }); assert.equal(room.settings.tune.skill, levelToSkill(1));
  room.setTune({ skill: 0.05 }); assert.equal(room.settings.tune.skill, 0.4);
  room.setTune({ skill: 9 }); assert.equal(room.settings.tune.skill, 1.1);
});

test('the bump box matches the karts (about 2.5 m x 1.5 m): packs never sit inside each other', () => {
  assert.ok(BUMP_LEN >= 2.2 && BUMP_WID >= 1.4);
  let worst = 0, n = 0;
  for (const seed of [1, 2, 3]) {
    const tr = trackFor(seed % 3), tune = { ...T }, r = createRace(tr, tune, 8, { humans: 0, seed });
    for (let t = 0; t < 70 * 120 && !r.karts.every((k) => k.finished); t++) {
      stepRace(r, tr, tune, H, {});
      if (t % 6) continue;
      for (let i = 0; i < r.karts.length; i++) for (let j = i + 1; j < r.karts.length; j++) {
        const a = r.karts[i], b = r.karts[j]; if (a.fallen > 0 || b.fallen > 0 || a.ghost > 0 || b.ghost > 0 || Math.abs(a.h - b.h) > 0.6) continue;
        const inS = BUMP_LEN - Math.abs(a.s - b.s), inD = BUMP_WID - Math.abs(a.d - b.d);
        if (inS > 0 && inD > 0) worst = Math.max(worst, Math.min(inS * (BUMP_WID / BUMP_LEN), inD)); n++;
      }
    }
  }
  assert.ok(n > 1000 && worst < 0.2, `deepest overlap ${worst.toFixed(2)} m over ${n} samples`);
});
