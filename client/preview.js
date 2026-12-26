// A small picture of a track: the route seen from above (red where it is sharp), the climb profile below, and a line of facts.
import { CG } from './which-game.js';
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
// v1.64.1: routeOnly draws just the route, filling the canvas (the small map pills in the menu's map list)
export function drawPreview(canvas, id, length = 1, routeOnly = false) {
  if (!canvas) return;
  const tr = trackFor(id, { length }), g = canvas.getContext('2d'), W = canvas.width, H = canvas.height, mapH = routeOnly ? H : H * 0.7, pad = routeOnly ? 12 : 14;
  g.clearRect(0, 0, W, H);
  // routeOnly: turn the route so it fills the box (long, nearly straight maps would otherwise be a thin sliver)
  let rot = 0;
  const fit = (a) => { const c = Math.cos(a), s = Math.sin(a); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < tr.n; i += 4) { const x = tr.px[i] * c - tr.pz[i] * s, z = tr.px[i] * s + tr.pz[i] * c; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    return Math.min((W - 2 * pad) / Math.max(x1 - x0, 1), (mapH - 2 * pad) / Math.max(z1 - z0, 1)); };
  if (routeOnly) { let best = fit(0); for (let d = 5; d < 180; d += 5) { const f = fit(d * Math.PI / 180); if (f > best * 1.0001) { best = f; rot = d * Math.PI / 180; } } }
  const rc = Math.cos(rot), rs = Math.sin(rot), RX = (i) => tr.px[i] * rc - tr.pz[i] * rs, RZ = (i) => tr.px[i] * rs + tr.pz[i] * rc;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < tr.n; i++) { x0 = Math.min(x0, RX(i)); x1 = Math.max(x1, RX(i)); z0 = Math.min(z0, RZ(i)); z1 = Math.max(z1, RZ(i)); }
  const sc = Math.min((W - 2 * pad) / Math.max(x1 - x0, 1), (mapH - 2 * pad) / Math.max(z1 - z0, 1)), ox = (W - (x1 - x0) * sc) / 2 - x0 * sc, oz = (mapH - (z1 - z0) * sc) / 2 - z0 * sc;
  const P = (i) => [RX(i) * sc + ox, RZ(i) * sc + oz];
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.lineWidth = 8; g.strokeStyle = 'rgba(0,0,0,.35)'; g.beginPath(); for (let i = 0; i < tr.n; i += 2) { const [x, y] = P(i); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
  g.lineWidth = 5;
  for (let i = 0; i + 6 < tr.n; i += 6) { // coloured in short pieces: white on easy road, orange then red as the bend tightens
    const k = Math.min(1, Math.abs(tr.kap[i + 3]) / 0.06); g.strokeStyle = `hsl(${40 - 40 * k}, ${100 * k}%, ${92 - 30 * k}%)`;
    g.beginPath(); const [a, b] = P(i); g.moveTo(a, b); for (let j = 1; j <= 6; j++) { const [x, y] = P(i + j); g.lineTo(x, y); } g.stroke();
  }
  const dot = (i, color) => { const [x, y] = P(i); g.fillStyle = '#111'; g.beginPath(); g.arc(x, y, 6.5, 0, 7); g.fill(); g.fillStyle = color; g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill(); };
  dot(Math.min(tr.n - 1, 36), '#3fe36a'); dot(tr.n - 46 > 0 ? tr.n - 46 : tr.n - 1, '#ff4d3d');
  if (routeOnly) return;
  // climb profile
  const top = mapH + 10, bot = H - 8, yMax = tr.py[0], yMin = tr.py[tr.n - 1];
  g.beginPath(); g.moveTo(pad, bot);
  for (let px = 0; px <= W - 2 * pad; px += 2) { const i = Math.min(tr.n - 1, Math.floor((px / (W - 2 * pad)) * (tr.n - 1))); g.lineTo(pad + px, top + (bot - top) * ((yMax - tr.py[i]) / Math.max(1, yMax - yMin))); }
  g.lineTo(W - pad, bot); g.closePath(); g.fillStyle = 'rgba(255,255,255,.14)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; g.stroke();
  g.fillStyle = 'rgba(255,255,255,.75)'; g.font = `600 ${CG ? 17 : 11}px Barlow, sans-serif`; g.textBaseline = 'top'; g.fillText('START', pad, top - 2); g.textAlign = 'right'; g.fillText(`FINISH · ${Math.round(yMax - yMin)} m lower`, W - pad, top - 2); g.textAlign = 'left';
}
