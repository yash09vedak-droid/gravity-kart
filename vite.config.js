import { defineConfig } from 'vite';

export default defineConfig({
  root: 'client',
  server: {
    host: true, fs: { allow: ['..'] }, // host: true lets your phone open it over Wi-Fi
    proxy: { '/ws': { target: 'ws://localhost:8787', ws: true } }, // game server: npm run server
  },
  build: { outDir: '../dist', emptyOutDir: true, target: 'es2022' }, // es2022 for top-level await in game.js
});
