import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = (f) => resolve(fileURLToPath(new URL('.', import.meta.url)), f);

// v1.53: `npm run pack` (tools/pack.mjs) builds each game on its own for CrazyGames: PACK = gravity | bumpy | dunk.
// Those builds use relative paths (base './') because CrazyGames serves the files from its own folder.
const PACK = process.env.PACK, PAGE = { gravity: 'index.html', bumpy: 'index.html', dunk: 'bridge.html' }[PACK];

const CG = PACK === 'gravity'; // v1.79.0: the CrazyGames rules build (see CG and ADS in client/which-game.js)

export default defineConfig({
  root: 'client',
  define: { __CG__: String(CG), __ADS__: String(!CG || process.env.CG_ADS === '1') },
  ...(PACK ? { base: './' } : {}),
  server: {
    host: true, fs: { allow: ['..'] }, // host: true lets your phone open it over Wi-Fi
    proxy: { '/ws': { target: 'ws://localhost:8787', ws: true } }, // game server: npm run server
  },
  build: PACK
    ? { outDir: `../dist-cg/${PACK}`, emptyOutDir: true, target: 'es2022', rollupOptions: { input: { main: here(`client/${PAGE}`) }, ...(CG ? { treeshake: { propertyReadSideEffects: false } } : {}) } }
    : { outDir: '../dist', emptyOutDir: true, target: 'es2022', rollupOptions: { input: { main: here('client/index.html'), pad: here('client/pad.html'), bridge: here('client/bridge.html') } } }, // es2022 for top-level await in game.js
});
