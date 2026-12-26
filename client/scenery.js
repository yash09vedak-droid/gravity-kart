// Gravity Karts scenery (v1.40.0): Jungle and Snow Jungle; v1.58: Coast (sea and beach on one side, mountains on the other, finish on the sand). Client only; the simulation never sees any of this.
//   models/gk-jungle.glb (art/gk_jungle.py) -> every prop is baked into ONE vertex-coloured geometry and drawn as instanced meshes.
//   The vegetation is cut into 96 m chunks along the track, so only the stretch you can see is drawn (three.js cannot skip single instances).
//   Each quality tier (lite / low / medium / high) has its own density, draw distance, fog and snow.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sample, worldPos } from '../shared/core.js';

export const SCENES = ['jungle', 'snow', 'coast'];
let src = null;
export const ready = () => !!src;
export async function load(base = import.meta.env?.BASE_URL || '/') {
  try { const g = await new GLTFLoader().loadAsync(`${base}models/gk-jungle.glb`); src = g.scene; src.updateMatrixWorld(true); return true; }
  catch (e) { console.warn('jungle props unavailable', e); src = null; return false; }
}

// ---------- look and quality tables ----------
export const LOOK = {
  jungle: { top: '#3f86c9', mid: '#9fcbe9', hor: '#cfe8bd', fog: '#b6dcaa', hemiSky: '#e6f4d8', hemiGround: '#4a6b3a', hemi: 1.1, sun: '#ffe1a8', sunI: 2.3, floor: '#27502a',
    ground: ['#2b5b28', '#4a4a2a', '#1b411f'], soil: '#4b3a28', crowns: ['#1a5a2a', '#23702f', '#2f8438', '#17501f'] },
  snow: { top: '#7fa6c9', mid: '#c9dcea', hor: '#e6eef4', fog: '#dde8f0', hemiSky: '#eaf2ff', hemiGround: '#8e9aa6', hemi: 1.25, sun: '#fff3e6', sunI: 2.0, floor: '#e8f0f5',
    ground: ['#e9f0f5', '#d3dfe8', '#b9c9d6'], soil: '#b7aea0', crowns: ['#5f8f78', '#6fa28a', '#7bb095', '#4e7f69'] },
  coast: { top: '#1f86dd', mid: '#86cdf3', hor: '#eaf7ff', fog: '#c4e8f6', hemiSky: '#fff6e2', hemiGround: '#6f8f4a', hemi: 1.2, sun: '#fff0cc', sunI: 2.5, floor: '#1fa6dd',
    ground: ['#5cbf47', '#9aa35a', '#3f9a3a'], soil: '#e6cf94', crowns: ['#2f9a3f', '#3fb24a', '#57c25a', '#24803a'],
    sea: '#1fb0e6', seaFar: '#2a8fd0', sand: '#f3dfa6', rock: '#8f8679', rockHi: '#b5ab9c', fogK: 1.5 },
};
// dens: near / mid / far plants; range: draw distance of each band (m); fog [near, far]; snow: flakes; scale: render scale of the screen
// (anything past the fog is invisible, so no band is drawn further than its fog allows)
const TIERS = {
  lite: { dens: [0.22, 0.25, 0], range: [45, 65, 0], fog: [14, 85], snow: 0, full: false, chunk: 160 },
  low: { dens: [0.35, 0.35, 0.3], range: [60, 80, 105], fog: [25, 150], snow: 150, full: true },
  medium: { dens: [0.6, 0.6, 0.6], range: [75, 100, 140], fog: [30, 200], snow: 300, full: true },
  high: { dens: [1, 1, 1], range: [95, 130, 180], fog: [35, 260], snow: 450, full: true },
};
export const tier = (q) => TIERS[q] || TIERS.low;

