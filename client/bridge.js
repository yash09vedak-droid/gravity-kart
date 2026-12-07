// Bridge Basket Blast on screen: menu, the bridge world, runner and cannons, cameras, aiming, HUD and results.
// The rules and physics live in shared/bridge.js (no drawing there). Solo vs bots for now; online rooms come next.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadBridgeModels, makeBuddy, makeSling, makeProp, instanceProp, HAT_NAMES } from './bridge-models.js';
import { createRig, stepRig, kick } from './buddy-physics.js';
import { createBridge, stepBridge, platform, platformCount, muzzle, speedFor } from '../shared/bridge.js';
import { ROSTER } from '../shared/rivals.js';
import { COLORS } from '../shared/protocol.js';
import { createBridgeAudio } from './bridge-audio.js';

const H = 1 / 120, $ = (id) => document.getElementById(id);
const isTouch = matchMedia('(pointer: coarse)').matches;

// ---------- settings (shared gk-settings, so rider, graphics and volumes match the other games) ----------
const DEF = { wbHat: 3, quality: isTouch ? 'low' : 'high', music: 60, sfx: 100, wbBots: 4, wbDiff: 'normal', wbLen: 'short' };
const readS = () => { try { return { ...DEF, ...(JSON.parse(localStorage.getItem('gk-settings') || 'null') || {}) }; } catch (e) { return { ...DEF }; } };
let S = readS();
const save = (patch) => { S = { ...readS(), ...patch }; try { localStorage.setItem('gk-settings', JSON.stringify(S)); } catch (e) {} };
const myName = () => { try { return (JSON.parse(localStorage.getItem('gk-profile') || '{}').name || '').trim() || 'You'; } catch (e) { return 'You'; } };
const low = () => S.quality === 'low';
const audio = createBridgeAudio({ music: +S.music, sfx: +S.sfx });

// ---------- renderer, sky, lights ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.1, 600);
function skyTex() { // bright day: deep blue overhead to pale blue at the horizon
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#2f7fe0'); gr.addColorStop(0.5, '#6fb4f4'); gr.addColorStop(0.8, '#b9dcfb'); gr.addColorStop(1, '#e6f3ff');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
scene.background = skyTex(); scene.fog = new THREE.Fog('#cfe6fb', 90, 340);
scene.add(new THREE.HemisphereLight('#eef7ff', '#6a8f5a', 1.35));
const sun = new THREE.DirectionalLight('#fff3dc', 2.7); sun.position.set(-25, 45, -30); scene.add(sun, sun.target);
sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 160 });
function applyQuality() {
  const q = low(); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q ? 1 : 1.75));
  renderer.shadowMap.enabled = !q; sun.castShadow = !q; resize();
}
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 78 : 62; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);

// world mapping: sim s (along the bridge) -> -z, x -> x, y -> y
const W = (s, x, y) => new THREE.Vector3(x, y, -s);

// ---------- textures ----------
function canvasTex(w, h, draw, repeat) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); } t.anisotropy = 4; return t; }
const deckTex = (L) => canvasTex(128, 256, (g, w, h) => {
  g.fillStyle = '#3d4150'; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 60; i++) g.fillRect(Math.random() * w, Math.random() * h, 3, 3);
  g.strokeStyle = '#ffc21a'; g.lineWidth = 12; g.lineCap = 'round'; // a chevron pointing the way (toward -z = up the texture)
  g.beginPath(); g.moveTo(26, 150); g.lineTo(64, 110); g.lineTo(102, 150); g.stroke();
  g.fillStyle = '#ffc21a'; g.fillRect(0, 0, 9, h); g.fillRect(w - 9, 0, 9, h);
}, [1, L / 4]);
const waterTex = canvasTex(256, 256, (g, w, h) => { // bright pool water with soft caustic lines
  g.fillStyle = '#2fb4e6'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 3;
  for (let i = 0; i < 40; i++) { const x = Math.random() * w, y = Math.random() * h, r = 14 + Math.random() * 30; g.beginPath(); g.ellipse(x, y, r, r * 0.6, Math.random() * 3, 0, Math.PI * (0.6 + Math.random())); g.stroke(); }
  g.strokeStyle = 'rgba(0,60,120,.12)'; g.lineWidth = 6; for (let i = 0; i < 18; i++) { g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 20 + Math.random() * 40, 0, 2); g.stroke(); }
}, [10, 10]);
const floorTex = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#8fe0f5'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 3; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32, h); g.moveTo(0, i * 32); g.lineTo(w, i * 32); g.stroke(); } }, [12, 30]);
const bannerTex = canvasTex(256, 384, (g, w, h) => { // the event banner on the scaffold towers
  g.fillStyle = '#141a3a'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#ff6a1a'; g.beginPath(); g.moveTo(0, h); g.lineTo(w, h * 0.55); g.lineTo(w, h * 0.72); g.lineTo(0, h); g.fill();
  g.fillStyle = '#ffc21a'; g.beginPath(); g.moveTo(0, h); g.lineTo(w, h * 0.78); g.lineTo(w, h * 0.84); g.fill();
  g.textAlign = 'center'; g.font = '400 50px Bungee, Impact, sans-serif';
  [['BRIDGE', '#ffffff'], ['BASKET', '#ffb21a'], ['BLAST', '#ffffff']].forEach(([t, c], i) => { g.fillStyle = c; g.fillText(t, w / 2, 90 + i * 62); });
  g.font = '50px sans-serif'; g.fillText('🎈', w / 2, 300);
});
const arrowTex = canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#0b1640'; g.fillRect(0, 0, w, h); g.strokeStyle = '#3fc6ff'; g.lineWidth = 16; g.lineCap = 'round'; g.shadowColor = '#3fc6ff'; g.shadowBlur = 16;
  for (let i = 0; i < 3; i++) { const x = 40 + i * 70; g.beginPath(); g.moveTo(x, 28); g.lineTo(x + 36, 64); g.lineTo(x, 100); g.stroke(); } }, [1, 1]);
