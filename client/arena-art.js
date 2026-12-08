// Bumpy Karts indoor stadium (v1.41.0). Client only: the rules and physics live in shared/arena.js and never see any of this.
//   models/arena-stadium.glb (art/arena_stadium.py): every prop is baked into one vertex-coloured geometry (lit) plus one glowing geometry (neon, lamps)
//   and drawn as instanced meshes round the room. Quality tiers decide what is drawn: Lite = bare room and flat water, Low adds the banners, floodlights
//   and a thinner crowd, Medium adds the full crowd, moving water and the roof, High adds a second layer of caustics.
//   Props are built "at +Z looking at the centre"; place(angle, radius, height) puts one on the ring.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

let src = null;
export const ready = () => !!src;
export async function load(base = import.meta.env?.BASE_URL || '/') {
  try { const g = await new GLTFLoader().loadAsync(`${base}models/arena-stadium.glb`); src = g.scene; src.updateMatrixWorld(true); return true; }
  catch (e) { console.warn('stadium props unavailable', e); src = null; return false; }
}

export const WATER_Y = -4; // the surface of the pool, below the platform (the sim drops a car through this)
const POOL_R = 34.2;
// what each tier draws
const TIERS = {
  lite: { crowd: 0, anim: false, roof: false, floods: false, banners: false, water: 'flat', layers: 1, spray: false },
  low: { crowd: 0.4, anim: false, roof: false, floods: true, banners: true, water: 'static', layers: 1, spray: true },
  medium: { crowd: 1, anim: true, roof: true, floods: true, banners: true, water: 'scroll', layers: 1, spray: true },
  high: { crowd: 1, anim: true, roof: true, floods: true, banners: true, water: 'scroll', layers: 2, spray: true },
};

// ---------- props ----------
const baked = new Map();
function prop(name) {
  if (baked.has(name)) return baked.get(name);
  const root = src.getObjectByName(name), lit = [], glow = []; let out = { lit: null, glow: null };
  if (root) {
    root.updateWorldMatrix(true, true); const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), m = new THREE.Matrix4();
    root.traverse((o) => {
      if (!o.isMesh || o.name === 'Screen' || o.name === 'Arrow' || o.name === 'Stars') return; // those two are flat panels whose pictures we paint
      const g = o.geometry.clone(); g.applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld));
      const c = o.material.color, n = g.attributes.position.count, col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      (/^(Neon|Lamp)/.test(o.material.name) ? glow : lit).push(g);
    });
    const join = (a) => { if (!a.length) return null; const g = mergeGeometries(a, false); g.computeVertexNormals(); return g; }; // flat faces: nothing shares a vertex
    out = { lit: join(lit), glow: join(glow) };
  }
  baked.set(name, out); return out;
}