// ---------- baking props into one coloured geometry ----------
const DOUBLE = new Set(['Palm_A', 'Fern_A', 'Fern_B', 'BroadLeaf_A', 'Flower_Pink_A', 'Hibiscus_A', 'Vine_A']);
const FROST = new THREE.Color('#eef4f8'), DULL = new THREE.Color('#8fb3a4'), tmp = new THREE.Color();
const baked = new Map();
function bake(name, kind, skip) {
  const key = `${kind}|${name}|${skip || ''}`; if (baked.has(key)) return baked.get(key);
  const root = src?.getObjectByName(name); if (!root) return null;
  const parts = [];
  root.traverse((o) => {
    if (!o.isMesh || (skip && skip.test(o.name))) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    const g0 = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); g0.applyMatrix4(o.matrixWorld);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', g0.getAttribute('position')); g.setAttribute('normal', g0.getAttribute('normal'));
    const n = g.getAttribute('position').count, nrm = g.getAttribute('normal'), ca = new Float32Array(n * 3), leafy = /^(Leaf|Moss|Flower|Stamen)/.test(m.name), glow = m.emissive && m.emissive.r + m.emissive.g + m.emissive.b > 0.3;
    for (let i = 0; i < n; i++) {
      tmp.copy(m.color);
      if (kind === 'snow' && !glow && !/^(Gate|Hut|Tyre|Check|Board)/.test(m.name)) { // frost: leaves go dull and white, every upward face gets snow
        if (leafy) tmp.lerp(DULL, 0.28);
        const up = Math.min(1, Math.max(0, (nrm.getY(i) - 0.05) / 0.5)); tmp.lerp(FROST, Math.min(0.92, (leafy ? 0.4 : 0.1) + up * 0.62));
      }
      ca[i * 3] = tmp.r; ca[i * 3 + 1] = tmp.g; ca[i * 3 + 2] = tmp.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(ca, 3)); parts.push(g); g0.dispose();
  });
  if (!parts.length) return null;
  const out = mergeGeometries(parts); parts.forEach((p) => p.dispose()); baked.set(key, out); return out;
}
const matFront = new THREE.MeshLambertMaterial({ vertexColors: true }), matDouble = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
export function clearBaked() { for (const g of baked.values()) g.dispose(); baked.clear(); }