arrowTex.wrapS = THREE.RepeatWrapping;
function textTex(text, color = '#fff', bg = null, w = 512, h = 128, font = '400 76px Bungee, sans-serif') {
  return canvasTex(w, h, (g) => { if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } g.fillStyle = color; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 4); });
}
function nameTag(name, color) { // names come from players: drawn as text on a canvas, never as HTML
  const t = canvasTex(256, 64, (g) => { g.fillStyle = 'rgba(10,14,30,.75)'; g.beginPath(); g.roundRect(4, 8, 248, 48, 14); g.fill(); g.fillStyle = color; g.fillRect(14, 22, 20, 20); g.fillStyle = '#fff'; g.font = '700 30px Barlow, sans-serif'; g.textBaseline = 'middle'; g.fillText(name.slice(0, 12), 44, 33); });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true })); s.scale.set(2.2, 0.55, 1); return s;
}

// ---------- shared geometry and materials ----------
const G = {
  balloon: new THREE.SphereGeometry(0.24, 16, 12).scale(1, 1.12, 1), balloonLow: new THREE.SphereGeometry(0.24, 9, 7).scale(1, 1.12, 1), knot: new THREE.ConeGeometry(0.05, 0.08, 6).rotateX(Math.PI).translate(0, -0.29, 0),
  dot: new THREE.SphereGeometry(0.06, 6, 4), drop: new THREE.SphereGeometry(0.07, 5, 4), ripple: new THREE.RingGeometry(0.8, 1, 32).rotateX(-Math.PI / 2),
  band: new THREE.CylinderGeometry(0.028, 0.028, 1, 6).translate(0, 0.5, 0), pouch: new THREE.BoxGeometry(0.22, 0.14, 0.1),
  blob: new THREE.CircleGeometry(0.45, 16).rotateX(-Math.PI / 2),
};
const lam = (c) => new THREE.MeshLambertMaterial({ color: c });
const balloonMats = new Map(); // one glossy balloon material per shooter colour
const balloonMat = (col) => { if (!balloonMats.has(col)) balloonMats.set(col, new THREE.MeshStandardMaterial({ color: new THREE.Color(col).lerp(new THREE.Color('#ffffff'), 0.15), roughness: 0.22, metalness: 0.05 })); return balloonMats.get(col); };
const M = {
  steel: lam('#4b4f60'), steel2: lam('#2d3040'), yellow: new THREE.MeshStandardMaterial({ color: '#ffc21a', roughness: 0.45, metalness: 0.2 }), dark: lam('#1c1e28'),
  red: new THREE.MeshBasicMaterial({ color: '#ff2a3a' }), lamp: new THREE.MeshBasicMaterial({ color: '#fff4c8' }), railRed: lam('#d8344a'),
  dot: new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75 }), band: lam('#3a2a20'), pouch: lam('#5a3a22'),
  drop: new THREE.MeshBasicMaterial({ color: '#ffffff' }), ripple: new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, depthWrite: false }),
  blob: new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.3, depthWrite: false }), skin: lam('#e0b08a'),
};

// ---------- Blob Buddies (models from Blender, body physics in buddy-physics.js) ----------
const BUDDY_SCALE = 0.85, TUMBLE_Y = 0.6;
let buddySeed = 1;
function makePerson(hat, color) {
  const g = new THREE.Group(), spin = new THREE.Group(), m = makeBuddy(color, hat, low(), !low());
  spin.position.y = TUMBLE_Y; m.root.position.y = -TUMBLE_Y; spin.add(m.root); g.add(spin); g.scale.setScalar(BUDDY_SCALE);
  const blob = new THREE.Mesh(G.blob, M.blob); blob.position.y = 0.02; g.add(blob);
  return { group: g, spin, m, rig: createRig(buddySeed++), blob, restBodyY: m.body.position.y, restEyeY: m.eyes.map((e) => e.position.y) };
}
// st: { speed, air, vy, steer, falling }
function animPerson(p, dt, st) {
  const P = stepRig(p.rig, dt, st), m = p.m, sq = P.squash, w = 1 / Math.sqrt(sq);
  m.body.scale.set(w, sq, w); m.body.rotation.set(P.leanX, 0, P.leanZ); m.body.position.y = p.restBodyY + P.bob;
  m.arms.forEach((a, i) => a.rotation.set(m.rest.arms[i].x + P.arms[i][0], m.rest.arms[i].y, m.rest.arms[i].z + P.arms[i][1]));
  m.legs.forEach((l, i) => (l.rotation.x = P.legs[i]));
  m.eyes.forEach((e, i) => { e.scale.y = P.blink; e.position.y = p.restEyeY[i] + P.eyeY * 0.4; });
  if (m.prop) m.prop.rotation.y = P.prop;
  p.spin.rotation.set(P.tumble[0], P.tumble[1], P.tumble[2]);
  p.group.scale.setScalar(BUDDY_SCALE * P.scale);
}