// ---------- pictures drawn on canvases ----------
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const tex = (c, rep) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
function screenTex() {
  const c = canvas(1024, 560), g = c.getContext('2d'), W = 1024, H = 560, grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#0e2a82'); grd.addColorStop(1, '#1b4cc4'); g.fillStyle = grd; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(70,130,230,.45)'; g.lineWidth = 3; for (let k = 0; k < W + 200; k += 64) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k - 160, H); g.stroke(); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'italic 900 190px Bungee, "Arial Black", Barlow, sans-serif';
  g.fillStyle = '#081446'; g.fillText('CHAOS', W / 2 + 6, 198); g.fillText('CLUB', W / 2 + 6, 398);
  g.fillStyle = '#ffffff'; g.fillText('CHAOS', W / 2, 190); g.fillStyle = '#ffc41e'; g.fillText('CLUB', W / 2, 390);
  g.strokeStyle = '#ffc41e'; g.lineWidth = 14; g.beginPath(); g.ellipse(W / 2, 360, 390, 110, 0, Math.PI * 1.0, Math.PI * 1.85); g.stroke();
  return tex(c);
}
function starTex() {
  const c = canvas(300, 90), g = c.getContext('2d'); g.fillStyle = '#10204e'; g.fillRect(0, 0, 300, 90); g.fillStyle = '#ffc41e';
  for (let k = 0; k < 3; k++) { const cx = 55 + k * 95, cy = 47; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 15 : 35, a = -Math.PI / 2 + i * Math.PI / 5; g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); } g.closePath(); g.fill(); }
  return tex(c);
}
function arrowTex(dir) {
  const c = canvas(520, 170), g = c.getContext('2d'); g.fillStyle = '#161e2a'; g.fillRect(0, 0, 520, 170); g.fillStyle = '#ffbe1e';
  if (dir < 0) { g.translate(520, 0); g.scale(-1, 1); }
  for (let k = 0; k < 3; k++) { const x = 70 + k * 130; g.beginPath(); g.moveTo(x, 85); g.lineTo(x + 70, 25); g.lineTo(x + 70, 62); g.lineTo(x + 116, 62); g.lineTo(x + 116, 108); g.lineTo(x + 70, 108); g.lineTo(x + 70, 145); g.closePath(); g.fill(); }
  return tex(c);
}
function wallTex() {
  const c = canvas(1024, 256), g = c.getContext('2d'); g.fillStyle = '#1d3a82'; g.fillRect(0, 0, 1024, 256);
  g.fillStyle = '#26479a'; for (let x = 0; x < 1024; x += 128) g.fillRect(x + 4, 6, 120, 244);
  g.fillStyle = '#3a5fb4'; for (let x = 0; x < 1024; x += 128) { g.fillRect(x + 4, 6, 120, 8); g.fillRect(x + 4, 242, 120, 8); }
  g.fillStyle = '#ffd36a'; g.fillRect(0, 150, 1024, 6); g.fillRect(0, 44, 1024, 3); g.fillStyle = 'rgba(255,200,90,.22)'; g.fillRect(0, 138, 1024, 30);
  const t = tex(c, true); t.repeat.set(10, 1); return t;
}
// Water: deep pool blue (v1.41.7) with moving caustic lines. Voronoi cell edges on a tile that wraps, so it repeats without a seam.
function causticCanvas(seed, cells, base) {
  const S = 256, c = canvas(S, S), g = c.getContext('2d'), img = g.createImageData(S, S), d = img.data; let r = seed;
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, px = [], py = [];
  for (let i = 0; i < cells; i++) { px.push(rnd() * S); py.push(rnd() * S); }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let d1 = 1e9, d2 = 1e9;
    for (let i = 0; i < cells; i++) { let dx = Math.abs(px[i] - x), dy = Math.abs(py[i] - y); if (dx > S / 2) dx = S - dx; if (dy > S / 2) dy = S - dy; const dd = Math.sqrt(dx * dx + dy * dy); if (dd < d1) { d2 = d1; d1 = dd; } else if (dd < d2) d2 = dd; }
    const e = Math.max(0, 1 - (d2 - d1) / 7), k = e * e, o = (y * S + x) * 4;
    if (base) { const m = 0.5 + 0.5 * Math.sin((x + y) * 0.05), br = 6 + 12 * m, bg = 92 + 26 * m, bb = 198 + 26 * m; d[o] = br + (150 - br) * k; d[o + 1] = bg + (222 - bg) * k; d[o + 2] = bb + (255 - bb) * k; d[o + 3] = 255; }
    else { d[o] = 110 * k; d[o + 1] = 190 * k; d[o + 2] = 255 * k; d[o + 3] = 255; }
  }
  g.putImageData(img, 0, 0); return c;
}
let causticBase = null, causticTop = null;
const crowdSkin = ['#e8b894', '#c68a62', '#8d5b3b', '#f0c9a8'], crowdShirt = ['#d9453b', '#3b82d9', '#f2c230', '#46b86a', '#e07bc4', '#f08a2c', '#e9e9ea', '#7a5cd6', '#2fb7b0'];
const spriteTex = (() => { let t = null; return () => { if (t) return t; const c = canvas(64, 64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); t = new THREE.CanvasTexture(c); return t; }; })();

