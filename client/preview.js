// A small picture of a track: the route seen from above (red where it is sharp), the climb profile below, and a line of facts.
import { trackFor } from '../shared/core.js';
import { TRACKS } from '../shared/tracks.js';

const stats = new Map();
export function trackStats(id, length = 1) {
  const key = `${id}|${length}`;
  if (!stats.has(key)) {
    const tr = trackFor(id, { length }); let mk = 0, sharp = 0;
    for (let i = 0; i < tr.n; i++) { const k = Math.abs(tr.kap[i]); mk = Math.max(mk, k); if (k > 0.04) sharp++; }
    stats.set(key, { km: tr.len / 1000, drop: tr.py[0] - tr.py[tr.n - 1], minR: mk > 1e-6 ? 1 / mk : Infinity, sharpShare: sharp / tr.n });
  }
  return stats.get(key);
}
export function trackFacts(id, length = 1) {
  const t = TRACKS[id] || TRACKS[0], s = trackStats(id, length);
  const bends = !isFinite(s.minR) ? 'no bends' : `tightest bend ${Math.round(s.minR)} m`;
  return `${t.name}${length > 1 ? ` ${length}×` : ''}: ${s.km.toFixed(1)} km, ${Math.round(s.drop)} m drop, ${bends}. It is ${t.blurb}.`;
}
export function drawPreview(canvas, id, length = 1) {
  if (!canvas) return;
  const tr = trackFor(id, { length }), g = canvas.getContext('2d'), W = canvas.width, H = canvas.height, mapH = H * 0.7, pad = 14;
  g.clearRect(0, 0, W, H);
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < tr.n; i++) { x0 = Math.min(x0, tr.px[i]); x1 = Math.max(x1, tr.px[i]); z0 = Math.min(z0, tr.pz[i]); z1 = Math.max(z1, tr.pz[i]); }
  const sc = Math.min((W - 2 * pad) / Math.max(x1 - x0, 1), (mapH - 2 * pad) / Math.max(z1 - z0, 1)), ox = (W - (x1 - x0) * sc) / 2 - x0 * sc, oz = (mapH - (z1 - z0) * sc) / 2 - z0 * sc;
  const P = (i) => [tr.px[i] * sc + ox, tr.pz[i] * sc + oz];
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.lineWidth = 8; g.strokeStyle = 'rgba(0,0,0,.35)'; g.beginPath(); for (let i = 0; i < tr.n; i += 2) { const [x, y] = P(i); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
  g.lineWidth = 5;
  for (let i = 0; i + 6 < tr.n; i += 6) { // coloured in short pieces: white on easy road, orange then red as the bend tightens
    const k = Math.min(1, Math.abs(tr.kap[i + 3]) / 0.06); g.strokeStyle = `hsl(${40 - 40 * k}, ${100 * k}%, ${92 - 30 * k}%)`;
    g.beginPath(); const [a, b] = P(i); g.moveTo(a, b); for (let j = 1; j <= 6; j++) { const [x, y] = P(i + j); g.lineTo(x, y); } g.stroke();
  }
  const dot = (i, color) => { const [x, y] = P(i); g.fillStyle = '#111'; g.beginPath(); g.arc(x, y, 6.5, 0, 7); g.fill(); g.fillStyle = color; g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill(); };
  dot(Math.min(tr.n - 1, 36), '#3fe36a'); dot(tr.n - 46 > 0 ? tr.n - 46 : tr.n - 1, '#ff4d3d');
  // climb profile
  const top = mapH + 10, bot = H - 8, yMax = tr.py[0], yMin = tr.py[tr.n - 1];
  g.beginPath(); g.moveTo(pad, bot);
  for (let px = 0; px <= W - 2 * pad; px += 2) { const i = Math.min(tr.n - 1, Math.floor((px / (W - 2 * pad)) * (tr.n - 1))); g.lineTo(pad + px, top + (bot - top) * ((yMax - tr.py[i]) / Math.max(1, yMax - yMin))); }
  g.lineTo(W - pad, bot); g.closePath(); g.fillStyle = 'rgba(255,255,255,.14)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; g.stroke();
  g.fillStyle = 'rgba(255,255,255,.75)'; g.font = '600 11px Barlow, sans-serif'; g.textBaseline = 'top'; g.fillText('START', pad, top - 2); g.textAlign = 'right'; g.fillText(`FINISH · ${Math.round(yMax - yMin)} m lower`, W - pad, top - 2); g.textAlign = 'left';
}