// ---------- the world ----------
let world = null;
function buildWorld(cfg) {
  if (world) { scene.remove(world.group); world.group.traverse((o) => { if (o.geometry && !Object.values(G).includes(o.geometry)) o.geometry.dispose(); }); }
  const g = new THREE.Group(), L = cfg.L, D = cfg.DECK, Wd = cfg.W, sh = !low();
  const add = (geo, mat, x, y, z, cast = false) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast && sh; m.receiveShadow = sh; g.add(m); return m; };
  const mx = (x, y, z, ry = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(1, 1, 1));
  // girder bridge: 10 m Blender segments (deck, chevrons, trusses, edge lights, a pier on a hazard-striped footing in the pool every 10 m)
  const segs = []; for (let s0 = -10; s0 < L + 10; s0 += 10) segs.push(mx(0, D, -s0));
  g.add(instanceProp('BridgeSeg', segs, low()));
  // start pad and checkpoint lines
  add(new THREE.BoxGeometry(3.2, 0.5, 3.2), M.steel2, 0, D - 0.25, 2.6); add(new THREE.BoxGeometry(Wd, 0.02, 0.2), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 0, D + 0.01, 0);
  for (let s = cfg.CHECK; s < L; s += cfg.CHECK) { add(new THREE.BoxGeometry(Wd, 0.02, 0.18), new THREE.MeshBasicMaterial({ color: '#2f8cff' }), 0, D + 0.012, -s); for (const sx of [-1, 1]) { add(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 6), M.steel, sx * (Wd / 2 + 0.1), D + 0.7, -s); add(new THREE.PlaneGeometry(0.6, 0.38), new THREE.MeshBasicMaterial({ color: '#2f8cff', side: THREE.DoubleSide }), sx * (Wd / 2 + 0.4), D + 1.2, -s); } }
  // finish gate (Blender) with the FINISH sign and a checkered line on the deck
  const fz = -L;
  add(new THREE.PlaneGeometry(Wd, 0.6), new THREE.MeshBasicMaterial({ map: canvasTex(64, 16, (c) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { c.fillStyle = (i + j) % 2 ? '#111' : '#fff'; c.fillRect(i * 4, j * 4, 4, 4); } }) }), 0, D + 0.015, fz).rotation.x = -Math.PI / 2;
  const gate = makeProp('FinishGate', low()); gate.position.set(0, D, fz); g.add(gate);
  const fin = add(new THREE.PlaneGeometry(3.6, 0.8), new THREE.MeshBasicMaterial({ map: textTex('FINISH', '#fff'), transparent: true }), 0, D + 3.92, fz + 0.24);
  const fin2 = fin.clone(); fin2.position.z = fz - 0.24; fin2.rotation.y = Math.PI; g.add(fin2);
  // the pool: water, a tiled floor you can see through it, Blender walkways all round (wall, coping, lamps, yellow railing)
  const P0 = -15, P1 = L + 15, PH = cfg.POOL_HALF, WY = cfg.WALK_Y;
  const water = new THREE.Mesh(new THREE.PlaneGeometry(2 * PH, P1 - P0).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: waterTex, color: '#ffffff', roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.86 }));
  water.position.set(0, 0, -(P0 + P1) / 2); water.receiveShadow = sh; g.add(water);
  add(new THREE.PlaneGeometry(2 * PH, P1 - P0).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: floorTex }), 0, -2.4, -(P0 + P1) / 2);
  const edges = [];
  for (let s0 = P0; s0 < P1; s0 += 10) { edges.push(mx(PH, 0, -s0)); edges.push(mx(-PH, 0, -(s0 + 10), Math.PI)); }
  for (const x0 of [-20, -10, 0, 10]) edges.push(mx(x0, 0, -P0, -Math.PI / 2));
  for (const x0 of [20, 10, 0, -10]) edges.push(mx(x0, 0, -P1, Math.PI / 2));
  g.add(instanceProp('PoolEdge', edges, low()));
  // grass all round (top level with the walkway), with a hole for the pool
  const grass = lam('#67b54e'), gy = WY - 0.51;
  add(new THREE.BoxGeometry(300, 1, 600), grass, -(PH + 5 + 150), gy, -L / 2); add(new THREE.BoxGeometry(300, 1, 600), grass, PH + 5 + 150, gy, -L / 2);
  add(new THREE.BoxGeometry(2 * (PH + 5), 1, 300), grass, 0, gy, -P0 + 5 + 150); add(new THREE.BoxGeometry(2 * (PH + 5), 1, 300), grass, 0, gy, -P1 - 5 - 150);
  // life rings floating in the pool (they bob in draw())
  const rings = []; for (let i = 0; i < 9; i++) { const s0 = P0 + 4 + ((i * 37) % (P1 - P0 - 8)), x = (i % 2 ? 1 : -1) * (3 + ((i * 13) % 7)); rings.push([x, s0, i]); }
  const ringGroup = instanceProp('LifeRing', rings.map(([x, s0]) => mx(x, 0.05, -s0)), low()); g.add(ringGroup);
  // around the pool: scaffold banner towers, floodlights, tents, flags, trees, far mountains
  const towersB = [[-21, 4], [21, L * 0.35], [-21, L * 0.7], [21, L + 2]].map(([x, s0]) => ({ x, s0, ry: x < 0 ? -Math.PI / 2 : Math.PI / 2 }));
  g.add(instanceProp('BannerTower', towersB.map((t) => mx(t.x, WY, -t.s0, t.ry)), low()));
  const banMat = new THREE.MeshBasicMaterial({ map: bannerTex });
  for (const t of towersB) for (const flip of [0, Math.PI]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 4.6), banMat); b.position.set(t.x, WY + 4.4, -t.s0); b.rotation.y = -t.ry + flip; g.add(b); } // printed on both sides
  g.add(instanceProp('Tower', [[-17, -12], [17, L * 0.6], [-17, L + 12], [17, -6]].map(([x, s0]) => mx(x, WY, -s0, Math.atan2(x, -(L / 2 - s0)))), low()));
  g.add(instanceProp('Tent', [[-25, 12], [25, 30], [-25, L - 6], [25, L + 8], [-26, -8]].map(([x, s0], i) => mx(x, WY, -s0, i * 0.4)), low()));
  g.add(instanceProp('Flag', [[-2.6, L + 1], [2.6, L + 1], [-17.5, 0], [17.5, L * 0.5], [-17.5, L]].map(([x, s0]) => mx(x, Math.abs(x) < 5 ? D : WY, -s0)), low()));
  const trees = [], pines = [];
  for (let i = 0; i < 70; i++) { const side = i % 2 ? 1 : -1, x = side * (27 + ((i * 53) % 40)), s0 = -40 + ((i * 89) % (L + 90)); (i % 3 ? trees : pines).push(mx(x, WY, -s0, i)); }
  for (let i = 0; i < 24; i++) { const x = -45 + ((i * 41) % 90), s0 = i % 2 ? -32 - ((i * 7) % 20) : L + 32 + ((i * 11) % 20); (i % 3 ? trees : pines).push(mx(x, WY, -s0, i)); }
  g.add(instanceProp('Tree', trees, low())); g.add(instanceProp('Pine', pines, low()));
  const hill = lam('#5f9a63'), hill2 = lam('#7fa6c9');
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = 170 + (i % 3) * 30, hgt = 35 + ((i * 37) % 40); const m = new THREE.Mesh(new THREE.ConeGeometry(45 + (i % 4) * 10, hgt, 7), i % 2 ? hill : hill2); m.position.set(Math.cos(a) * r, hgt / 2 - 2, -L / 2 + Math.sin(a) * r); g.add(m); }
  // the finish gate's big arrow screen (scrolls in draw())
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.7), new THREE.MeshBasicMaterial({ map: arrowTex })); screen.position.set(0, D + 5.55, fz + 0.19); g.add(screen);
  const screen2 = screen.clone(); screen2.position.z = fz - 0.19; screen2.rotation.y = Math.PI; g.add(screen2);
  bakeStatic(g); scene.add(g); world = { group: g, water, rings, ringGroup, mx };
}
// Phones choke on hundreds of draw calls: merge every plain static mesh that shares a material into one.
function bakeStatic(g) {
  g.updateMatrixWorld(true); const groups = new Map(), drop = [];
  g.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material) || o.geometry.index === undefined) return;
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); geo.applyMatrix4(o.matrixWorld);
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    if (!geo.attributes.uv) return;
    const key = o.material.uuid + (o.castShadow ? 's' : ''); if (!groups.has(key)) groups.set(key, { mat: o.material, cast: o.castShadow, geos: [] });
    groups.get(key).geos.push(geo); drop.push(o);
  });
  for (const o of drop) o.removeFromParent();
  for (const { mat, cast, geos } of groups.values()) { const m = new THREE.Mesh(mergeGeometries(geos), mat); m.castShadow = cast; m.receiveShadow = !low(); g.add(m); geos.forEach((x) => x.dispose()); }
}

