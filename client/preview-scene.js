// v1.78.0: the world round the track in the menu's drone view. It exists only while the drone flies: built when you pick a map, thrown away
// before the race, so races stay as light as they were. Jungle: a hill station (villages, tea gardens, a lake, green hills, a toy train).
// Snow: peaks, pines, chalets, frozen lakes, a ski lift that runs. Coast: beach villages, a lighthouse, islands, sailing boats.
// All of it is simple shapes made in code, nothing is downloaded. One size unit is `k` metres: it grows with the map, so houses and trees
// stay big enough to see on a 12 km map (a toy landscape, not a survey). The same map always gets the same landscape.
import * as THREE from 'three';

const SUN = new THREE.Vector3(70, 95, 45).normalize(), C = (h) => new THREE.Color(h);
const rngOf = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hash = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x, z) { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b; }
const fbm = (x, z) => (noise(x, z) + noise(x * 2.1 + 9, z * 2.1 + 4) * 0.5 + noise(x * 4.3 + 3, z * 4.3 + 7) * 0.25) / 1.75; // 0..1, no repeating pattern
const smooth = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

const LOOKS = {
  jungle: { ground: ['#2c6a2a', '#4f8f35', '#8fae4a'], floor: '#235423', hill: ['#3b7a33', '#2a622b', '#6f7a4a', '#8d8a6c'], water: ['#2f9fd0', '#1f7fb8'], shore: '#cdbd86', road: '#cbb78c', walls: ['#f6ecd6', '#f3d9b0', '#e9efe6'], roofs: ['#c8432f', '#d9702f', '#2f6fb0'], trees: ['#2c7a30', '#3d9238', '#1f6429', '#5aa540'], peaks: 15 },
  snow: { ground: ['#e3edf7', '#c6d8ea', '#a9c2da'], floor: '#d3e0ec', hill: ['#d3e0ee', '#b3c6da', '#7488a0', '#ffffff'], water: ['#6fb9e2', '#4d9fd4'], shore: '#f4f8fc', road: '#9aa9ba', walls: ['#a4683c', '#8a5430', '#c28a55'], roofs: ['#c9402f', '#2f6da8', '#a65a2c'], trees: ['#3f7560', '#52876f', '#2f6350', '#9fc0b4'], peaks: 18 },
  coast: { ground: ['#4aa63c', '#7fbf4a', '#b3c865'], floor: '#4c9a3c', hill: ['#5aac44', '#4a9440', '#9a8f78', '#bdb29a'], water: ['#39b7e0', '#2a9fd0'], shore: '#f3dfa6', road: '#e8d6a4', walls: ['#fffaf0', '#fdeed2', '#eaf5fb'], roofs: ['#e0643a', '#2f8fc4', '#e59a35'], trees: ['#2f9a3f', '#46b04c', '#24803a', '#6cc25a'], peaks: 9 },
};

// ---------- small geometry kit ----------
class Soup { // triangles drawn without lights; the shade of each face is worked out here, so they join the unlit ground without an edge
  constructor() { this.p = []; this.c = []; }
  tri(a, b, d, col, shade) {
    let s = 1;
    if (shade) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1, f = ny < 0 ? -1 / l : 1 / l; nx *= f; ny *= f; nz *= f; s = 1 + ((nx * SUN.x + ny * SUN.y + nz * SUN.z) / SUN.y - 1) * 0.85; s = Math.max(0.42, Math.min(1.45, s)); }
    this.p.push(...a, ...b, ...d); for (let i = 0; i < 3; i++) this.c.push(col.r * s, col.g * s, col.b * s);
  }
  quad(a, b, c, d, col, shade) { this.tri(a, b, c, col, shade); this.tri(a, c, d, col, shade); }
  mesh() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -30 })); m.frustumCulled = false; return m; }
}
function model(parts) { // [geometry, colour, x, y, z, turn?] -> one coloured geometry
  const p = [], n = [], c = [];
  for (const [geo, color, x = 0, y = 0, z = 0, ry = 0] of parts) { const g = geo.index ? geo.toNonIndexed() : geo; g.rotateY(ry).translate(x, y, z); g.computeVertexNormals(); p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); const k = C(color); for (let i = 0; i < g.attributes.position.count; i++) c.push(k.r, k.g, k.b); g.dispose(); if (g !== geo) geo.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const roof = (w, h, d) => { const g = new THREE.CylinderGeometry(0.001, 1, h, 4, 1).rotateY(Math.PI / 4); return g.scale(w / 1.414, 1, d / 1.414); }; // hipped
const gable = (w, h, d) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2); };

