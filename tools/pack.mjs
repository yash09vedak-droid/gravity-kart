// Build each game on its own, ready to upload to CrazyGames (v1.53).
//   node tools/pack.mjs                 all three games
//   node tools/pack.mjs gravity bumpy   just these
// Output: dist-cg/<game>/ with index.html at the top. Zip the CONTENTS of that folder (not the folder) and upload.
// The games talk to our server for online rooms: SERVER below (or set GAME_SERVER=https://... when running this).
import { build } from 'vite';
import { rm, rename, readdir, stat, readFile, writeFile, cp } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkBuild } from './cg/rules.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SERVER = process.env.GAME_SERVER || 'https://gravity-kart.onrender.com';
// files from client/public that a game does not need (the Chaos Club home page, the other games' models)
const GARAGE = ['cruiser', 'trailblazer', 'striker', 'rhino', 'comet'].map((k) => `models/kart-${k}.glb`); // v1.67: Gravity Karts' Garage only
const DROP = {
  gravity: ['music', 'cards', 'bumpy-menu-hero.jpg', 'models/arena-stadium.glb', 'models/bumper.glb'],
  bumpy: ['music', 'cards', 'intro', 'karts', ...GARAGE],
  dunk: ['music', 'cards', 'bumpy-menu-hero.jpg', 'models/arena-stadium.glb', 'models/bumper.glb', 'models/kart.glb', 'models/gk-jungle.glb', 'intro', 'karts', ...GARAGE],
};
const NAME = { gravity: 'Gravity Karts', bumpy: 'Bumpy Karts', dunk: 'Dunk Dash' };

async function sizeOf(dir) { let bytes = 0, files = 0; for (const e of await readdir(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) { const s = await sizeOf(p); bytes += s.bytes; files += s.files; } else { bytes += (await stat(p)).size; files++; } } return { bytes, files }; }

const games = process.argv.slice(2).length ? process.argv.slice(2) : ['gravity', 'bumpy', 'dunk'];
for (const g of games) {
  if (!DROP[g]) throw new Error(`unknown game ${g} (use gravity, bumpy or dunk)`);
  process.env.PACK = g; process.env.VITE_GAME = g === 'dunk' ? '' : g; process.env.VITE_SERVER = g === 'gravity' ? '' : SERVER; // v1.79.0: Gravity Karts is solo on CrazyGames for now, so it talks to no server
  await build({ configFile: path.join(ROOT, 'vite.config.js'), logLevel: 'warn' });
  const out = path.join(ROOT, 'dist-cg', g);
  if (g === 'dunk') await rename(path.join(out, 'bridge.html'), path.join(out, 'index.html'));
  // v1.54: the CrazyGames SDK goes in the head of each CrazyGames build only (our own site never loads it)
  const html = path.join(out, 'index.html'); await writeFile(html, (await readFile(html, 'utf8')).replace('<head>', '<head>\n<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>'));
  if (g === 'gravity') { // v1.79.0: their rules (docs.crazygames.com/requirements): fonts inside the game, the store title, no app manifest (we don't offer installing)
    await cp(path.join(ROOT, 'tools/cg/fonts'), path.join(out, 'fonts'), { recursive: true });
    let h = await readFile(html, 'utf8');
    h = h.replace(/<link rel="preconnect"[^>]*>\s*<link href="https:\/\/fonts\.googleapis[^>]*>/, '<link rel="stylesheet" href="./fonts/fonts.css">')
      .replace(/<link rel="manifest"[^>]*>\s*/, '').replace(/<title>[^<]*<\/title>/, '<title>Gravity Karts: No Engine</title>');
    await writeFile(html, h); await rm(path.join(out, 'manifest.webmanifest'), { force: true });
  }
  for (const f of DROP[g]) await rm(path.join(out, f), { recursive: true, force: true });
  if (g === 'gravity') { // stop here if anything CrazyGames forbids is in the build
    const bad = await checkBuild(out, { ads: process.env.CG_ADS === '1' });
    if (bad.length) { console.error('\nSTOP: this build breaks CrazyGames rules, do not upload it:\n' + bad.map((b) => '  - ' + b).join('\n')); process.exit(1); }
    console.log('CrazyGames rules check: passed');
  }
  const { bytes, files } = await sizeOf(out);
  console.log(`Chaos Club presents ${NAME[g]}: dist-cg/${g}/  ${(bytes / 1048576).toFixed(2)} MB, ${files} files (CrazyGames limits: 50 MB first download, 1500 files)`);
}