// ---------- the whole room ----------
// opts: { R0 (platform radius), quality, icy }. Returns { group, update(dt), splash(x, z, power), cheer(power), dispose() }
export function build({ R0 = 13, quality = 'low' }) {
  const T = TIERS[quality] || TIERS.low, group = new THREE.Group(), disposables = [], dummy = new THREE.Object3D();
  const litM = new THREE.MeshLambertMaterial({ vertexColors: true }), glowM = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.7, 1.7, 1.7), toneMapped: false });
  disposables.push(litM, glowM);
  // an instanced mesh per baked geometry; each placement is [x, y, z, rotationY, scaleXZ]
  function inst(name, places, geoOnly) {
    const p = prop(name); if (!p.lit && !p.glow) return;
    for (const [geo, mat] of [[p.lit, litM], [p.glow, glowM]]) {
      if (!geo || (geoOnly && geoOnly !== mat)) continue;
      const im = new THREE.InstancedMesh(geo, mat, places.length); im.frustumCulled = false;
      places.forEach(([x, y, z, ry, s = 1], i) => { dummy.position.set(x, y, z); dummy.rotation.set(0, ry, 0); dummy.scale.set(s, 1, s); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); });
      im.instanceMatrix.needsUpdate = true; group.add(im);
    }
  }
  const at = (deg, R, y, s) => { const a = THREE.MathUtils.degToRad(deg); return [Math.sin(a) * R, y, Math.cos(a) * R, a + Math.PI, s]; }; // looks at the centre
  const RS = 44, RT = 53, RP = 55, TOWERS = [0, 90, 180, 270];
  inst('PoolTank', [[0, 0, 0, 0]]);
  inst('PlatformLegs', [[0, 0, 0, 0, R0 / 13]]);
  const stands = [], pillars = [], floods = [], screens = [], arrowsL = [], arrowsR = [], banners = [];
  for (const b of TOWERS) {
    for (const o of [33.7, 56.3]) stands.push(at(b + o, RS, -1));
    for (const o of [23, 45, 67]) { pillars.push(at(b + o, RP, -1)); floods.push(at(b + o, RP - 1.4, 22)); }
    screens.push(at(b, RT, 7));
    arrowsR.push(at(b + 13.9, RT, 4)); arrowsL.push(at(b - 13.9, RT, 4)); banners.push(at(b + 14.2, RT, 19.5), at(b - 14.2, RT, 19.5));
  }
  inst('Stage', TOWERS.map((b) => at(b, 49.6, -1)));
  const stars = [], plants = [];
  for (const b of TOWERS) { stars.push(at(b + 8.5, 52.3, 0.2), at(b - 8.5, 52.3, 0.2)); plants.push(at(b + 12.2, 49.3, 0.2), at(b - 12.2, 49.3, 0.2)); }
  if (T.banners) inst('Plant', plants);
  inst('StandSeg', stands); inst('Pillar', pillars); inst('LedScreen', screens); inst('ArrowBoard', [...arrowsL, ...arrowsR]);
  if (T.floods) inst('FloodBank', floods);
  if (T.banners) inst('Banner', banners);
  if (T.roof) {
    inst('RoofRing', [[0, 25, 0, 0]]); inst('CeilingRing', [[0, 25.6, 0, 0]]);
    inst('RoofSpoke', Array.from({ length: 12 }, (_, i) => { const a = THREE.MathUtils.degToRad(30 * i); return [0, 25, 0, a]; }));
    inst('CeilingNeon', Array.from({ length: 8 }, (_, i) => { const a = THREE.MathUtils.degToRad(45 * i + 22.5); return [Math.sin(a) * 28, 24.4, Math.cos(a) * 28, a + Math.PI / 2]; }));
  }
  // the LED screens and arrow boards: flat panels with painted pictures
  const sTex = screenTex(), aL = arrowTex(-1), aR = arrowTex(1); disposables.push(sTex, aL, aR);
  const panel = (w, h, map, places, lz, ly) => {
    const m = new THREE.MeshBasicMaterial({ map, toneMapped: false }); disposables.push(m);
    const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(w, h), m, places.length); im.frustumCulled = false; disposables.push(im.geometry);
    places.forEach(([x, y, z, ry], i) => { dummy.position.set(x, y, z); dummy.rotation.set(0, ry, 0); dummy.scale.set(1, 1, 1); dummy.translateZ(lz); dummy.translateY(ly); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); }); group.add(im); return m;
  };
  if (T.banners) { const stT = starTex(); disposables.push(stT); panel(3.0, 0.9, stT, stars, 0.21, 0.6); }
  const screenM = panel(17.6, 9.6, sTex, screens, 0.42, 5.5); panel(5.2, 1.7, aL, arrowsL, 0.27, 1.2); panel(5.2, 1.7, aR, arrowsR, 0.27, 1.2);
  // the room: walls, ceiling and the floor round the pool
  const wallM = new THREE.MeshBasicMaterial({ map: wallTex(), side: THREE.BackSide }), wall = new THREE.Mesh(new THREE.CylinderGeometry(62, 62, 34, 48, 1, true), wallM); wall.position.y = 15; group.add(wall);
  const ceilM = new THREE.MeshBasicMaterial({ color: '#3d63d6' }), ceil = new THREE.Mesh(new THREE.CircleGeometry(62, 32).rotateX(Math.PI / 2), ceilM); ceil.position.y = 31.8; group.add(ceil);
  const floorM = new THREE.MeshLambertMaterial({ color: '#8f9bb2' }), flr = new THREE.Mesh(new THREE.RingGeometry(45.9, 62, 48).rotateX(-Math.PI / 2), floorM); flr.position.y = -1.02; group.add(flr);
  disposables.push(wallM, wall.geometry, ceilM, ceil.geometry, floorM, flr.geometry, wallM.map);

  // water
  let waterA = null, waterB = null;
  const wg = new THREE.CircleGeometry(POOL_R, 48).rotateX(-Math.PI / 2); disposables.push(wg);
  if (T.water === 'flat') { const m = new THREE.MeshBasicMaterial({ color: '#1572d0' }); disposables.push(m); waterA = new THREE.Mesh(wg, m); }
  else {
    causticBase ||= causticCanvas(11, 34, true); const t = tex(causticBase, true); t.repeat.set(8, 8); disposables.push(t);
    const m = new THREE.MeshBasicMaterial({ map: t }); disposables.push(m); waterA = new THREE.Mesh(wg, m); waterA.userData.map = t;
    if (T.layers > 1) {
      causticTop ||= causticCanvas(7, 22, false); const t2 = tex(causticTop, true); t2.repeat.set(5.3, 5.3); disposables.push(t2);
      const m2 = new THREE.MeshBasicMaterial({ map: t2, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }); disposables.push(m2); waterB = new THREE.Mesh(wg, m2); waterB.position.y = 0.03; waterB.userData.map = t2;
    }
  }
  waterA.position.y = WATER_Y; if (waterB) waterB.position.y = WATER_Y + 0.03; group.add(waterA); if (waterB) group.add(waterB);

  // crowd: capsule people on the seats (Buddy spectators come in v1.42)
  let people = [], bodies = null, heads = null, excite = 0, t = 0;
  if (T.crowd > 0) {
    const bodyG = new THREE.SphereGeometry(1, 7, 5), headG = new THREE.SphereGeometry(1, 6, 5); disposables.push(bodyG, headG);
    const rnd = (() => { let r = 41; return () => (r = (r * 16807) % 2147483647) / 2147483647; })();
    for (const st of stands) {
      const [sx, sy, sz, sry] = st, cs = Math.cos(sry), sn = Math.sin(sry);
      for (let i = 0; i < 6; i++) for (let k = 0; k < 17; k++) {
        if (rnd() < 0.18 || rnd() > T.crowd) continue;
        const lx = -8.4 + k * 1.05 + (rnd() - 0.5) * 0.2, lz = -(i * 1.5 + 0.55), ly = (i + 1) + 0.62;
        people.push({ x: sx + lx * cs + lz * sn, y: sy + ly, z: sz - lx * sn + lz * cs, ry: sry, ph: rnd() * 6.28, jump: 0.5 + rnd() * 0.6 });
      }
    }
    bodies = new THREE.InstancedMesh(bodyG, new THREE.MeshLambertMaterial({ color: '#ffffff' }), people.length); heads = new THREE.InstancedMesh(headG, new THREE.MeshLambertMaterial({ color: '#ffffff' }), people.length);
    disposables.push(bodies.material, heads.material); bodies.frustumCulled = heads.frustumCulled = false;
    const col = new THREE.Color();
    people.forEach((p, i) => { bodies.setColorAt(i, col.set(crowdShirt[(rnd() * crowdShirt.length) | 0])); heads.setColorAt(i, col.set(crowdSkin[(rnd() * crowdSkin.length) | 0])); });
    const place = () => people.forEach((p, i) => { const up = excite > 0.02 ? Math.max(0, Math.sin(t * 9 + p.ph)) * 0.45 * excite * p.jump : 0;
      dummy.position.set(p.x, p.y + up, p.z); dummy.rotation.set(0, p.ry, 0); dummy.scale.set(0.26, 0.42, 0.2); dummy.updateMatrix(); bodies.setMatrixAt(i, dummy.matrix);
      dummy.position.y = p.y + 0.55 + up; dummy.scale.setScalar(0.17); dummy.updateMatrix(); heads.setMatrixAt(i, dummy.matrix); });
    place(); bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true; group.add(bodies, heads); group.userData.placeCrowd = place;
  }

  // splashes: a pool of 6. A ring, a short column of water, and (Low and up) a burst of droplets
  const splashes = [], ringG = new THREE.RingGeometry(0.55, 0.85, 28).rotateX(-Math.PI / 2), colG = new THREE.CylinderGeometry(0.35, 0.8, 1, 10, 1, true); disposables.push(ringG, colG);
  for (let i = 0; i < 6; i++) {
    const rm = new THREE.MeshBasicMaterial({ color: '#e8fbff', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }), ring = new THREE.Mesh(ringG, rm), col = new THREE.Mesh(colG, rm.clone());
    ring.visible = col.visible = false; ring.frustumCulled = col.frustumCulled = false; disposables.push(rm, col.material);
    const s = { ring, col, rm, t: 9, power: 1, pts: null, vel: null };
    if (T.spray) {
      const n = 26, pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      const pm = new THREE.PointsMaterial({ map: spriteTex(), color: '#f2fdff', size: 0.55, transparent: true, opacity: 0, depthWrite: false }); disposables.push(pg, pm);
      s.pts = new THREE.Points(pg, pm); s.pts.visible = false; s.pts.frustumCulled = false; s.vel = new Float32Array(n * 3); group.add(s.pts);
    }
    group.add(ring, col); splashes.push(s);
  }
  function splash(x, z, power = 1) {
    const s = splashes.reduce((a, b) => (b.t > a.t ? b : a)); s.t = 0; s.power = Math.min(1.5, 0.5 + power * 0.6);
    s.ring.position.set(x, WATER_Y + 0.05, z); s.col.position.set(x, WATER_Y, z); s.ring.visible = s.col.visible = true;
    if (s.pts) {
      const p = s.pts.geometry.attributes.position.array, n = p.length / 3;
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, sp = (1.2 + Math.random() * 2.6) * s.power; p[i * 3] = x; p[i * 3 + 1] = WATER_Y + 0.1; p[i * 3 + 2] = z; s.vel[i * 3] = Math.cos(a) * sp; s.vel[i * 3 + 1] = (4 + Math.random() * 5) * s.power; s.vel[i * 3 + 2] = Math.sin(a) * sp; }
      s.pts.geometry.attributes.position.needsUpdate = true; s.pts.visible = true;
    }
  }
  function update(dt) {
    t += dt;
    if (waterA.userData.map && T.water === 'scroll') { const m = waterA.userData.map; m.offset.x = (m.offset.x + dt * 0.012) % 1; m.offset.y = (m.offset.y + dt * 0.007) % 1; if (waterB) { const m2 = waterB.userData.map; m2.offset.x = (m2.offset.x - dt * 0.009) % 1; m2.offset.y = (m2.offset.y + dt * 0.011) % 1; } }
    screenM.color.setScalar(0.92 + 0.08 * Math.sin(t * 2.2)); // the LED screens breathe a little
    for (const s of splashes) {
      if (s.t > 2) continue; s.t += dt; const k = s.t / 1.3;
      if (k >= 1) { s.ring.visible = s.col.visible = false; if (s.pts) s.pts.visible = false; s.t = 9; continue; }
      const sc = 1 + k * (4 + 5 * s.power); s.ring.scale.set(sc, 1, sc); s.rm.opacity = 0.85 * (1 - k);
      const cy = Math.sin(Math.min(1, k * 2.2) * Math.PI) * 3.2 * s.power; s.col.scale.set(1 + k * 1.5, Math.max(0.01, cy), 1 + k * 1.5); s.col.position.y = WATER_Y + cy / 2; s.col.material.opacity = 0.55 * (1 - k);
      if (s.pts) { const p = s.pts.geometry.attributes.position.array, v = s.vel; for (let i = 0; i < p.length; i += 3) { v[i + 1] -= 9.8 * dt; p[i] += v[i] * dt; p[i + 1] = Math.max(WATER_Y, p[i + 1] + v[i + 1] * dt); p[i + 2] += v[i + 2] * dt; } s.pts.geometry.attributes.position.needsUpdate = true; s.pts.material.opacity = 1 - k; }
    }
    if (excite > 0) { excite = Math.max(0, excite - dt * 0.45); if (T.anim && people.length) { group.userData.placeCrowd(); bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true; } }
  }
  function dispose() { for (const d of disposables) d.dispose?.(); bodies?.dispose(); heads?.dispose(); for (const c of group.children) c.dispose?.(); }
  return { group, update, splash, cheer: (p = 0.6) => { if (T.anim) excite = Math.min(1, Math.max(excite, p)); }, dispose };
}
