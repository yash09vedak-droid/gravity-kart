// v1.50: the six emotes drawn as bright cartoon art (no system emoji font, which came out pale and different on every device).
// Same order as EMOTES in shared/protocol.js: wink-tongue, laugh-cry, cool, turtle, wave, sleepy. Each is drawn on a square canvas.
const OUT = '#5b2a00', FACE0 = '#fff36b', FACE1 = '#ffb400';
function face(g, s, cx = 0.5, cy = 0.5, r = 0.42) {
  const gr = g.createRadialGradient(s * (cx - 0.1), s * (cy - 0.14), s * 0.03, s * cx, s * cy, s * r * 1.15);
  gr.addColorStop(0, FACE0); gr.addColorStop(1, FACE1);
  g.fillStyle = gr; g.strokeStyle = OUT; g.lineWidth = s * 0.045; g.beginPath(); g.arc(s * cx, s * cy, s * r, 0, 7); g.fill(); g.stroke();
}
const eye = (g, s, x, y, rx = 0.07, ry = 0.095) => { g.fillStyle = '#fff'; g.strokeStyle = OUT; g.lineWidth = s * 0.03; g.beginPath(); g.ellipse(s * x, s * y, s * rx, s * ry, 0, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#111'; g.beginPath(); g.arc(s * (x + 0.012), s * (y + 0.015), s * rx * 0.55, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(s * (x - 0.012), s * (y - 0.02), s * rx * 0.2, 0, 7); g.fill(); };
const arc = (g, s, x, y, r, a0, a1, w = 0.045, col = OUT) => { g.strokeStyle = col; g.lineWidth = s * w; g.lineCap = 'round'; g.beginPath(); g.arc(s * x, s * y, s * r, a0, a1); g.stroke(); };
const blob = (g, s, pts, fill) => { g.fillStyle = fill; g.strokeStyle = OUT; g.lineWidth = s * 0.04; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(s * x, s * y) : g.moveTo(s * x, s * y))); g.closePath(); g.fill(); g.stroke(); };
const DRAW = [
  (g, s) => { // 😜 one eye open, one winking, tongue out
    face(g, s); eye(g, s, 0.35, 0.42); arc(g, s, 0.66, 0.43, 0.075, 3.4, 6.0, 0.05);
    arc(g, s, 0.5, 0.56, 0.22, 0.2, 2.94, 0.05);
    g.fillStyle = '#ff2f6d'; g.strokeStyle = OUT; g.lineWidth = s * 0.04; g.beginPath(); g.moveTo(s * 0.44, s * 0.77); g.lineTo(s * 0.44, s * 0.84); g.quadraticCurveTo(s * 0.5, s * 0.94, s * 0.6, s * 0.84); g.lineTo(s * 0.6, s * 0.77); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = '#a3003b'; g.lineWidth = s * 0.02; g.beginPath(); g.moveTo(s * 0.52, s * 0.8); g.lineTo(s * 0.52, s * 0.88); g.stroke();
  },
  (g, s) => { // 😂 tears of joy
    face(g, s); arc(g, s, 0.34, 0.42, 0.075, 3.4, 6.0, 0.055); arc(g, s, 0.66, 0.42, 0.075, 3.4, 6.0, 0.055);
    g.fillStyle = '#18c8ff'; g.strokeStyle = '#0a6fb0'; g.lineWidth = s * 0.025; for (const sx of [-1, 1]) for (const k of [0, 1]) { const x = 0.5 + sx * (0.3 + k * 0.1), y = 0.5 + k * 0.1; g.beginPath(); g.moveTo(s * x, s * (y - 0.07)); g.quadraticCurveTo(s * (x + 0.06), s * (y + 0.03), s * x, s * (y + 0.07)); g.quadraticCurveTo(s * (x - 0.06), s * (y + 0.03), s * x, s * (y - 0.07)); g.fill(); g.stroke(); }
    g.fillStyle = '#7a0b1e'; g.strokeStyle = OUT; g.lineWidth = s * 0.04; g.beginPath(); g.moveTo(s * 0.26, s * 0.58); g.quadraticCurveTo(s * 0.5, s * 0.64, s * 0.74, s * 0.58); g.quadraticCurveTo(s * 0.7, s * 0.86, s * 0.5, s * 0.86); g.quadraticCurveTo(s * 0.3, s * 0.86, s * 0.26, s * 0.58); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.fillRect(s * 0.32, s * 0.6, s * 0.36, s * 0.07); g.fillStyle = '#ff4f7b'; g.beginPath(); g.ellipse(s * 0.5, s * 0.82, s * 0.12, s * 0.05, 0, 0, 7); g.fill();
  },
  (g, s) => { // 😎 shades
    face(g, s); g.fillStyle = '#0d0d12'; g.strokeStyle = '#000'; g.lineWidth = s * 0.03;
    for (const x of [0.33, 0.67]) { g.beginPath(); g.roundRect(s * (x - 0.16), s * 0.34, s * 0.32, s * 0.2, s * 0.07); g.fill(); g.stroke(); }
    g.fillRect(s * 0.47, s * 0.37, s * 0.06, s * 0.04); g.fillStyle = '#3ad7ff'; for (const x of [0.33, 0.67]) { g.beginPath(); g.moveTo(s * (x - 0.12), s * 0.37); g.lineTo(s * (x - 0.04), s * 0.37); g.lineTo(s * (x - 0.1), s * 0.5); g.lineTo(s * (x - 0.14), s * 0.5); g.fill(); }
    arc(g, s, 0.5, 0.56, 0.2, 0.25, 2.9, 0.05);
  },
  (g, s) => { // 🐢 a quick turtle
    g.translate(s * 0.05, s * 0.1); g.scale(0.88, 0.88);
    g.fillStyle = '#35e066'; g.strokeStyle = OUT; g.lineWidth = s * 0.04;
    for (const [x, y] of [[0.24, 0.72], [0.74, 0.72], [0.3, 0.46], [0.7, 0.46]]) { g.beginPath(); g.ellipse(s * x, s * y, s * 0.09, s * 0.07, 0, 0, 7); g.fill(); g.stroke(); }
    g.beginPath(); g.ellipse(s * 0.88, s * 0.5, s * 0.11, s * 0.1, 0, 0, 7); g.fill(); g.stroke(); eye(g, s, 0.91, 0.47, 0.035, 0.045);
    const sh = g.createRadialGradient(s * 0.42, s * 0.4, s * 0.04, s * 0.5, s * 0.55, s * 0.4); sh.addColorStop(0, '#7dff6a'); sh.addColorStop(1, '#13a83f');
    g.fillStyle = sh; g.beginPath(); g.ellipse(s * 0.5, s * 0.58, s * 0.36, s * 0.3, 0, Math.PI, 0); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = '#0b6e2a'; g.lineWidth = s * 0.03; g.beginPath(); g.moveTo(s * 0.5, s * 0.28); g.lineTo(s * 0.5, s * 0.58); g.moveTo(s * 0.3, s * 0.38); g.lineTo(s * 0.34, s * 0.58); g.moveTo(s * 0.7, s * 0.38); g.lineTo(s * 0.66, s * 0.58); g.stroke();
    g.fillStyle = '#ffd21a'; g.strokeStyle = OUT; g.lineWidth = s * 0.035; g.beginPath(); g.roundRect(s * 0.12, s * 0.58, s * 0.76, s * 0.08, s * 0.04); g.fill(); g.stroke();
  },
  (g, s) => { // 👋 a big waving hand
    g.save(); g.translate(s * 0.5, s * 0.55); g.rotate(-0.25); g.translate(-s * 0.5, -s * 0.55);
    g.fillStyle = '#ffc61a'; g.strokeStyle = OUT; g.lineWidth = s * 0.04; g.lineJoin = 'round';
    for (const [x, y, h] of [[0.3, 0.12, 0.38], [0.42, 0.04, 0.46], [0.54, 0.06, 0.44], [0.66, 0.16, 0.36]]) { g.beginPath(); g.roundRect(s * (x - 0.055), s * y, s * 0.11, s * h, s * 0.055); g.fill(); g.stroke(); }
    g.beginPath(); g.roundRect(s * 0.22, s * 0.38, s * 0.52, s * 0.44, s * 0.18); g.fill(); g.stroke();
    g.beginPath(); g.roundRect(s * 0.1, s * 0.46, s * 0.22, s * 0.11, s * 0.055); g.save(); g.translate(s * 0.2, s * 0.5); g.rotate(-0.6); g.translate(-s * 0.2, -s * 0.5); g.fill(); g.stroke(); g.restore(); g.restore();
    arc(g, s, 0.78, 0.3, 0.08, -1.2, 1.0, 0.05, '#ff3f81'); arc(g, s, 0.78, 0.3, 0.15, -1.0, 0.8, 0.05, '#27c4ff');
  },
  (g, s) => { // 😴 asleep, with bright Zs
    face(g, s, 0.44, 0.58, 0.36); arc(g, s, 0.32, 0.55, 0.06, 0.2, 2.9, 0.05); arc(g, s, 0.56, 0.55, 0.06, 0.2, 2.9, 0.05);
    g.fillStyle = '#d4382c'; g.strokeStyle = OUT; g.lineWidth = s * 0.03; g.beginPath(); g.ellipse(s * 0.44, s * 0.74, s * 0.05, s * 0.06, 0, 0, 7); g.fill(); g.stroke();
    g.font = `900 ${s * 0.3}px Arial Black, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = s * 0.05; g.strokeStyle = '#06307a';
    for (const [t, x, y, f] of [['Z', 0.78, 0.55, 0.9], ['Z', 0.84, 0.34, 0.7], ['Z', 0.74, 0.16, 0.55]]) { g.font = `900 ${s * 0.3 * f}px Arial Black, Arial, sans-serif`; g.fillStyle = '#34b8ff'; g.strokeText(t, s * x, s * y); g.fillText(t, s * x, s * y); }
  },
];
export const EMOTE_ART = DRAW.length;
export function drawEmote(i, canvas) { const s = canvas.width, g = canvas.getContext('2d'); g.clearRect(0, 0, s, s); g.save(); DRAW[i](g, s); g.restore(); return canvas; }