// ---------- a Blender slingshot (grip in the shooter's colour) with a live rubber band, and its shooter ----------
const POUCH = new THREE.Vector3(0, 1.5, 0.05), POUCH_BACK = 0.85;
function makeCannon(color, hat, name, mine) {
  const sl = makeSling(color, low()), g = new THREE.Group(), yaw = new THREE.Group(); g.add(yaw); yaw.add(sl.root);
  const bands = sl.tips.map(() => { const b = new THREE.Mesh(G.band, M.band); yaw.add(b); return b; });
  const pouch = new THREE.Mesh(G.pouch, M.pouch); yaw.add(pouch);
  const loaded = new THREE.Mesh(low() ? G.balloonLow : G.balloon, balloonMat(color)); yaw.add(loaded);
  const who = makePerson(hat, color); who.group.position.set(0, 0, 0.75); yaw.add(who.group);
  const tag = nameTag(name, color); tag.position.set(0, 2.6, 0.7); tag.visible = !mine; g.add(tag);
  scene.add(g); return { group: g, yaw, tips: sl.tips.map((t) => t.position.clone()), bands, pouch, loaded, who, color, recoil: 0 };
}
// stretch a band mesh (unit cylinder along +y) from a to b, in the slingshot's own space
const up = new THREE.Vector3(0, 1, 0), tmpA = new THREE.Vector3();
function stretchBand(m, a, b) { tmpA.subVectors(b, a); const l = tmpA.length(); m.position.copy(a); m.scale.set(1, Math.max(0.01, l), 1); m.quaternion.setFromUnitVectors(up, tmpA.normalize()); }

// ---------- splashes: droplets and ripples ----------
const DROPS = 260, drops = Array.from({ length: DROPS }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 1 }));
let dropMesh = null, dropNext = 0; const ripples = [];
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color();
function splash(pos, color, n, speed, ripple = 0) {
  if (!dropMesh) { dropMesh = new THREE.InstancedMesh(G.drop, M.drop, DROPS); dropMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); dropMesh.frustumCulled = false; scene.add(dropMesh); for (let i = 0; i < DROPS; i++) dropMesh.setColorAt(i, tmpC.set('#ffffff')); }
  if (low()) n = Math.ceil(n * 0.6);
  for (let i = 0; i < n; i++) {
    const idx = dropNext, d = drops[idx]; dropNext = (dropNext + 1) % DROPS; const a = Math.random() * Math.PI * 2, up2 = 0.5 + Math.random();
    d.life = 0.5 + Math.random() * 0.5; d.p.copy(pos); d.v.set(Math.cos(a) * speed * Math.random(), up2 * speed, Math.sin(a) * speed * Math.random()); d.s = 0.6 + Math.random() * 0.9;
    dropMesh.setColorAt(idx, tmpC.set(Math.random() < 0.5 ? color : '#bdeeff'));
  }
  dropMesh.instanceColor.needsUpdate = true;
  if (ripple) { const r = new THREE.Mesh(G.ripple, M.ripple.clone()); r.position.set(pos.x, 0.03, pos.z); r.userData = { t: 0, max: ripple }; scene.add(r); ripples.push(r); }
}
function stepSplashes(dt) {
  if (!dropMesh) return;
  for (let i = 0; i < DROPS; i++) {
    const d = drops[i];
    if (d.life > 0) { d.life -= dt; d.v.y -= 14 * dt; d.p.addScaledVector(d.v, dt); if (d.p.y < 0) d.life = 0; }
    tmpS.setScalar(d.life > 0 ? d.s * Math.min(1, d.life * 3) : 0); tmpM.compose(d.p, tmpQ, tmpS); dropMesh.setMatrixAt(i, tmpM);
  }
  dropMesh.instanceMatrix.needsUpdate = true;
  for (let i = ripples.length - 1; i >= 0; i--) { const r = ripples[i], u = r.userData; u.t += dt; const k = u.t / 1.1; r.scale.setScalar(0.3 + k * u.max); r.material.opacity = 0.6 * (1 - k); if (k >= 1) { scene.remove(r); r.material.dispose(); ripples.splice(i, 1); } }
}

// ---------- match state ----------
let B = null, me = 0, view = null, players = [], acc = 0, last = 0, state = 'menu', msgT = 0, lastHud = 0;
const ballMeshes = new Map();
let dots = [], pullHeld = false, camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), camInit = false, shake = 0;
const keys = new Set(), touch = { j: false }, stick = { on: false, id: null, x: 0, y: 0, cx: 0, cy: 0 };
let aim = { s: 0, x: 0, has: false }, aimTouchId = null;

function setupPlayers() {
  const nb = Math.max(1, Math.min(5, +S.wbBots || 4)), mine = (+S.wbHat || 0) % 8; // char = which hat
  const bots = ROSTER.slice(0, nb).map((r, i) => ({ name: r.name, char: r.char === mine ? (r.char + 3) % 8 : r.char, color: COLORS[r.color], isBot: true }));
  const used = new Set(bots.map((b) => b.color)); const myCol = COLORS.find((c) => !used.has(c)) || COLORS[7];
  players = [{ name: myName(), char: mine, color: myCol, isBot: false }, ...bots];
}