export function createPreview({ kind, seed, low, D0, c, right, up, clear, height, seaY, finish }) {
  const L = LOOKS[kind], R = rngOf(9173 + seed * 77), k = D0 / 700, coast = kind === 'coast', snow = kind === 'snow', group = new THREE.Group(), soup = new Soup(), ticks = [], slots = [], keep = 42 + 8 * k;
  const G = L.ground.map(C), FL = C(L.floor), HL = L.hill.map(C), sand = C('#f3dfa6'), rock = C('#a39a82');
  const at = (u, v) => [c.x + right.x * u + up.x * v, c.z + right.z * u + up.z * v]; // u, v: metres right and up on the satellite picture
  const dist = (x, z) => { let m = 1e18; for (const p of clear) { const q = (p.x - x) ** 2 + (p.z - z) ** 2; if (q < m) m = q; } return Math.sqrt(m); };
  const pick = (a) => a[Math.floor(R() * a.length)];

  // the ground's colours: soft uneven meadows (the race's own ground repeats, which shows as a checker pattern from the air)
  function ground(x, z, r, out) {
    const a = fbm(x / (230 * k) + 5, z / (230 * k)), b = noise(x / (70 * k), z / (70 * k) + 8); out.copy(G[0]).lerp(G[1], smooth(0.3, 0.55, a)).lerp(G[2], smooth(0.52, 0.8, a) * 0.8).multiplyScalar(0.93 + b * 0.14);
    out.lerp(FL, 0.7 * (1 - smooth(20, 110, r.d)));
    if (coast) { if (r.y < seaY + 5) out.lerp(sand, 1 - smooth(seaY + 2, seaY + 5, r.y)); else if (r.coast === 'land') out.lerp(rock, smooth(60, 150, r.y - r.by) * smooth(0.4, 0.65, b) * 0.6); }
  }

  // ---------- where things go: near the middle of the picture, clear of the track and of each other ----------
  const isSea = (x, z) => coast && height(x, z).y < seaY + 0.5;
  function place(r, { span = 0.9, want = 'land', aim = 0, tries = 260, gap = 1 } = {}) {
    let best = null, bs = 1e18;
    for (let i = 0; i < tries; i++) {
      const u = (R() * 2 - 1) * D0 * span, v = (R() * 2 - 1) * D0 * span * 0.75, [x, z] = at(u, v), s = Math.abs(Math.hypot(u, v * 1.25) - aim * D0) + R() * 0.12 * D0; if (s >= bs) continue;
      if (slots.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r * gap) || dist(x, z) < r + keep) continue;
      if (coast) { const e = [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].map(([a, b]) => isSea(x + a, z + b)); if (want === 'sea' ? !e.every(Boolean) : want === 'shore' ? e[0] || !e.some(Boolean) : e.some(Boolean)) continue; }
      bs = s; best = { x, z, r };
    }
    if (best) slots.push(best); return best;
  }

  // ---------- shapes laid on the ground ----------
  const Y = (x, z, lift) => height(x, z).y + lift;
  function sheet(s, tight = true) { // a smooth tilted surface that fits the ground under a round place, so water and fields don't crumple over its creases
    const q = [[0, 0]]; for (let j = 1; j <= 3; j++) for (let i = 0; i < 12; i++) q.push([Math.cos(i * 0.5236) * s.r * j / 3, Math.sin(i * 0.5236) * s.r * j / 3]);
    const h = q.map(([a, b]) => height(s.x + a, s.z + b).y); let m = 0, gx = 0, gz = 0, qq = 0; h.forEach((y) => { m += y / h.length; }); q.forEach(([a, b], i) => { gx += a * h[i]; gz += b * h[i]; qq += a * a; }); gx /= qq; gz /= qq;
    let up1 = 0; if (tight) q.forEach(([a, b], i) => { up1 = Math.max(up1, h[i] - (m + gx * a + gz * b)); }); return (x, z, lift) => m + up1 + gx * (x - s.x) + gz * (z - s.z) + lift;
  }
  const LIFT = 2.2; // the race's ground has bumps of a few metres: anything laid on it needs this much air
  function ribbon(pts0, w, col, lift, yf = Y) {
    const step = Math.max(9, 7 * k), line = []; pts0.forEach((p, i) => { if (i) { const o = pts0[i - 1], n = Math.ceil(Math.hypot(p[0] - o[0], p[1] - o[1]) / step); for (let j = 1; j < n; j++) line.push([o[0] + (p[0] - o[0]) * j / n, o[1] + (p[1] - o[1]) * j / n]); } line.push(p); }); lift += LIFT;
    let pa, pb; line.forEach(([x, z], i) => { const p = line[Math.max(0, i - 1)], q = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / l * w / 2, nz = (q[0] - p[0]) / l * w / 2, a = [x + nx, yf(x + nx, z + nz, lift), z + nz], b = [x - nx, yf(x - nx, z - nz, lift), z - nz]; if (i) soup.quad(pa, pb, b, a, col); pa = a; pb = b; });
  }
  function patch(x, z, r, col, lift, wob = 0.25, seg = 26, off = R() * 99, yf = Y) { // an uneven round patch
    lift += LIFT; const ring = (f) => Array.from({ length: seg }, (_, i) => { const a = i / seg * Math.PI * 2, q = r * f * (1 - wob / 2 + wob * noise(Math.cos(a) * 1.6 + off, Math.sin(a) * 1.6 + off)), X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q; return [X, yf(X, Z, lift), Z]; });
    const nr = Math.max(2, Math.min(8, Math.round(r / 12))), rs = Array.from({ length: nr }, (_, i) => ring(1 - i / nr)), mid = [x, yf(x, z, lift), z]; for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; for (let n = 1; n < nr; n++) soup.quad(rs[n - 1][i], rs[n - 1][j], rs[n][j], rs[n][i], col); soup.tri(rs[nr - 1][i], rs[nr - 1][j], mid, col); }
  }
  const lake = (s) => { const off = R() * 99, yf = sheet(s); patch(s.x, s.z, s.r * 1.08, C(L.shore), 0.4 * k, 0.5, 30, off, yf); patch(s.x, s.z, s.r, C(L.water[0]), 0.4 * k + 1.2, 0.5, 30, off, yf); patch(s.x, s.z, s.r * 0.62, C(L.water[1]), 0.4 * k + 2.4, 0.5, 30, off, yf); };
  function tea(s) { // rows of tea bushes, bending with the slope
    const rot = R() * 3.1, cs = Math.cos(rot), sn = Math.sin(rot), n = 13, a = C('#1f6b22'), b = C('#3d9130'), bend = (R() - 0.5) * 0.5, yf = sheet(s); patch(s.x, s.z, s.r * 1.05, C('#7d8a3c'), 0.4 * k, 0.12, 26, 3, yf);
    for (let i = 0; i < n; i++) { const v = (i + 0.5) / n * 2 - 1, h = Math.sqrt(1 - v * v) * (0.72 + R() * 0.3), line = []; for (let j = 0; j <= 8; j++) { const u = (j / 4 - 1) * h, w = v + bend * (u * u - 0.4) * 0.6, X = u * s.r, Z = w * s.r; line.push([s.x + X * cs - Z * sn, s.z + X * sn + Z * cs]); } ribbon(line, s.r * 1.6 / n, i % 2 ? a : b, 0.4 * k + 1.2, yf); }
  }
  function hill(s, h, base) { // a low-poly hill or peak; returns its height above the ground
    const rings = low ? 7 : 12, seg = low ? 18 : 32, off = R() * 99, top = (x, z) => { const q = Math.hypot(x - s.x, z - s.z) / s.r; if (q >= 1) return 0; const n = fbm((x - s.x) / s.r * 1.5 + off, (z - s.z) / s.r * 1.5 + off), ridge = snow ? 1 - Math.abs(2 * n - 1) : n; return h * Math.pow(1 - q, snow ? 1.25 : 1.05) * (0.45 + 0.8 * ridge) * smooth(0, 0.12, 1 - q); };
    const sh = base == null ? sheet(s, false) : null, floor = (x, z) => { if (base != null) return base; const e = smooth(0.62, 1, Math.hypot(x - s.x, z - s.z) / s.r); return e >= 1 ? height(x, z).y : sh(x, z, 0) * (1 - e) + height(x, z).y * e; }; // smooth inside, meeting the real ground at the rim
    const v = (i, j) => { const a = j / seg * Math.PI * 2, q = i / rings * s.r, x = s.x + Math.cos(a) * q, z = s.z + Math.sin(a) * q, t = top(x, z); return { p: [x, floor(x, z) + t - (i === rings ? 1.5 * k : 0) + 0.4 * k, z], t }; }, col = new THREE.Color(), gc = new THREE.Color();
    const face = (a, b, d) => { const t = (a.t + b.t + d.t) / 3 / h, x = (a.p[0] + b.p[0] + d.p[0]) / 3, z = (a.p[2] + b.p[2] + d.p[2]) / 3; if (base == null) ground(x, z, { d: 999, y: 1e9, by: 1e9 }, gc); else gc.copy(sand); col.copy(gc).lerp(HL[0], smooth(0.02, 0.2, t)).lerp(HL[1], noise(x / s.r * 5, z / s.r * 5) * 0.5).lerp(HL[2], snow ? smooth(0.42, 0.62, t) * 0.75 : smooth(0.72, 0.95, t) * 0.6).lerp(HL[3], snow ? smooth(0.6, 0.85, t) : smooth(0.95, 1.2, t) * 0.7); soup.tri(a.p, b.p, d.p, col, true); };
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = v(i, j), b = v(i + 1, j), d = v(i + 1, j + 1), e = v(i, j + 1); face(a, b, d); if (i) face(a, d, e); }
    s.top = top; s.h = h; s.floor = floor; return top;
  }

  // ---------- things that stand on it ----------
  const lit = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), kinds = new Map(), mm = new THREE.Matrix4(), q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), SC3 = new THREE.Vector3();
  const mat = (x, y, z, ry, s) => mm.compose(P.set(x, y, z), q.setFromAxisAngle(UP, ry), SC3.setScalar(s));
  const put = (name, x, z, ry = R() * 6.28, s = k, color = null, y = Y(x, z, 0)) => { let e = kinds.get(name); if (!e) kinds.set(name, e = { m: [], c: [] }); e.m.push(...mat(x, y, z, ry, s).elements); e.c.push(color); };
  const W = L.walls, F = L.roofs, wood = '#7a4b2a';
  const GEO = {
    ...Object.fromEntries([0, 1, 2].map((i) => ['house' + i, () => model(snow ? [[box(9, 5, 8), W[i], 0, 2.5], [gable(12.5, 5.5, 10), F[i], 0, 4.6], [gable(6, 2.7, 10.4), '#ffffff', 0, 7.7], [box(1.4, 4, 1.4), '#6f6a66', 2.6, 8, 1]] : [[box(9, 6, 7), W[i], 0, 3], [i === 1 ? gable(11, 4, 9) : roof(11.5, 4.2, 9.5), F[i], 0, i === 1 ? 6 : 8.1], [box(2, 3, 0.4), wood, 0, 1.5, 3.7]])])),
    tower: () => model([[box(7, 17, 7), W[0], 0, 8.5], [box(8.4, 1.2, 8.4), F[0], 0, 17], [roof(8.6, 9, 8.6), F[0], 0, 22], [box(3, 3, 0.5), '#2b3245', 0, 13.5, 3.6], [box(3, 3, 0.5), '#2b3245', 0, 13.5, -3.6], [box(13, 8, 17), W[1], 0, 4, 11], [gable(15, 6, 18), F[0], 0, 8, 11]]),
    light: () => model([[new THREE.CylinderGeometry(3.4, 5, 9, 10), '#ffffff', 0, 4.5], [new THREE.CylinderGeometry(3, 3.4, 8, 10), '#e23b36', 0, 13], [new THREE.CylinderGeometry(2.6, 3, 8, 10), '#ffffff', 0, 21], [new THREE.CylinderGeometry(4, 4, 1, 10), '#2b3245', 0, 25.5], [new THREE.CylinderGeometry(2.2, 2.2, 4, 8), '#ffe27a', 0, 28], [new THREE.ConeGeometry(3.4, 4, 10), '#e23b36', 0, 32], [box(12, 6, 9), '#fffaf0', 10, 3], [gable(14, 4, 11), '#e23b36', 10, 6]]),
    round: () => model([[new THREE.IcosahedronGeometry(5, 0), '#ffffff', 0, 5.2], [new THREE.IcosahedronGeometry(3.4, 0), '#ffffff', 2.6, 8.4, 1.2]]),
    pine: () => model([[new THREE.ConeGeometry(4.4, 8, 6), '#ffffff', 0, 5], [new THREE.ConeGeometry(3.2, 7, 6), snow ? '#ffffff' : '#e8ffe0', 0, 10, 0, 0.5]]),
    palm: () => model([[new THREE.CylinderGeometry(0.4, 0.7, 11, 4), '#a8794a', 0, 5.5], ...[0, 1, 2, 3, 4, 5].map((i) => { const g = new THREE.PlaneGeometry(2.6, 8, 1, 2).rotateX(-Math.PI / 2).translate(0, 0, 4), p = g.attributes.position; for (let j = 0; j < p.count; j++) { const zz = p.getZ(j); p.setY(j, 1.6 - zz * zz * 0.055); if (zz > 7) p.setX(j, 0); } return [g, i % 2 ? '#3fa84a' : '#2f8f3f', 0, 11, 0, i * 1.047]; })]),
    shade: () => new THREE.CircleGeometry(6.4, 7).rotateX(-Math.PI / 2),
    brolly: () => model([[new THREE.ConeGeometry(4, 2, 8), '#ffffff', 0, 5], [box(0.4, 5, 0.4), '#ffffff', 0, 2.5], [box(2, 0.6, 5), '#ffffff', 5, 0.6]]),
    boat: () => model([[box(4, 2, 12), '#ffffff', 0, 1], [new THREE.ConeGeometry(2.83, 5, 4).rotateY(Math.PI / 4).rotateX(Math.PI / 2).scale(1, 0.5, 1), '#ffffff', 0, 1, 8], [box(3, 0.4, 9), '#b98550', 0, 2.1], [box(0.4, 17, 0.4), '#8a5a34', 0, 9, 1], [new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0.2, 3, 0.6, 3.2, 3.6, -7.5, 0.2, 17, 0.6], 3)), '#ffffff'], [new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 3, 1.4, 1.6, 3.4, 8.5, 0, 14, 1.4], 3)), '#ff7a59'], ...[-1, 1].map((s) => [new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([s * 1.5, 0.5, -3, s * 3, 0.5, -3, s * 11, 0.5, -30], 3)), '#eafaff'])]),
    pylon: () => model([[box(1.6, 15, 1.6), '#d9463d', 0, 7.5], [box(12, 1.4, 1.4), '#d9463d', 0, 15]]),
    chair: () => model([[box(0.5, 4, 0.5), '#3a4152', 0, -2], [box(4.4, 2.6, 3), '#ffffff', 0, -5]]),
    engine: () => model([[box(4.4, 3.4, 10), '#1f4fa3', 0, 3], [new THREE.CylinderGeometry(1.7, 1.7, 6, 8).rotateX(Math.PI / 2), '#2563c9', 0, 5.4, 2], [box(4.4, 4.6, 3.6), '#d9463d', 0, 6, -3], [box(5, 0.8, 4.4), '#ffd84a', 0, 8.6, -3], [new THREE.CylinderGeometry(1, 0.7, 3, 6), '#20242e', 0, 8, 3.6]]),
    car: () => model([[box(4.6, 5, 10), '#ffffff', 0, 4.2], [box(5, 0.8, 10.6), '#ffe9a8', 0, 7], [box(4.8, 1.4, 8.6), '#2b3245', 0, 5]]),
  };
  function live(name, n, colors) { // the few things that move
    const m = new THREE.InstancedMesh(GEO[name](), lit, n); m.frustumCulled = false; if (colors) for (let i = 0; i < n; i++) m.setColorAt(i, C(colors[i % colors.length])); group.add(m); return m;
  }

  // ---------- villages and roads ----------
  function village(s, tower) {
    const rot = R() * 3.14, dir = [[Math.cos(rot), Math.sin(rot)], [-Math.sin(rot), Math.cos(rot)]], road = C(L.road), P2 = (a, b) => [s.x + dir[0][0] * a + dir[1][0] * b, s.z + dir[0][1] * a + dir[1][1] * b];
    patch(s.x, s.z, 13 * k, road, 1.5 * k, 0.1, 14);
    for (const ax of [0, 1]) {
      const line = []; for (let i = -4; i <= 4; i++) line.push(ax ? P2(Math.sin(i) * 2 * k, i / 4 * s.r * 0.9) : P2(i / 4 * s.r * 0.95, Math.sin(i + 1) * 2 * k)); ribbon(line, 5.5 * k, road, 1.3 * k);
      for (let a = -s.r * 0.86; a <= s.r * 0.86; a += 15 * k) for (const side of [-1, 1]) { if (Math.abs(a) < 17 * k || R() < 0.12) continue; const b = side * (10.5 + R() * 2.5) * k, [x, z] = ax ? P2(b, a) : P2(a, b), face = Math.atan2(dir[1 - ax][0] * -side, dir[1 - ax][1] * -side); put('house' + Math.floor(R() * 3), x, z, face, k * (0.9 + R() * 0.3)); }
    }
    if (tower) { const [x, z] = P2(15 * k, 15 * k); put('tower', x, z, -rot, k); }
    let bestLine = null, bm = 0; // one road out of town that stays clear of the track
    for (let t = 0; t < 14; t++) { const a0 = t / 14 * 6.283, line = []; let m = 1e9, a = a0, [x, z] = [s.x + Math.cos(a) * s.r * 0.5, s.z + Math.sin(a) * s.r * 0.5]; for (let i = 0; i < 26 && m > 0; i++) { line.push([x, z]); a = a0 + Math.sin(i * 0.55 + t) * 0.45; x += Math.cos(a) * 26 * k; z += Math.sin(a) * 26 * k; m = Math.min(m, dist(x, z) - keep * 0.8); if (slots.some((o) => o !== s && Math.hypot(o.x - x, o.z - z) < o.r) || isSea(x, z)) break; } if (m > 0 && line.length > bm) { bm = line.length; bestLine = line; } }
    if (bestLine && bm > 4) { ribbon(bestLine, 5 * k, road, 1.1 * k); for (const [x, z] of bestLine) slots.push({ x, z, r: 9 * k, road: true }); }
  }

  // ---------- the three worlds ----------
  const trees = L.trees.map(C);
  if (kind === 'jungle') {
    for (const [f, r, o] of [[village, 62], [lake, 58], ['train', 66], [tea, 46], [tea, 40], [village, 52], [tea, 50], [lake, 40], [tea, 38], [village, 46]]) { const s = place(r * k, o); if (!s) continue; if (f === 'train') train(s); else f(s, r === 62); }
  } else if (snow) {
    for (const [f, r] of [['lift', 95], [village, 56], [lake, 52], [village, 48], [lake, 38], [village, 44]]) { const s = place(r * k); if (!s) continue; if (f === 'lift') lift(s); else f(s, r === 56); }
  } else {
    const lh = place(16 * k, { want: 'shore', tries: 900, span: 1.1 }); if (lh) put('light', lh.x, lh.z, R() * 6, k * 1.25);
    for (const [f, r, o] of [[village, 56, { want: 'land' }], [village, 48], [lake, 38], [village, 44]]) { const s = place(r * k, o); if (s) f(s, r === 56); }
    for (let i = 0; i < 4; i++) { const r = (32 + R() * 40) * k, s = place(r, { want: 'sea', span: 1.2, aim: 0.4 }); if (s) { patchSea(s); hill({ ...s, r: s.r * 0.78 }, r * 0.55, seaY); for (let j = 0; j < 7; j++) { const a = R() * 6.28; put('palm', s.x + Math.cos(a) * r * 0.7, s.z + Math.sin(a) * r * 0.7, a, k, null, seaY + 1.2 * k); } } }
    boats();
    for (let i = 0, n = 0; i < 1600 && n < 46; i++) { const x = finish.x + (R() - 0.5) * 460 * k, z = finish.z + (R() - 0.5) * 460 * k, y = height(x, z).y; if (y > seaY + 0.4 && y < seaY + 3.5 && dist(x, z) > 26) { put('brolly', x, z, R() * 6, Math.min(k, 1.6) * 0.8, C(pick(['#ff5a5a', '#ffd84a', '#3fb6ff', '#ffffff', '#ff8ad0']))); n++; } }
  }
  function patchSea(s) { const seg = 24, p = Array.from({ length: seg }, (_, i) => { const a = i / seg * 6.283, r = s.r * (0.72 + 0.4 * noise(Math.cos(a) * 1.7 + s.x, Math.sin(a) * 1.7)); return [s.x + Math.cos(a) * r, seaY + 0.9 * k, s.z + Math.sin(a) * r]; }), light = C('#7fdcee'); for (let i = 0; i < seg; i++) { const j = (i + 1) % seg, o = (q2) => [s.x + (q2[0] - s.x) * 1.22, seaY + 0.5 * k, s.z + (q2[2] - s.z) * 1.22]; soup.tri(p[i], p[j], [s.x, seaY + 1 * k, s.z], sand); soup.quad(o(p[i]), o(p[j]), p[j], p[i], light); } }
  function train(s) { // a toy train going round its loop
    const rot = R() * 3.14, a = s.r * 0.92, b = s.r * 0.62, cs = Math.cos(rot), sn = Math.sin(rot), on = (t) => { const X = Math.cos(t) * a, Z = Math.sin(t) * b * (1 + 0.16 * Math.sin(2 * t)); return [s.x + X * cs - Z * sn, s.z + X * sn + Z * cs]; }, line = Array.from({ length: 57 }, (_, i) => on(i / 56 * 6.2832));
    ribbon(line, 7.5 * k, C('#8d7a5c'), 1.3 * k); ribbon(line, 3.2 * k, C('#d9d2c0'), 1.8 * k);
    tea({ ...s, r: b * 0.72 }); const [hx, hz] = on(0.9), [ix, iz] = [s.x + (hx - s.x) * 1.16, s.z + (hz - s.z) * 1.16]; put('house0', ix, iz, Math.atan2(hx - ix, hz - iz), k * 1.35);
    const eng = live('engine', 1), cars = live('car', 4, ['#d9463d', '#ffb52e', '#2fa56a', '#d9463d']), puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.4, 0), new THREE.MeshBasicMaterial({ color: '#f4f6f4' }), 6); puffs.frustumCulled = false; group.add(puffs);
    const len = (a + b) / 2, set = (m, i, t) => { const [x, z] = on(t), [x2, z2] = on(t + 0.03); m.setMatrixAt(i, mat(x, Y(x, z, 1.6 * k), z, Math.atan2(x2 - x, z2 - z), k)); };
    ticks.push((T) => { const t = 0.4 + T * 42 * k / len; set(eng, 0, t); for (let i = 0; i < 4; i++) set(cars, i, t - (i + 1) * 11.6 * k / len); eng.instanceMatrix.needsUpdate = cars.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 6; i++) { const g = (T * 1.6 + i / 6) % 1, [x, z] = on(t - g * 0.62 * 42 * k / len); puffs.setMatrixAt(i, mat(x, Y(x, z, (11 + g * 13) * k), z, i, k * (0.5 + g * 1.5) * (g > 0.85 ? (1 - g) / 0.15 : 1))); } puffs.instanceMatrix.needsUpdate = true; });
  }
  function lift(s) { // a ski hill: pistes, pylons, chairs going up and down
    const top = hill(s, s.r * 0.55); s.keep = true; const a = R() * 6.28, dx = Math.cos(a), dz = Math.sin(a), H = (x, z) => s.floor(x, z) + top(x, z), on = (t, side) => [s.x + dx * (0.98 - t * 0.9) * s.r - dz * side * 5 * k, s.z + dz * (0.98 - t * 0.9) * s.r + dx * side * 5 * k];
    for (const w of [-0.55, 0.5]) { let pa, pb; const col = C('#ffffff'); for (let i = 0; i <= 12; i++) { const t = i / 12, b2 = a + w * Math.sin(t * 2.2) + Math.sin(t * 9) * 0.07 * (w > 0 ? 1 : -1), r2 = s.r * (0.97 - t * 0.85), wd = 5.5 * k, cx = s.x + Math.cos(b2) * r2, cz = s.z + Math.sin(b2) * r2, nx = -Math.sin(b2) * wd, nz = Math.cos(b2) * wd, A = [cx + nx, H(cx + nx, cz + nz) + 2 * k, cz + nz], B = [cx - nx, H(cx - nx, cz - nz) + 2 * k, cz - nz]; if (i) soup.quad(pa, pb, B, A, col); pa = A; pb = B; } }
    const cable = (t, side) => { const f = t * 5, i = Math.min(4, Math.floor(f)), g = f - i, p = on(i / 5, side), q2 = on((i + 1) / 5, side); return [p[0] + (q2[0] - p[0]) * g, (H(...p) + (H(...q2) - H(...p)) * g) + 15 * k - 5 * k * g * (1 - g), p[1] + (q2[1] - p[1]) * g]; }, dark = C('#39404f');
    for (let i = 0; i <= 5; i++) { const [x, z] = on(i / 5, 0); put('pylon', x, z, -a + Math.PI / 2, k, null, H(x, z)); }
    for (const side of [-1, 1]) { let p = cable(0, side); for (let i = 1; i <= 25; i++) { const n = cable(i / 25, side), w = 0.45 * k; soup.quad([p[0] - dz * w, p[1], p[2] + dx * w], [p[0] + dz * w, p[1], p[2] - dx * w], [n[0] + dz * w, n[1], n[2] - dx * w], [n[0] - dz * w, n[1], n[2] + dx * w], dark); p = n; } }
    const [bx, bz] = on(-0.1, 3.4); put('house1', bx, bz, -a, k * 1.6, null, H(bx, bz));
    const m = live('chair', 14, ['#ff5a4a', '#ffd84a', '#3f8fff']); ticks.push((T) => { for (let i = 0; i < 14; i++) { const u = (T * 0.05 + i / 14) % 1, t = u < 0.5 ? u * 2 : 2 - u * 2, p = cable(Math.min(0.999, t), u < 0.5 ? -1 : 1); m.setMatrixAt(i, mat(p[0], p[1], p[2], -a, k)); } m.instanceMatrix.needsUpdate = true; });
  }
  function boats() {
    const b = []; for (let i = 0; i < 13; i++) { const s = place(24 * k, { want: 'sea', span: 1.15, aim: 0.25 + R() * 0.4, tries: 120 }); if (s) b.push({ ...s, a: R() * 6.28 }); } if (!b.length) return;
    const m = live('boat', b.length); ticks.push((T) => { b.forEach((o, i) => { const g = T * 5 * k; m.setMatrixAt(i, mat(o.x + Math.sin(o.a) * g, seaY + 0.7 * k, o.z + Math.cos(o.a) * g, o.a, k * 1.6)); }); m.instanceMatrix.needsUpdate = true; });
  }

  // hills round the edge, bigger further out; then the woods in the gaps
  for (let i = 0; i < L.peaks; i++) { const small = i % 3 === 0, r = (small ? 48 + R() * 34 : 100 + R() * 95) * k, s = place(r, { span: small ? 1.1 : 1.9, aim: small ? 0.45 : 0.95 + R() * 0.5, tries: 150, gap: 0.8 }); if (s) hill(s, r * (snow ? 0.62 : 0.42)); }
  const N = low ? 1700 : 6200, span = 1.45 * D0;
  for (let i = 0, n = 0; i < N * 7 && n < N; i++) {
    let hl = null, hu = 0;
    const [x, z] = at((R() * 2 - 1) * span, (R() * 2 - 1) * span * 0.85), f = fbm(x / (120 * k) + 31, z / (120 * k) + 17); if (f < 0.4 + R() * 0.2 || (hl = slots.find((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < (o.r * (o.road ? 1 : 0.98)) ** 2)) && !(hl.top && !hl.keep && (hu = hl.top(x, z)) < hl.h * (snow ? 0.3 : 0.55)) || dist(x, z) < 34 + 7 * k) continue; if (coast && height(x, z).y < seaY + 2) continue;
    const y = hl ? hl.floor(x, z) + hu : Y(x, z, 0), s = k * (0.75 + R() * 0.75), name = snow ? 'pine' : coast ? (R() < 0.45 ? 'palm' : 'round') : R() < 0.16 ? 'pine' : 'round'; put(name, x, z, R() * 6.28, s, name === 'palm' ? null : trees[Math.floor(R() * trees.length)], y); if (!low) put('shade', x - 1.6 * s, z - 1 * s, 0, s, null, y + 0.6 * k); n++;
  }
  for (const [name, e] of kinds) {
    const n = e.c.length, m = new THREE.InstancedMesh(GEO[name](), name === 'shade' ? new THREE.MeshBasicMaterial({ color: snow ? '#b4c6d8' : coast ? '#3a8a34' : '#1f5222' }) : lit, n); m.instanceMatrix.array.set(e.m); m.frustumCulled = false;
    if (e.c.some(Boolean)) { const w = C('#ffffff'); e.c.forEach((v, i) => m.setColorAt(i, v || w)); } group.add(m);
  }
  group.add(soup.mesh());
  const update = (t) => { for (const f of ticks) f(t); }; update(0);
  return { group, ground, update };
}
