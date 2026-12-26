// v1.79.0: the CrazyGames rules check (tools/cg/rules.mjs), and that the CrazyGames switch is off for our own site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, mkdir, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { checkBuild } from '../tools/cg/rules.mjs';

const HEAD = '<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>';
async function build(files) { const d = await mkdtemp(path.join(os.tmpdir(), 'cg-')); for (const [f, s] of Object.entries(files)) { await mkdir(path.dirname(path.join(d, f)), { recursive: true }); await writeFile(path.join(d, f), s); } return d; }

test('a clean build passes', async () => {
  assert.deepEqual(await checkBuild(await build({ 'index.html': HEAD + '<script src="./assets/a.js"></script>', 'assets/a.js': 'let a = 1' })), []);
});
test('each forbidden thing stops the build', async () => {
  for (const bad of ['el.requestFullscreen()', '"Add to Home Screen"', "'ontouchstart' in window", 'https://fonts.googleapis.com/css2', 'https://gravity-kart.onrender.com', 'x+"/pad.html#"', 'https://play.google.com/store', 'Watch an ad: double'])
    assert.equal((await checkBuild(await build({ 'index.html': HEAD, 'assets/a.js': bad }))).length, 1, bad);
});
test('ad buttons are allowed for Full Launch; absolute paths and a missing SDK are not', async () => {
  assert.deepEqual(await checkBuild(await build({ 'index.html': HEAD, 'a.js': 'Watch an ad' }), { ads: true }), []);
  assert.equal((await checkBuild(await build({ 'index.html': HEAD + '<script src="/a.js"></script>' }))).length, 1);
  assert.equal((await checkBuild(await build({ 'index.html': '<p>' }))).length, 1);
});
test('our own site: the CrazyGames switch is off, ads code unchanged', async () => {
  const { CG, ADS } = await import('../client/which-game.js'); assert.equal(CG, false); assert.equal(ADS, true);
  const v = await readFile(new URL('../vite.config.js', import.meta.url), 'utf8'); assert.match(v, /CG = PACK === 'gravity'/);
});