function startMatch() {
  S = readS(); setupPlayers(); me = 0;
  B = createBridge({ players, seed: (Math.random() * 1e9) | 0, options: { length: S.wbLen, difficulty: S.wbDiff } });
  buildWorld(B.cfg); applyQuality(); buildRound();
  state = 'play'; acc = 0; last = performance.now(); camInit = false;
  $('menu').style.display = 'none'; $('res').style.display = 'none'; $('hHint').style.display = ''; $('hud').style.display = 'block'; $('quit').style.display = 'block';
  if (menuBuddy) { scene.remove(menuBuddy.group); menuBuddy = null; }
  audio.music(false); buildStrip(); hud(true); roundIntro();
}
// runner figure and cannons for the current round
function buildRound() {
  if (view) { scene.remove(view.runner.group); view.cannons.forEach((c) => scene.remove(c.group)); }
  const r = B.runner, rp = players[r.id], runner = makePerson(rp.char, rp.color), tag = nameTag(rp.name, rp.color);
  tag.position.set(0, 2.25, 0); tag.visible = r.id !== me; runner.group.add(tag); scene.add(runner.group);
  const cannons = new Map(); for (const c of B.cannons) cannons.set(c.id, makeCannon(players[c.id].color, players[c.id].char, players[c.id].name, c.id === me));
  view = { runner, cannons, tag };
  for (const m of ballMeshes.values()) scene.remove(m); ballMeshes.clear(); pullHeld = false; audio.stretch(false);
  if (!dots.length) dots = Array.from({ length: 9 }, () => { const d = new THREE.Mesh(G.dot, M.dot); scene.add(d); return d; });
  const myC = B.cannons.find((c) => c.id === me); aim = { s: myC ? myC.aimS : 0, x: 0, has: false };
  camInit = false; $('touch').style.display = isTouch && r.id === me ? 'block' : 'none';
}
const iRun = () => B && B.runner.id === me;

