import { startServer } from './app.js';

// LAG_MS and JITTER_MS delay every message both ways, to try mobile-data conditions on one laptop
const lagMs = Number(process.env.LAG_MS) || 0, jitterMs = Number(process.env.JITTER_MS) || 0;
const { port } = await startServer({ port: Number(process.env.PORT) || 8787, lagMs, jitterMs });
console.log(`Gravity Kart server on http://localhost:${port}${lagMs || jitterMs ? ` (simulated lag ${lagMs} ms each way, jitter up to ${jitterMs} ms)` : ''}`);