// ---------- scatter ----------
// rate: instances per metre of track (both sides); off: metres beyond the road edge; band 0 near plants, 1 trees, 2 far trees
const SPECS = [
  { n: ['Fern_A', 'Fern_B', 'BroadLeaf_A'], rate: 6.0, off: [1.6, 14], sc: [1.2, 2.3], band: 0 },
  { n: ['Hibiscus_A'], rate: 0.36, off: [1.2, 10], sc: [1.0, 1.7], band: 0 },
  { n: ['Flower_Pink_A'], rate: 0.27, off: [1.2, 10], sc: [1.0, 1.7], band: 0 },
  { n: ['RockMoss_A', 'RockMoss_B'], rate: 0.13, off: [1.6, 11], sc: [0.8, 2.4], band: 0 },
  { n: ['TreeBig_A', 'TreeBig_B'], rate: 0.33, off: [6.3, 15], sc: [1.2, 1.8], band: 1, vine: 0.5 },
  { n: ['TreeBig_A', 'TreeBig_B', 'Palm_A', 'TreeThin_A'], rate: 0.4, off: [8.8, 22], sc: [0.9, 1.6], band: 1 },
  { n: ['TreeBig_A_Lite', 'TreeBig_B_Lite', 'TreeThin_A', 'Palm_A'], rate: 0.7, off: [16, 36], sc: [0.9, 1.6], band: 1 }, // simpler trees filling in behind
  { n: ['TreeBig_A_Lite', 'TreeBig_B_Lite', 'TreeThin_A', 'Palm_A'], rate: 0.8, off: [26, 100], sc: [1.0, 1.8], band: 2 },
];
const CHUNK = 96, CAP = 7000; // metres of track per chunk (the far trees are split by side as well); most instances of one kind on one track
const group = new THREE.Group(); let culls = [], info = { instances: 0, meshes: 0 }, curKind = 'jungle', curQ = 'high';
const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function clear() {
  for (const e of culls) { e.mesh.dispose(); }
  culls = []; info = { instances: 0, meshes: 0 }; group.clear();
}
// ctx: { tr, groundAt(x, z) -> { d, y }, world, kind, quality }
export function build(ctx) {
  clear(); if (!src) return; const { tr, groundAt, world } = ctx, T = tier(ctx.quality); curKind = ctx.kind; curQ = ctx.quality; if (group.parent !== world) world.add(group);
  const CH = T.chunk || CHUNK, R = rng(1234 + tr.n), o = {}, p = new THREE.Vector3(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), mm = new THREE.Matrix4(), UPV = new THREE.Vector3(0, 1, 0);
  const buckets = new Map(); // `${band}|${chunk}|${prop}` -> flat matrices
  const put = (band, s, name, x, y, z, k, rot, side) => {
    const key = `${band}|${Math.floor(s / CH)}${band === 2 ? side : ''}|${name}`; let a = buckets.get(key); if (!a) buckets.set(key, a = []);
    q.setFromAxisAngle(UPV, rot); sv.set(k * (0.92 + R() * 0.16), k * (0.9 + R() * 0.25), k * (0.92 + R() * 0.16)); mm.compose(p.set(x, y, z), q, sv); a.push(...mm.elements);
  };
  for (const sp of SPECS) {
    const dens = T.dens[sp.band]; if (dens <= 0) continue;
    let count = sp.rate * tr.len * dens; count = Math.min(count, CAP); count = Math.round(count);
    for (let i = 0; i < count; i++) {
      const s = R() * tr.len, side = R() < 0.5 ? -1 : 1, off = sp.off[0] + R() * (sp.off[1] - sp.off[0]), k = sp.sc[0] + R() * (sp.sc[1] - sp.sc[0]);
      sample(tr, s, o); worldPos(o, side * (tr.halfW + off), p); const x = p.x, z = p.z, g = groundAt(x, z); if (g.d < tr.halfW + 1.4) continue; // not on another stretch of road
      if (ctx.seaY !== undefined && g.y < ctx.seaY + 0.4) continue; // coast: nothing grows under the sea
      if (g.coast === 'sea' && (sp.band === 2 || R() < 0.8)) continue; // coast: the sea side stays open (a few plants and palms), so you see the water
      let name = sp.n[Math.floor(R() * sp.n.length)];
      if (curKind === 'coast' && sp.band > 0 && !/Palm/.test(name) && R() < 0.8) name = 'Palm_A'; // coast: mostly palms
      if (sp.band === 1 && !T.full && !/_Lite$|Thin|Palm/.test(name)) name += '_Lite'; // lite: simple trees only
      const rot = R() * 6.283; put(sp.band, s, name, x, g.y - (sp.band === 0 ? 0.05 : 0.2), z, k, rot, side);
      if (sp.vine && R() < sp.vine * dens) { const a = R() * 6.283; put(1, s, 'Vine_A', x + Math.cos(a) * 1.6 * k, g.y + 6.6 * k, z + Math.sin(a) * 1.6 * k, 1, R() * 6.283, side); }
    }
  }
  for (const [key, arr] of buckets) {
    const [bs, , name] = key.split('|'), band = +bs, geo = bake(name, curKind); if (!geo) continue;
    const n = arr.length / 16, mesh = new THREE.InstancedMesh(geo, DOUBLE.has(name) ? matDouble : matFront, n);
    mesh.instanceMatrix.array.set(arr); mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = mesh.receiveShadow = false; mesh.computeBoundingSphere(); mesh.matrixAutoUpdate = false;
    group.add(mesh); culls.push({ mesh, band, c: mesh.boundingSphere.center, r: mesh.boundingSphere.radius, range: T.range[band] }); info.instances += n; info.meshes++;
  }
}
let acc = 99, aerial = false;
const AERIAL_TRIS = 1.2e6;
export function setAerial(on) { // v1.77.1: the menu's drone flight: trees along the whole track, no small plants (specks from up there); a long map's forest is thinned evenly to stay light
  aerial = on; acc = 99; const tri = (e) => e.mesh.geometry.getAttribute('position').count / 3 * (e.n ??= e.mesh.count); let sum = 0; for (const e of culls) if (e.band > 0) sum += tri(e);
  const k = on ? Math.min(1, AERIAL_TRIS / Math.max(1, sum)) : 1; for (const e of culls) { e.n ??= e.mesh.count; e.mesh.count = e.band > 0 ? Math.max(1, Math.round(e.n * k)) : e.n; }
  if (seaMesh) seaMesh.scale.setScalar(on ? 12 : 1); // and the sea reaches past the edge of the view
}
export function update(camPos, dt, speed, active) {
  if ((acc += dt) > 0.1) { acc = 0; for (const e of culls) e.mesh.visible = aerial ? e.band > 0 : Math.hypot(camPos.x - e.c.x, camPos.z - e.c.z) < e.range + e.r; }
  if (snow) {
    snow.visible = active && curKind === 'snow' && snowN > 0; if (!snow.visible) return;
    const a = snow.geometry.attributes.position.array, t = performance.now() / 1000;
    for (let i = 0; i < snowN; i++) {
      const j = i * 3; a[j + 2] += speed * dt; a[j + 1] -= (2.2 + (i % 5) * 0.35) * dt; a[j] += Math.sin(t * 0.7 + i) * 0.4 * dt;
      if (a[j + 2] > -1.2) { a[j] = (Math.random() - 0.5) * 18; a[j + 1] = Math.random() * 9 - 2; a[j + 2] = -(14 + Math.random() * 24); } else if (a[j + 1] < -5) a[j + 1] = 5 + Math.random() * 2;
    }
    snow.geometry.attributes.position.needsUpdate = true;
  }
}
// the rear-view mirror is a 384 px picture: draw only the plants close to the road in it. Returns a function that puts everything back.
export function mirrorCull(pos) {
  const saved = culls.map((e) => e.mesh.visible);
  for (const e of culls) if (e.band === 2 || (e.band === 1 && Math.hypot(pos.x - e.c.x, pos.z - e.c.z) > 60 + e.r * 0.5)) e.mesh.visible = false;
  return () => culls.forEach((e, i) => { e.mesh.visible = saved[i]; });
}
export const stats = () => { // visible-by-distance triangles per band (before the camera's own frustum culling)
  const tri = [0, 0, 0], n = [0, 0, 0];
  for (const e of culls) if (e.mesh.visible) { const b = e.band; tri[b] += (e.mesh.geometry.getAttribute('position').count / 3) * e.mesh.count; n[b]++; }
  return { ...info, scene: curKind, quality: curQ, bandTris: tri.map(Math.round), bandMeshes: n };
};