function message(html, secs = 1.6) { const m = $('hMsg'); m.innerHTML = html; m.style.opacity = 1; msgT = secs; }
function roundIntro() {
  const r = B.runner, name = iRun() ? 'YOU' : esc(players[r.id].name);
  message(`ROUND ${B.round} / ${B.rounds}<small>${name} ${iRun() ? 'RUN' : 'RUNS'}!</small>`, B.cfg.INTRO);
  $('hHint').textContent = iRun() ? (isTouch ? 'Stick to walk or run · JUMP · dodge the water balloons' : 'W run · Shift+W walk · S back · A/D dodge · Space jump · dodge the water balloons') : (isTouch ? 'Touch and hold to pull, drag to aim, lift to fire' : 'Hold left click to pull the band · aim with the mouse · let go to fire');
}
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ---------- input ----------
addEventListener('keydown', (e) => { if (state !== 'play') return; keys.add(e.code); if (e.code === 'Space') e.preventDefault(); if (e.code === 'Escape') toMenu(); });
addEventListener('keyup', (e) => keys.delete(e.code));
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitP = new THREE.Vector3();
function aimAt(cx, cy) {
  if (!B || iRun()) return; plane.constant = -(B.cfg.DECK + B.cfg.BALL_R);
  ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  if (ray.ray.intersectPlane(plane, hitP)) { aim.s = -hitP.z; aim.x = hitP.x; aim.has = true; }
}
canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') aimAt(e.clientX, e.clientY); else if (e.pointerId === aimTouchId) aimAt(e.clientX, e.clientY - 70); });
canvas.addEventListener('pointerdown', (e) => { // hold to pull the slingshot band
  audio.unlock(); if (state !== 'play' || iRun()) return;
  if (e.pointerType === 'mouse') { if (e.button !== 0) return; aimAt(e.clientX, e.clientY); pullHeld = true; } else { aimTouchId = e.pointerId; aimAt(e.clientX, e.clientY - 70); pullHeld = true; }
});
const letGo = (e) => { if (e.pointerType === 'mouse' ? e.button === 0 : e.pointerId === aimTouchId) { aimTouchId = null; pullHeld = false; } };
canvas.addEventListener('pointerup', letGo); canvas.addEventListener('pointercancel', letGo); addEventListener('blur', () => { pullHeld = false; keys.clear(); });
{ // JUMP button
  const el = $('tJ'); el.addEventListener('pointerdown', (e) => { e.preventDefault(); audio.unlock(); touch.j = true; el.setPointerCapture(e.pointerId); });
  for (const ev of ['pointerup', 'pointercancel']) el.addEventListener(ev, () => { touch.j = false; });
}
{ // the move stick (left): push up to walk, all the way to run, down to step back, sideways to dodge
  const pad = $('tStick'), knob = $('tKnob'), RAD = 56;
  const move = (e) => { const dx = e.clientX - stick.cx, dy = e.clientY - stick.cy, l = Math.hypot(dx, dy), k = l > RAD ? RAD / l : 1;
    stick.x = (dx * k) / RAD; stick.y = (-dy * k) / RAD; knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`; };
  pad.addEventListener('pointerdown', (e) => { e.preventDefault(); audio.unlock(); const r = pad.getBoundingClientRect(); stick.cx = r.left + r.width / 2; stick.cy = r.top + r.height / 2; stick.on = true; stick.id = e.pointerId; pad.setPointerCapture(e.pointerId); move(e); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === stick.id) move(e); });
  for (const ev of ['pointerup', 'pointercancel']) pad.addEventListener(ev, () => { stick.on = false; stick.id = null; stick.x = stick.y = 0; knob.style.transform = ''; });
}
function myInput() {
  if (iRun()) {
    const L = keys.has('KeyA') || keys.has('ArrowLeft'), R = keys.has('KeyD') || keys.has('ArrowRight');
    const F = keys.has('KeyW') || keys.has('ArrowUp'), Bk = keys.has('KeyS') || keys.has('ArrowDown'), walk = keys.has('ShiftLeft') || keys.has('ShiftRight');
    let steer = (R ? 1 : 0) - (L ? 1 : 0), fwd = (F ? 1 : 0) - (Bk ? 1 : 0), run = !walk;
    if (stick.on) { steer = Math.abs(stick.x) > 0.25 ? Math.sign(stick.x) * Math.min(1, (Math.abs(stick.x) - 0.25) / 0.5) : 0; fwd = stick.y > 0.2 ? 1 : stick.y < -0.35 ? -1 : 0; run = stick.y > 0.7; } // small push walks, full push runs
    return { steer, fwd, run, jump: keys.has('Space') || touch.j };
  }
  const c = B.cannons.find((q) => q.id === me); if (!c) return null;
  return { aim: aim.has ? [aim.s, aim.x] : [c.aimS, c.aimX], pull: pullHeld || keys.has('Space') };
}

// ---------- sound for sim events ----------
function nearness(s, x) { const d = camera.position.distanceTo(W(s, x, B.cfg.DECK)); return Math.max(0, Math.min(1, 1.3 - d / 30)); }
function onEvents(ev) {
  for (const e of ev) {
    switch (e.type) {
      case 'count': audio.sfx('beep'); setTimeout(() => state === 'play' && B.phase === 'count' && audio.sfx('beep'), 1000); setTimeout(() => state === 'play' && B.phase === 'count' && audio.sfx('beep'), 2000); message('3', 1); setTimeout(() => B?.phase === 'count' && message('2', 1), 1000); setTimeout(() => B?.phase === 'count' && message('1', 1), 2000); break;
      case 'go': audio.sfx('whistle'); message('GO!', 0.8); break;
      case 'pull': if (e.id === me) audio.stretch(true); break;
      case 'unpull': if (e.id === me) audio.stretch(false); break;
      case 'fire': { const c = B.cannons.find((q) => q.id === e.id); if (e.id === me) audio.stretch(false); audio.sfx('twang', c ? nearness(c.s, c.x) : 0.5); const v = view.cannons.get(e.id); if (v) { v.recoil = 1; kick(v.who.rig, 'fire'); } break; }
      case 'pop': { const at = W(e.s, e.x, e.y + 0.1); splash(at, players[e.by].color, e.on === 'water' ? 10 : 18, e.on === 'water' ? 3 : 4.5, e.on === 'water' ? 1.6 : 0); audio.sfx(e.on === 'water' ? 'plop' : 'pop', nearness(e.s, e.x)); break; }
      case 'splash': { splash(W(e.s, e.x, 0.1), '#ffffff', 46, 7, 4); audio.sfx('splash'); break; }
      case 'hit': splash(W(e.s, e.x, e.y), players[e.by].color, 24, 4.5); audio.sfx('pop', 1); kick(view.runner.rig, 'hit', Math.sign(B.runner.kx) || 1); if (view.cannons.get(e.by)) kick(view.cannons.get(e.by).who.rig, 'cheer'); audio.sfx('hit'); shake = iRun() ? 0.5 : 0.15; if (e.by === me) message('HIT! +1', 0.7); else if (iRun()) message(`<small>${esc(players[e.by].name)} got you!</small>`, 0.8); break;
      case 'fall': audio.sfx('ooh'); if (e.by === me) message('KNOCK-OFF! +3', 1.1); else if (iRun()) message('SPLAT!<small>back to the checkpoint</small>', 1.3); else if (e.by >= 0) message(`<small>${esc(players[e.by].name)} knocked them off!</small>`, 1.1); break;
      case 'jump': if (iRun()) audio.sfx('jump'); break;
      case 'respawn': kick(view.runner.rig, 'respawn'); break;
      case 'hop': if (e.id === me) { message('<small>moving up the pool…</small>', 1); audio.stretch(false); } audio.sfx('hop', 0.6); break;
      case 'checkpoint': if (iRun()) message('<small>✔ checkpoint</small>', 0.8); break;
      case 'finish': audio.sfx('horn'); audio.sfx('cheer'); break;
      case 'roundEnd': { if (!e.finished) audio.sfx('horn'); const p = players[e.runner]; message(`${e.finished ? 'MADE IT!' : 'TIME!'}<small>${esc(e.runner === me ? 'You' : p.name)} +${e.pts} points</small>`, B.cfg.END - 0.2); break; }
      case 'round': buildRound(); buildStrip(); roundIntro(); break;
      case 'done': showResults(); break;
    }
  }
}

// ---------- per-frame drawing ----------
const tmpV = new THREE.Vector3();
function draw(dt) {
  const cfg = B.cfg, r = B.runner, rv = view.runner;
  // runner
  const falling = r.fall > 0;
  rv.group.position.copy(W(r.s, r.x, r.y));
  animPerson(rv, dt, { speed: falling ? 0 : r.vs, air: r.air, vy: r.vy, steer: r.steer - r.kx * 0.5, falling });
  rv.blob.visible = !r.air && !falling; rv.group.visible = !(r.grace > 0 && Math.floor(r.grace * 10) % 2 === 1);
  // slingshots: follow their spot, turn toward the aim, the band and pouch pull back with the pull, the shooter leans back holding it
  for (const c of B.cannons) {
    const v = view.cannons.get(c.id); if (!v) continue;
    v.group.position.set(c.x, cfg.WALK_Y + (c.move > 0 ? Math.abs(Math.sin(Math.PI * 3 * (1 - c.move / cfg.MOVE_TIME))) * 0.15 : 0), -c.s);
    const m = muzzle(cfg, c), dx = c.aimX - m.x, ds = c.aimS - m.s, yaw = Math.atan2(-dx, ds);
    let dy = yaw - v.yaw.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); v.yaw.rotation.y += dy * Math.min(1, dt * 10);
    v.recoil = Math.max(0, v.recoil - dt * 6);
    const pull = c.pulling ? c.pull : 0, wob = v.recoil * Math.sin(v.recoil * 30) * 0.12; // after a shot the band snaps forward and wobbles
    const pp = POUCH.clone().add(new THREE.Vector3(0, -pull * 0.15, pull * POUCH_BACK - wob));
    v.tips.forEach((t, i) => stretchBand(v.bands[i], t, pp)); v.pouch.position.copy(pp);
    v.loaded.visible = c.move <= 0 && (c.pulling || c.reload <= 0); v.loaded.position.copy(pp).add(new THREE.Vector3(0, 0.05, 0.02));
    v.who.group.position.z = 0.75 + pull * POUCH_BACK * 0.8;
    animPerson(v.who, dt, { speed: c.move > 0 ? 1.5 : 0, air: false, vy: 0, steer: 0, falling: false });
    if (c.pulling) { const mm = v.who.m; mm.arms.forEach((a) => { a.rotation.x = -1.35 - pull * 0.2; }); mm.body.rotation.x = 0.12 + pull * 0.15; }
  }
  // water balloons: wobble in flight (no landing rings: the runner has to judge them)
  const live = new Set();
  for (const b of B.balls) {
    live.add(b.n); let m = ballMeshes.get(b.n);
    if (!m) { m = new THREE.Mesh(low() ? G.balloonLow : G.balloon, balloonMat(players[b.by].color)); m.add(new THREE.Mesh(G.knot, m.material)); m.castShadow = !low(); scene.add(m); ballMeshes.set(b.n, m); }
    m.position.copy(W(b.s, b.x, b.y)); const j = Math.sin(b.age * 26) * 0.07; m.scale.set(1 + j, 1 - j, 1 + j); m.rotation.z += dt * 2; m.rotation.x += dt * 1.3;
  }
  for (const [n, m] of ballMeshes) if (!live.has(n)) { scene.remove(m); ballMeshes.delete(n); }
  // while I pull: only the first part of the arc (judging the pull is the skill)
  const myC = B.cannons.find((c) => c.id === me), showArc = !!myC && myC.pulling && B.phase === 'play';
  dots.forEach((d) => (d.visible = showArc));
  if (showArc) {
    const m = muzzle(cfg, myC), ds = myC.aimS - m.s, dx = myC.aimX - m.x, l = Math.hypot(ds, dx) || 1, v = speedFor(cfg, myC.pull), vh = v * Math.cos(cfg.LAUNCH_ANG), vy = v * Math.sin(cfg.LAUNCH_ANG);
    dots.forEach((dd, i) => { const t = 0.06 + i * 0.065; dd.position.copy(W(m.s + (ds / l) * vh * t, m.x + (dx / l) * vh * t, m.y + vy * t - 0.5 * cfg.BALL_GRAV * t * t)); dd.material.opacity = 0.8 - i * 0.07; });
  }
  // the pool: water drifts, life rings bob, the finish screen's arrows scroll
  waterTex.offset.x += dt * 0.012; waterTex.offset.y += dt * 0.02; arrowTex.offset.x -= dt * 0.8;
  if (world.ringGroup) { const t = performance.now() / 1000; world.rings.forEach(([x, s0, i]) => { const mx = world.mx(x, 0.05 + Math.sin(t * 1.3 + i) * 0.06, -s0, t * 0.1 + i); world.ringGroup.children.forEach((im) => im.setMatrixAt(i, mx)); }); world.ringGroup.children.forEach((im) => (im.instanceMatrix.needsUpdate = true)); }
  stepSplashes(dt);
  // camera
  let want, look;
  if (iRun()) {
    if (falling) { // watch yourself fall into the pool, from the side
      const at = W(r.s, r.x, r.y), side = Math.sign(r.x) || 1; want = W(r.s - 3.5, r.x + side * 5.5, Math.max(r.y + 3.5, 3.5)); look = at.clone().add(new THREE.Vector3(0, 0.4, 0)); // out to the side, so the bridge never hides you
    } else {
      const base = W(r.s, r.x * 0.5, cfg.DECK);
      want = base.clone().add(new THREE.Vector3(0, 3.1, 5.4)); look = base.clone().add(new THREE.Vector3(0, 0.6, -7));
    }
  } else if (myC) {
    const side = Math.sign(myC.x), cpos = W(myC.s, myC.x, cfg.WALK_Y);
    const target = W(falling ? r.cp : r.s, 0, cfg.DECK), portrait = innerHeight > innerWidth;
    want = cpos.clone().add(new THREE.Vector3(side * (portrait ? 6 : 4.8), portrait ? 8 : 6.2, 0)).add(tmpV.copy(cpos).sub(target).setY(0).normalize().multiplyScalar(portrait ? 7 : 6.5)); // high and behind: your slingshot sits low, the bridge stays clear
    want.x = Math.sign(want.x) * Math.min(Math.abs(want.x), 18.5); // stay inside the banner towers
    look = target.clone().lerp(W(myC.aimS, myC.aimX, cfg.DECK), 0.4).add(new THREE.Vector3(0, 0.5, 0));
  }
  if (!camInit) { camPos.copy(want); camLook.copy(look); camInit = true; }
  const k = Math.min(1, dt * 5); camPos.lerp(want, k); camLook.lerp(look, Math.min(1, dt * 7));
  camera.position.copy(camPos); if (shake > 0) { camera.position.x += (Math.random() - 0.5) * shake * 0.4; camera.position.y += (Math.random() - 0.5) * shake * 0.4; shake = Math.max(0, shake - dt * 2); }
  camera.lookAt(camLook);
  if (sun.castShadow) { sun.target.position.copy(W(r.s, 0, cfg.DECK)); sun.position.copy(sun.target.position).add(new THREE.Vector3(-20, 30, -40)); }
}

// ---------- HUD ----------
function buildStrip() {
  $('hStrip').replaceChildren(...players.map((p, i) => {
    const d = document.createElement('div'); d.className = 'chip' + (B.runner.id === i ? ' run' : ''); d.style.setProperty('--c', p.color);
    const b = document.createElement('b'); b.textContent = B.runner.id === i ? '🏃' : '◎'; const n = document.createElement('span'); n.textContent = i === me ? 'You' : p.name;
    const s = document.createElement('span'); s.className = 's'; s.dataset.i = i; d.append(b, n, s); return d;
  }));
}
function hud(force) {
  const now = performance.now(); if (!force && now - lastHud < 100) return; lastHud = now;
  const cfg = B.cfg, left = Math.max(0, B.phase === 'play' ? cfg.TIME - B.t : B.phase === 'end' ? cfg.TIME - Math.min(B.t, cfg.TIME) : cfg.TIME);
  $('hRound').innerHTML = `ROUND <em>${B.round}</em> / ${B.rounds}`;
  const tl = Math.ceil(left); $('hTime').textContent = `⏱ 00:${String(Math.min(99, tl)).padStart(2, '0')}`; $('hTime').classList.toggle('low', tl <= 10 && B.phase === 'play');
  $('hProg').firstChild.style.width = `${Math.min(100, (B.runner.s / cfg.L) * 100)}%`;
  for (const el of $('hStrip').querySelectorAll('.s')) el.textContent = B.players[+el.dataset.i].score;
  const myC = B.cannons.find((c) => c.id === me), rl = $('hReload');
  rl.style.display = myC && B.phase === 'play' ? 'block' : 'none';
  if (myC) { const pulling = myC.pulling; rl.firstChild.style.width = `${Math.round((pulling ? myC.pull : 1 - Math.max(0, myC.reload) / cfg.RELOAD) * 100)}%`; rl.firstChild.style.background = pulling ? `hsl(${40 - myC.pull * 40} 100% 55%)` : '#3fa9ff'; }
  $('hHint').style.opacity = B.phase === 'play' && B.t > 6 ? 0 : 1;
}

// ---------- results ----------
function showResults() {
  state = 'results'; audio.music(true); audio.sfx('cheer');
  const order = [...B.players].sort((a, b) => b.score - a.score), champ = players[B.champion];
  $('rTitle').textContent = B.champion === me ? 'YOU WIN!' : `${champ.name.toUpperCase()} WINS!`;
  $('rSub').textContent = `${B.rounds} rounds · bridge ${B.cfg.L} m · ${B.cfg.difficulty} bots`;
  const head = document.createElement('tr'); head.innerHTML = '<td></td><td>Player</td><td class="n">Run</td><td class="n">Hits</td><td class="n">KO</td><td class="n">Total</td>';
  $('rTable').replaceChildren(head, ...order.map((p, i) => {
    const tr = document.createElement('tr'), cells = [`${i + 1}`, p.id === me ? 'You' : players[p.id].name, `${p.run?.pts ?? 0}${p.run?.finished ? ' ✔' : ''}`, p.hits, p.kos, p.score];
    cells.forEach((c, j) => { const td = document.createElement('td'); td.textContent = c; if (j >= 2) td.className = 'n'; if (j === 1) td.style.color = players[p.id].color; tr.append(td); }); return tr;
  }));
  $('res').style.display = 'block'; $('hHint').style.display = $('hReload').style.display = 'none'; $('touch').style.display = 'none'; $('quit').style.display = 'none';
}
function toMenu() {
  if (view) { scene.remove(view.runner.group); view.cannons.forEach((c) => scene.remove(c.group)); view = null; }
  for (const m of ballMeshes.values()) scene.remove(m); ballMeshes.clear(); dots.forEach((d) => (d.visible = false)); pullHeld = false; audio.stretch(false);
  refreshMenuBuddy();
  state = 'menu'; $('hud').style.display = 'none'; $('res').style.display = 'none'; $('quit').style.display = 'none'; $('touch').style.display = 'none'; $('menu').style.display = 'flex';
  audio.music(true);
}
$('rAgain').onclick = () => { audio.unlock(); startMatch(); };
$('rMenu').onclick = () => { audio.unlock(); toMenu(); };
$('quit').onclick = () => toMenu();

// ---------- menu ----------
function seg(id, opts, key, labels) {
  const el = $(id), render = () => el.replaceChildren(...opts.map((o, i) => { const b = document.createElement('button'); b.textContent = labels ? labels[i] : o; b.className = String(S[key]) === String(o) ? 'on' : ''; b.onclick = () => { audio.unlock(); audio.sfx('click'); save({ [key]: o }); render(); if (key === 'quality') applyQuality(); if (key === 'wbHat' || key === 'quality') refreshMenuBuddy(); }; return b; }));
  render();
}
function menu() {
  $('mName').value = (() => { try { return JSON.parse(localStorage.getItem('gk-profile') || '{}').name || ''; } catch (e) { return ''; } })();
  $('mName').addEventListener('input', (e) => { try { const p = JSON.parse(localStorage.getItem('gk-profile') || '{}'); p.name = e.target.value.slice(0, 12); localStorage.setItem('gk-profile', JSON.stringify(p)); } catch (err) {} });
  seg('mRider', HAT_NAMES.map((_, i) => String(i)), 'wbHat', HAT_NAMES);
  seg('mBots', [1, 2, 3, 4, 5], 'wbBots'); seg('mDiff', ['easy', 'normal', 'hard'], 'wbDiff', ['Easy', 'Normal', 'Hard']);
  seg('mLen', ['short', 'long'], 'wbLen', ['Short 60 m', 'Long 100 m']); seg('mQual', ['low', 'high'], 'quality', ['Low (phones)', 'High']);
  $('mPlay').onclick = () => { audio.unlock(); startMatch(); };
  document.addEventListener('pointerdown', () => { audio.unlock(); if (state === 'menu') audio.music(true); }, { once: true });
}

// a menu backdrop: the empty bridge from the side
// the menu shows your own buddy on the start pad, wearing the hat you pick
let menuBuddy = null, menuHop = 2;
function refreshMenuBuddy() {
  if (menuBuddy) scene.remove(menuBuddy.group);
  S = readS(); setupPlayers(); menuBuddy = makePerson(players[0].char, players[0].color);
  menuBuddy.group.position.set(0, 6, 2.4); scene.add(menuBuddy.group); kick(menuBuddy.rig, 'cheer');
}
function menuCamera(t, dt) {
  const narrow = innerWidth < 700;
  camera.position.set(narrow ? 0 : -1.25 + Math.sin(t * 0.3) * 0.15, 7.45, narrow ? -1.6 : -1.4); camera.lookAt(narrow ? 0 : -1.0, narrow ? 6.5 : 6.75, 2.4);
  if (menuBuddy) {
    menuBuddy.group.rotation.y = -0.35 + Math.sin(t * 0.6) * 0.3; // face the camera (buddies face -z), sway a little
    if ((menuHop -= dt) <= 0) { kick(menuBuddy.rig, Math.random() < 0.5 ? 'cheer' : 'jump'); menuHop = 2.5 + Math.random() * 2; }
    animPerson(menuBuddy, dt, { speed: 0, air: false, vy: 0, steer: 0, falling: false });
  }
}

// ---------- main loop ----------
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
  if (state === 'menu') { menuCamera(now / 1000, dt); renderer.render(scene, camera); return; }
  if (state === 'play' && B) {
    acc += dt;
    while (acc >= H) {
      const inputs = new Map(), inp = myInput(); if (inp) inputs.set(me, inp);
      onEvents(stepBridge(B, H, inputs)); acc -= H; if (state !== 'play') break;
    }
  }
  if (B && view) { draw(dt); hud(); }
  if (msgT > 0) { msgT -= dt; if (msgT <= 0) $('hMsg').style.opacity = 0; }
  renderer.render(scene, camera);
}

// ---------- boot ----------
(async () => {
  applyQuality(); menu();
  try { await loadBridgeModels(); } catch (e) { $('load').textContent = 'Could not load the models. Check your connection and refresh.'; return; }
  buildWorld(createBridge({ players: [{}, {}], seed: 1 }).cfg); refreshMenuBuddy();
  globalThis.__bbbInfo = () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles });
  $('load').style.display = 'none'; last = performance.now(); requestAnimationFrame(frame);
})();
