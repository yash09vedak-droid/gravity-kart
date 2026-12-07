import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = (f) => resolve(fileURLToPath(new URL('.', import.meta.url)), f);

export default defineConfig({
  root: 'client',
  server: {
    host: true, fs: { allow: ['..'] }, // host: true lets your phone open it over Wi-Fi
    proxy: { '/ws': { target: 'ws://localhost:8787', ws: true } }, // game server: npm run server
  },
  build: { outDir: '../dist', emptyOutDir: true, target: 'es2022', rollupOptions: { input: { main: here('client/index.html'), pad: here('client/pad.html'), bridge: here('client/bridge.html') } } }, // es2022 for top-level await in game.js
});