// ---------- gates, hut, tyre walls ----------
const solid = new THREE.MeshLambertMaterial({ vertexColors: true });
function labelTex(text, bg) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 64; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 512, 64);
  g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(0, 0, 512, 4); g.fillRect(0, 60, 512, 4);
  g.fillStyle = '#fff'; g.font = '400 50px Bungee, Barlow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 35);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// a, b: the two world points either side of the road. Returns false if the models are missing (the caller then draws the old banner).
export function gate(world, finish, a, b, halfW, text, bg) {
  const geo = bake(finish ? 'FinishArch' : 'StartGate', curKind, /Board/); if (!geo) return false;
  const g = new THREE.Group(), m = new THREE.Mesh(geo, solid); m.castShadow = true; g.add(m);
  const t = labelTex(text, bg), pm = new THREE.MeshBasicMaterial({ map: t });
  for (const sd of [-1, 1]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 1.15), pm); pl.position.set(0, 4.9, sd * 0.36); if (sd < 0) pl.rotation.y = Math.PI; g.add(pl); }
  g.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); g.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x); g.scale.x = (halfW + 1.1) / 5.3;
  world.add(g); return { group: g, tex: t };
}
// one-off props (Hut, TyreWall): front toward -z of the prop; yaw is the three.js rotation about y
export function prop(world, name, x, y, z, yaw, scale = 1) {
  const geo = bake(name, curKind); if (!geo) return false;
  const m = new THREE.Mesh(geo, solid); m.position.set(x, y, z); m.rotation.y = yaw; m.scale.setScalar(scale); m.castShadow = m.receiveShadow = true; world.add(m); return true;
}

// ---------- ground texture (detail multiplied over the vertex colours) ----------
const gTex = {};
export function groundTexture(kind) {
  if (gTex[kind]) return gTex[kind];
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = rng(kind === 'snow' ? 5 : 9);
  g.fillStyle = kind === 'snow' ? '#f2f4f6' : '#d9d9d9'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { const v = kind === 'snow' ? 215 + r() * 40 : 130 + r() * 125; g.fillStyle = `rgba(${v},${v},${v},${0.25 + r() * 0.4})`; const s = 2 + r() * (kind === 'snow' ? 10 : 7); g.beginPath(); g.ellipse(r() * 256, r() * 256, s, s * 0.45, r() * 3, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(70, 70); t.anisotropy = 2; return gTex[kind] = t;
}
// soft dark blotches that tile along the road: sunlight through leaves
let shadeTex = null;
export function shadeTexture() {
  if (shadeTex) return shadeTex;
  const c = document.createElement('canvas'); c.width = 128; c.height = 512; const g = c.getContext('2d'), r = rng(21); g.clearRect(0, 0, 128, 512);
  for (let i = 0; i < 20; i++) { const x = r() * 128, y = r() * 512, s = 14 + r() * 26; for (const dy of [-512, 0, 512]) { const gr = g.createRadialGradient(x, y + dy, 1, x, y + dy, s); gr.addColorStop(0, 'rgba(10,30,10,.42)'); gr.addColorStop(1, 'rgba(10,30,10,0)'); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y + dy, s, s * 1.8, 0, 0, 7); g.fill(); } }
  shadeTex = new THREE.CanvasTexture(c); shadeTex.colorSpace = THREE.SRGBColorSpace; shadeTex.wrapS = shadeTex.wrapT = THREE.RepeatWrapping; return shadeTex;
}

// ---------- sky, backdrop, light, fog ----------
let skyG = null, bands = [], snow = null, snowN = 0;
// Coast: one painting round the whole circle (repeat 1): the sea and its horizon across one arc (centred at u = 0.5), mountain ranges
// everywhere else (bluish far range, greener near range), stepping down to low headlands at the sea's edge. `eye` is the canvas row at eye level.
function coastTex(far) {
  const L = LOOK.coast, W = 2048, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), r = rng(far ? 17 : 13);
  const eye = far ? 150 : 139, haze = new THREE.Color(L.fog), col = (hex, m) => `#${new THREE.Color(hex).lerp(haze, m).getHexString()}`;
  const seaW = 0.36, land = (u) => { const d = Math.abs(u - 0.5); return Math.min(1, Math.max(0, (d - seaW / 2) / 0.12)); }; // 0 over the sea, 1 inland
  // sea: from the horizon down, lighter near the horizon
  const gr = g.createLinearGradient(0, eye, 0, H); gr.addColorStop(0, col(L.seaFar, far ? 0.22 : 0.12)); gr.addColorStop(1, col(L.sea, 0.05));
  g.fillStyle = gr; g.fillRect(0, eye, W, H - eye);
  if (far) { g.fillStyle = col('#ffffff', 0.2); for (let i = 0; i < 60; i++) { const x = W * (0.3 + r() * 0.4), y = eye + 4 + r() * 90; g.fillRect(x, y, 10 + r() * 30, 1.5); } }
  // mountain ridge: a jagged line whose height fades to nothing over the sea arc
  const ridge = (base, amp, colr, snowCap) => {
    g.fillStyle = colr; g.beginPath(); g.moveTo(0, H); let peaks = [];
    for (let x = 0; x <= W; x += 8) {
      const u = x / W, k = land(u), n = Math.sin(u * 37 + (far ? 1 : 4)) * 0.35 + Math.sin(u * 91 + 2) * 0.2 + Math.sin(u * 13) * 0.45;
      const h = k * (amp * (0.55 + 0.45 * n)) + k * 6; g.lineTo(x, eye - h + base); if (snowCap && h > amp * 0.82) peaks.push([x, eye - h + base]);
    }
    g.lineTo(W, H); g.closePath(); g.fill();
    if (snowCap) { g.fillStyle = col('#ffffff', 0.25); for (const [x, y] of peaks) { g.beginPath(); g.moveTo(x - 7, y + 9); g.lineTo(x, y); g.lineTo(x + 7, y + 9); g.fill(); } }
  };
  if (far) { ridge(6, 110, col('#5f7fa8', 0.22), true); ridge(14, 70, col('#4f7a7f', 0.18), false); }
  else { ridge(10, 60, col('#3a7a46', 0.12), false); ridge(18, 34, col('#4c9a48', 0.06), false); }
  // a couple of small islands out at sea (far band)
  if (far) for (const u of [0.42, 0.57]) { g.fillStyle = col('#4f8f5a', 0.5); g.beginPath(); g.ellipse(u * W, eye + 3, 26, 9, 0, Math.PI, 2 * Math.PI); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(1, 1); return t;
}
function backdropTex(kind, far) {
  if (kind === 'coast') return coastTex(far);
  const L = LOOK[kind], c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d'), r = rng(far ? 7 : 3), haze = new THREE.Color(L.fog), mix = far ? 0.62 : 0.36;
  const col = (hex) => `#${new THREE.Color(hex).lerp(haze, mix).getHexString()}`;
  g.fillStyle = col(L.crowns[3]); g.fillRect(0, 150, 1024, 106);
  if (kind === 'snow') { // v1.70.3: smooth rolling snow hills (the painted round tree crowns showed up as big pale ovals when a kart was high in the air)
    const hill = (base, amp, colr, ph) => { g.fillStyle = colr; g.beginPath(); g.moveTo(0, 256); for (let x = 0; x <= 1024; x += 8) { const u = x / 1024 * Math.PI * 2, n = Math.sin(u * 3 + ph) * 0.5 + Math.sin(u * 7 + 2 * ph) * 0.3 + Math.sin(u * 11) * 0.2; g.lineTo(x, base - amp * (0.55 + 0.45 * n)); } g.lineTo(1024, 256); g.closePath(); g.fill(); };
    hill(far ? 128 : 136, far ? 52 : 40, col(L.crowns[2]), far ? 1 : 4); hill(far ? 146 : 152, far ? 34 : 26, col('#f4f8fb'), far ? 3 : 6);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(far ? 2 : 3, 1); return t;
  }
  for (let i = 0; i < 120; i++) {
    const x = r() * 1024, y = 62 + r() * 90, rad = 18 + r() * 34; g.fillStyle = col(L.crowns[Math.floor(r() * 4)]);
    for (const dx of [-1024, 0, 1024]) { g.beginPath(); g.ellipse(x + dx, y, rad * 1.15, rad * 0.8, 0, 0, 7); g.fill(); if (kind === 'snow') { g.fillStyle = 'rgba(244,248,251,.8)'; g.beginPath(); g.ellipse(x + dx, y - rad * 0.38, rad * 0.8, rad * 0.32, 0, 0, 7); g.fill(); g.fillStyle = col(L.crowns[Math.floor(r() * 4)]); } }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(far ? 2 : 3, 1); return t;
}
// skyGroup: the group in game.js that follows the camera (dome first). Removes the old cone hills and adds two bands of painted jungle.
export function initSky(group_, camera) {
  skyG = group_;
  for (const ch of [...skyG.children]) if (ch.geometry?.type === 'ConeGeometry') { skyG.remove(ch); }
  for (const [r, h, base, far] of [[420, 170, -70, true], [300, 120, -55, false]]) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 48, 1, true), new THREE.MeshBasicMaterial({ transparent: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    m.position.y = base + h / 2; m.renderOrder = -2; m.userData.far = far; skyG.add(m); bands.push(m);
  }
  const pts = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: '#ffffff', size: 0.14, transparent: true, opacity: 0.9, depthWrite: false, fog: false }));
  pts.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(450 * 3), 3)); pts.frustumCulled = false; pts.visible = false; camera.add(pts); snow = pts;
}
const fogCol = new THREE.Color();
// ctx: { scene, SKY, hemi, sun, floor (mesh), dome (mesh) }
export function applyLook(ctx, kind, quality) {
  const L = LOOK[kind], T = tier(quality); curKind = kind; curQ = quality;
  ctx.SKY.set(L.fog); ctx.scene.fog.color.copy(ctx.SKY); const k = kind === 'snow' ? 0.85 : L.fogK || 1; ctx.scene.fog.near = T.fog[0] * k; ctx.scene.fog.far = T.fog[1] * k; if (kind === 'snow') { ctx.scene.fog.near = Math.max(ctx.scene.fog.near, 40); ctx.scene.fog.far = Math.max(ctx.scene.fog.far, 190); } // v1.70.3: snow at 150 km/h needs to see further (Low and Lite phones were a white-out)
  ctx.hemi.color.set(L.hemiSky); ctx.hemi.groundColor.set(L.hemiGround); ctx.hemi.intensity = L.hemi; ctx.sun.color.set(L.sun); ctx.sun.intensity = L.sunI;
  ctx.floor.material.color.set(L.floor);
  const pos = ctx.dome.geometry.attributes.position, cols = ctx.dome.geometry.attributes.color, top = new THREE.Color(L.top), mid = new THREE.Color(L.mid), hor = new THREE.Color(L.hor), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) { const h = Math.max(0, pos.getY(i) / 850); if (h < 0.25) c.copy(hor).lerp(mid, h / 0.25); else c.copy(mid).lerp(top, Math.min(1, (h - 0.25) / 0.6)); cols.setXYZ(i, c.r, c.g, c.b); }
  cols.needsUpdate = true;
  for (const b of bands) { b.material.map?.dispose(); b.material.map = backdropTex(kind, b.userData.far); b.material.needsUpdate = true; b.visible = T.range[2] > 0 || true; b.rotation.y = kind === 'coast' ? bandYaw : 0; }
  snowN = Math.min(450, T.snow); if (snow) snow.geometry.setDrawRange(0, snowN);
  if (snow && snowN) { const a = snow.geometry.attributes.position.array; for (let i = 0; i < 450; i++) { a[i * 3] = (Math.random() - 0.5) * 18; a[i * 3 + 1] = Math.random() * 12 - 5; a[i * 3 + 2] = -(2 + Math.random() * 36); } snow.geometry.attributes.position.needsUpdate = true; }
}
// Coast: which way the sea lies. w = unit [x, z] toward the sea; the painted sea arc (texture u = 0.5, the band's local -z) is turned to face it.
let bandYaw = 0;
export function orientCoast(w) { bandYaw = Math.atan2(-w[0], -w[1]); for (const b of bands) b.rotation.y = curKind === 'coast' ? bandYaw : 0; }
// Coast: the sea itself (a big flat plane at sea level, gently scrolling ripples) and the sand texture for the beach finish
let seaMesh = null, seaTexture = null, sandTexture = null;
function rippleTex() {
  if (seaTexture) return seaTexture;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = rng(31);
  g.fillStyle = LOOK.coast.sea; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(255,255,255,${0.25 + r() * 0.35})`; g.lineWidth = 2 + r() * 2; g.lineCap = 'round'; const x = r() * 256, y = r() * 256; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 9, y - 5, x + 18, y); g.stroke(); }
  seaTexture = new THREE.CanvasTexture(c); seaTexture.colorSpace = THREE.SRGBColorSpace; seaTexture.wrapS = seaTexture.wrapT = THREE.RepeatWrapping; seaTexture.repeat.set(120, 120); return seaTexture;
}
export function sea(world, x, z, y, size = 6000) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: rippleTex() }));
  m.position.set(x, y, z); m.receiveShadow = false; world.add(m); seaMesh = m; return m;
}
export function tickSea(dt) { if (seaTexture && seaMesh?.parent) { seaTexture.offset.x += dt * 0.004; seaTexture.offset.y += dt * 0.007; } }
export function sandTex() {
  if (sandTexture) return sandTexture;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = rng(41);
  g.fillStyle = LOOK.coast.sand; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 500; i++) { g.fillStyle = r() < 0.5 ? 'rgba(200,160,90,.35)' : 'rgba(255,250,230,.6)'; g.fillRect(r() * 128, r() * 128, 2, 2); }
  sandTexture = new THREE.CanvasTexture(c); sandTexture.colorSpace = THREE.SRGBColorSpace; sandTexture.wrapS = sandTexture.wrapT = THREE.RepeatWrapping; return sandTexture;
}
// the colours the terrain tiles use for each scene
export const groundColors = (kind) => LOOK[kind].ground.map((h) => new THREE.Color(h));
export const soilColor = (kind) => new THREE.Color(LOOK[kind].soil);
