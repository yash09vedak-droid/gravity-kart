// Bridge Basket Blast on screen: menu, the bridge world, runner and cannons, cameras, aiming, HUD and results.
// The rules and physics live in shared/bridge.js (no drawing there). Solo vs bots for now; online rooms come next.
import * as THREE from 'three';
import { HAT_ICONS } from './hat-icons.js';
import { initFullscreen } from './fullscreen.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mouseDelta } from './mouselook.js';
import { loadBridgeModels, makeBuddy, makeSling, makeProp, instanceProp, HAT_NAMES, loadAllChars, onCharLoaded } from './bridge-models.js';
import { createRig, stepRig, kick } from './buddy-physics.js';
import { createBridge, stepBridge, platform, platformCount, muzzle, spotNodes, tubeCross } from '../shared/bridge.js';
import { ROSTER } from '../shared/rivals.js';
import { COLORS, CHARACTERS, CHAR_BASE, cleanChar } from '../shared/protocol.js';
import { createBridgeAudio } from './bridge-audio.js';
import { initBridgeLobby } from './bridge-lobby.js';
import { createWrecking, stepWrecking } from '../shared/wrecking.js';
import { createWreckView, TEASES, teaseUrl } from './wrecking-view.js';
import { createLap, stepLap, lapTime } from '../shared/lap.js';
import { stepClimb, frameAt, wrap, clearView, handAt, pitchTo } from '../shared/climb.js';
import { createClimbView } from './climb-view.js';
import { createHill, stepHill } from '../shared/hill.js';
import { createMount, stepMount } from '../shared/mount.js';
import { createHillView } from './hill-view.js';
import { initCrazy, crazy } from './crazy.js';
import { buildBeach } from './beach.js';

const H = 1 / 120, $ = (id) => document.getElementById(id);
const isTouch = matchMedia('(pointer: coarse)').matches;

// ---------- settings (shared gk-settings, so rider, graphics and volumes match the other games) ----------
const DEF = { mouseInv: 'off', mouseSpd: 'normal', wbHat: 3, quality: isTouch ? 'low' : 'high', music: 60, sfx: 100, wbBots: 4, wbDiff: 'normal', wbLen: 'short', wbCourse: 'bridge' };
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
  gr.addColorStop(0, '#1e9bff'); gr.addColorStop(0.5, '#5cc8ff'); gr.addColorStop(0.8, '#aee8ff'); gr.addColorStop(1, '#eafcff'); // v1.55.2: brighter toy-beach sky
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
scene.background = skyTex(); scene.fog = new THREE.Fog('#c9efff', 120, 420);
scene.add(new THREE.HemisphereLight('#f2fbff', '#ffe2a0', 1.5));
const sun = new THREE.DirectionalLight('#fff3dc', 2.7); sun.position.set(-25, 45, -30); scene.add(sun, sun.target);
sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 160 });
function applyQuality() {
  const q = low(); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q ? 1 : 1.75));
  renderer.shadowMap.enabled = !q; sun.castShadow = !q; resize();
}
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 78 : 62; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);

// world mapping: sim s (along the bridge) -> -z, x -> x, y -> y
let S_OFF = 0; // v1.55.1 lap: course 2 is built after the bridge in the same world; while it is played, its s starts here
const W = (s, x, y) => (B?.kind === 'climb' ? cvW(s, x, y) : new THREE.Vector3(x, y, -(s + S_OFF))); // v1.72.0: course 3's route is bent round the lighthouse
const cvW = (s, x, y) => { const p = wrap(B.cfg, s, x, y); return new THREE.Vector3(p[0], p[1], p[2] + B.cfg.CZ); };
const WV = (X, Y, Z) => new THREE.Vector3(X, Y, Z + (B?.cfg.CZ || 0)); // course 3: a world point (stones, throwers)
const LAP_GAP = 4, LAP_OFF = 60 + LAP_GAP; // the corner between the bridge's finish (60 m) and the start of Wrecking Run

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
  g.fillStyle = '#1a78d2'; g.fillRect(0, 0, w, h); // deeper pool blue (v1.41.7)
  g.strokeStyle = 'rgba(200,232,255,.24)'; g.lineWidth = 3;
  for (let i = 0; i < 40; i++) { const x = Math.random() * w, y = Math.random() * h, r = 14 + Math.random() * 30; g.beginPath(); g.ellipse(x, y, r, r * 0.6, Math.random() * 3, 0, Math.PI * (0.6 + Math.random())); g.stroke(); }
  g.strokeStyle = 'rgba(0,60,120,.12)'; g.lineWidth = 6; for (let i = 0; i < 18; i++) { g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 20 + Math.random() * 40, 0, 2); g.stroke(); }
}, [10, 10]);
const floorTex = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#4f9fe0'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(220,240,255,.45)'; g.lineWidth = 3; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32, h); g.moveTo(0, i * 32); g.lineTo(w, i * 32); g.stroke(); } }, [12, 30]);
const bannerTex = canvasTex(256, 384, (g, w, h) => { // the event banner on the scaffold towers
  g.fillStyle = '#141a3a'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#ff6a1a'; g.beginPath(); g.moveTo(0, h); g.lineTo(w, h * 0.55); g.lineTo(w, h * 0.72); g.lineTo(0, h); g.fill();
  g.fillStyle = '#ffc21a'; g.beginPath(); g.moveTo(0, h); g.lineTo(w, h * 0.78); g.lineTo(w, h * 0.84); g.fill();
  g.textAlign = 'center'; g.font = '400 50px Bungee, Impact, sans-serif';
  [['CHAOS CLUB', '#ffb21a'], ['DUNK', '#ffffff'], ['DASH', '#ffffff']].forEach(([t, c], i) => { g.font = i ? '400 50px Bungee, Impact, sans-serif' : '400 34px Bungee, Impact, sans-serif'; g.fillStyle = c; g.fillText(t, w / 2, 90 + i * 62); });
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
  band: new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).translate(0, 0.5, 0), pouch: new THREE.SphereGeometry(0.15, 14, 6, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38).scale(1.15, 1, 0.75).rotateX(-Math.PI / 2),
  blob: new THREE.CircleGeometry(0.45, 16).rotateX(-Math.PI / 2),
};
const lam = (c) => new THREE.MeshLambertMaterial({ color: c });
const BALLOON_PAL = ['#ff4d6d', '#ffb703', '#3ddc84', '#3fa9ff', '#b06bff', '#ff7ad9']; // tub colours (index = sim's balloon col)
const balloonMats = new Map(); // one glossy balloon material per colour
const balloonMat = (col) => { if (!balloonMats.has(col)) balloonMats.set(col, new THREE.MeshStandardMaterial({ color: new THREE.Color(col).lerp(new THREE.Color('#ffffff'), 0.15), roughness: 0.22, metalness: 0.05 })); return balloonMats.get(col); };
const M = {
  steel: lam('#4b4f60'), steel2: lam('#2d3040'), yellow: new THREE.MeshStandardMaterial({ color: '#ffc21a', roughness: 0.45, metalness: 0.2 }), dark: lam('#1c1e28'),
  red: new THREE.MeshBasicMaterial({ color: '#ff2a3a' }), lamp: new THREE.MeshBasicMaterial({ color: '#fff4c8' }), railRed: lam('#d8344a'),
  dot: new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75 }), band: new THREE.MeshStandardMaterial({ color: '#d99a3a', roughness: 0.35, side: THREE.DoubleSide }), pouch: new THREE.MeshStandardMaterial({ color: '#6b3f22', roughness: 0.8, side: THREE.DoubleSide }),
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
  p.spin.rotation.set(P.tumble[0] - P.tilt, P.tumble[1], P.tumble[2]); p.spin.position.y = TUMBLE_Y - 0.3 * Math.sin(Math.max(0, P.tilt)); // dive: tip forward onto the belly, close to the deck
  p.group.scale.setScalar(BUDDY_SCALE * P.scale);
}

// v1.55.1 lap: one world holding the bridge, the corner and Wrecking Run (pool as wide as the bridge's, so the slingshots stay on dry land)
function buildWorldFor() { S_OFF = 0; buildWorld(B.lap ? { ...B.cfg, L: LAP_OFF + 40, tubeL: LAP_OFF - 4, zigAt: LAP_OFF } : B.kind === 'climb' || B.kind === 'hill' ? { ...B.cfg, climb: true, L: B.cfg.POOL_L } : B.cfg); } // v1.71.0 climb: the pool and beach, no bridge (v1.72: a bigger pool round the lighthouse)
let lapPrev = null; // Wrecking Run as it waits for the runner (drawn from the bridge; only its gantries and balls)
function lapPreview() { if (!lapPrev || lapPrev.players.length !== players.length) lapPrev = createWrecking({ players: players.map((p) => ({ isBot: p.isBot })), seed: 1 }); return lapPrev; }
// ---------- the world ----------
let world = null;
function buildWorld(cfg) {
  if (world) { scene.remove(world.group); world.group.traverse((o) => { if (o.geometry && !Object.values(G).includes(o.geometry)) o.geometry.dispose(); }); }
  const g = new THREE.Group(), L = cfg.L, D = cfg.DECK, Wd = cfg.W, sh = !low();
  const add = (geo, mat, x, y, z, cast = false) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast && sh; m.receiveShadow = sh; g.add(m); return m; };
  const mx = (x, y, z, ry = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(1, 1, 1));
  // girder bridge: 10 m Blender segments (deck, chevrons, trusses, edge lights, a pier on a hazard-striped footing in the pool every 10 m)
  const climb = !!cfg.climb; // v1.71.0: course 3 has its own towers (client/climb-view.js): no bridge, gate or tubes here
  const segs = []; if (!climb) { const z0 = cfg.zigAt ?? (cfg.ZIG ? 0 : null); /* v1.83.0: Wrecking Run draws its own zigzag path (client/wrecking-view.js) */ for (let s0 = -10; s0 < L + 10; s0 += 10) if (z0 === null || s0 < z0 - 5 || s0 >= L) segs.push(mx(0, D, -s0)); }
  if (!climb) g.add(instanceProp('BridgeSeg', segs, low()));
  // start pad and checkpoint lines
  if (!climb) { add(new THREE.BoxGeometry(3.2, 0.5, 3.2), M.steel2, 0, D - 0.25, 2.6); add(new THREE.BoxGeometry(Wd, 0.02, 0.2), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 0, D + 0.01, 0);
  for (let s = cfg.CHECK; s < L; s += cfg.CHECK) { add(new THREE.BoxGeometry(Wd, 0.02, 0.18), new THREE.MeshBasicMaterial({ color: '#2f8cff' }), 0, D + 0.012, -s); for (const sx of [-1, 1]) { add(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 6), M.steel, sx * (Wd / 2 + 0.1), D + 0.7, -s); add(new THREE.PlaneGeometry(0.6, 0.38), new THREE.MeshBasicMaterial({ color: '#2f8cff', side: THREE.DoubleSide }), sx * (Wd / 2 + 0.4), D + 1.2, -s); } } }
  // finish gate (Blender) with the FINISH sign and a checkered line on the deck
  const fz = -L;
  if (!climb) {
  add(new THREE.PlaneGeometry(Wd, 0.6), new THREE.MeshBasicMaterial({ map: canvasTex(64, 16, (c) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { c.fillStyle = (i + j) % 2 ? '#111' : '#fff'; c.fillRect(i * 4, j * 4, 4, 4); } }) }), 0, D + 0.015, fz).rotation.x = -Math.PI / 2;
  const gate = makeProp('FinishGate', low()); gate.position.set(0, D, fz); g.add(gate);
  const fin = add(new THREE.PlaneGeometry(3.6, 0.8), new THREE.MeshBasicMaterial({ map: textTex('FINISH', '#fff'), transparent: true }), 0, D + 3.92, fz + 0.24);
  const fin2 = fin.clone(); fin2.position.z = fz - 0.24; fin2.rotation.y = Math.PI; g.add(fin2);
  }
  // the pool: water, a tiled floor you can see through it, Blender walkways all round (wall, coping, lamps, yellow railing)
  const P0 = -15, P1 = L + 15, PH = cfg.POOL_HALF, WY = cfg.WALK_Y;
  const water = new THREE.Mesh(new THREE.PlaneGeometry(2 * PH, P1 - P0).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: waterTex, color: '#ffffff', roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.86, depthWrite: false })); // v1.56.1: no depth, so the tubes under it show
  water.position.set(0, 0, -(P0 + P1) / 2); water.receiveShadow = sh; g.add(water);
  add(new THREE.PlaneGeometry(2 * PH, P1 - P0).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: floorTex }), 0, -2.4, -(P0 + P1) / 2);
  const edges = [];
  for (let s0 = P0; s0 < P1; s0 += 10) { edges.push(mx(PH, 0, -s0)); edges.push(mx(-PH, 0, -(s0 + 10), Math.PI)); }
  const span = Math.ceil((PH + 9) / 10) * 10; // pool ends: enough 10 m pieces for any pool width (same four as before for the bridge's 11 m)
  for (let x0 = -span; x0 < span; x0 += 10) edges.push(mx(x0, 0, -P0, -Math.PI / 2));
  for (let x0 = span; x0 > -span; x0 -= 10) edges.push(mx(x0, 0, -P1, Math.PI / 2));
  g.add(instanceProp('PoolEdge', edges, low()));
  // v1.55.2: a toy beach world: sand, palms, umbrellas and the sea on the left; a grassy island with plots for Hexagon courses 3-6 on the right (client/beach.js)
  const beach = buildBeach(g, { PH, L, P0, P1, WY, low: low(), sh });
  // life rings floating in the pool (they bob in draw())
  const rings = []; for (let i = 0; i < 9; i++) { const s0 = P0 + 4 + ((i * 37) % (P1 - P0 - 8)), x = (i % 2 ? 1 : -1) * (3 + ((i * 13) % 7)); rings.push([x, s0, i]); }
  const ringGroup = instanceProp('LifeRing', rings.map(([x, s0]) => mx(x, 0.05, -s0)), low()); g.add(ringGroup);
  // around the pool: scaffold banner towers, floodlights, tents, flags (pushed out when the pool is wider than the bridge's 11 m)
  const o = (x) => x + Math.sign(x) * (PH - 11);
  const towersB = [[o(-21), 4], [o(21), L * 0.35], [o(-21), L * 0.7], [o(21), L + 2]].map(([x, s0]) => ({ x, s0, ry: x < 0 ? -Math.PI / 2 : Math.PI / 2 }));
  g.add(instanceProp('BannerTower', towersB.map((t) => mx(t.x, WY, -t.s0, t.ry)), low()));
  const banMat = new THREE.MeshBasicMaterial({ map: bannerTex });
  for (const t of towersB) for (const flip of [0, Math.PI]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 4.6), banMat); b.position.set(t.x, WY + 4.4, -t.s0); b.rotation.y = -t.ry + flip; g.add(b); } // printed on both sides
  g.add(instanceProp('Tower', [[o(-17), -12], [o(17), L * 0.6], [o(-17), L + 12], [o(17), -6]].map(([x, s0]) => mx(x, WY, -s0, Math.atan2(x, -(L / 2 - s0)))), low()));
  g.add(instanceProp('Tent', [[o(-25), 12], [o(25), 30], [o(-25), L - 6], [o(25), L + 8], [o(-26), -8]].map(([x, s0], i) => mx(x, WY, -s0, i * 0.4)), low()));
  g.add(instanceProp('Flag', [...(climb ? [] : [[-2.6, L + 1], [2.6, L + 1]]), [o(-17.5), 0], [o(17.5), L * 0.5], [o(-17.5), L]].map(([x, s0]) => mx(x, Math.abs(x) < 5 ? D : WY, -s0)), low()));
  // the finish gate's big arrow screen (scrolls in draw())
  if (!climb) {
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.7), new THREE.MeshBasicMaterial({ map: arrowTex })); screen.position.set(0, D + 5.55, fz + 0.19); g.add(screen);
  const screen2 = screen.clone(); screen2.position.z = fz - 0.19; screen2.rotation.y = Math.PI; g.add(screen2);
  buildTubes(g, { ...cfg, L: cfg.tubeL ?? L });
  }
  bakeStatic(g); scene.add(g); world = { group: g, water, rings, ringGroup, mx, beach };
}
// v1.56.1 tube slides through the pool: from each slingshot's mouth over the pool edge, under the water and diagonally across to the next
// slingshot on the other side (between two bridge piers). Same points as tubeRoute() in shared/bridge.js, so a sliding shooter stays inside.
const tubeMat = new THREE.MeshLambertMaterial({ color: '#b8f6ff', emissive: '#1a6f8a', transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide });
const mouthMat = new THREE.MeshLambertMaterial({ color: '#ff4f9a' });
function buildTubes(g, S) {
  const n = platformCount(S), lo = low(), seg = lo ? 8 : 14, Rr = 0.55, V = (p) => new THREE.Vector3(p[1], p[2], -p[0]);
  const geos = [], pipe = (pts, smooth) => { const c = smooth ? new THREE.CatmullRomCurve3(pts.map(V), false, 'centripetal') : (() => { const path = new THREE.CurvePath(); for (let i = 1; i < pts.length; i++) path.add(new THREE.LineCurve3(V(pts[i - 1]), V(pts[i]))); return path; })(); geos.push(new THREE.TubeGeometry(c, pts.length * (lo ? 6 : 10), Rr, seg, false)); };
  for (let k = 0; k < n; k++) {
    const N = spotNodes(S, k);
    pipe([N.M, N.O, N.D], true); // the mouth: over the pool edge and down into the water
    const ring = new THREE.Mesh(new THREE.TorusGeometry(Rr + 0.05, 0.1, 6, lo ? 12 : 20), mouthMat); ring.position.copy(V(N.M)); ring.rotation.y = Math.PI / 2; ring.rotation.z = -Math.sign(N.M[1]) * 0.5; g.add(ring);
    if (k + 1 < n) pipe([N.D, [tubeCross(S, k), 0, S.TUBE_UNDER], spotNodes(S, k + 1).D], false); // across the pool to the next slingshot
  }
  const m = new THREE.Mesh(mergeGeometries(geos), tubeMat); m.renderOrder = 2; m.userData.live = true; g.add(m); geos.forEach((x) => x.dispose()); // one draw, after the water, so it shows through it
}
// Phones choke on hundreds of draw calls: merge every plain static mesh that shares a material into one.
function bakeStatic(g) {
  g.updateMatrixWorld(true); const groups = new Map(), drop = [];
  g.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.live || Array.isArray(o.material) || o.geometry.index === undefined) return;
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
// The slingshot: tubes tied at TipL/TipR, a leather pouch that sits just behind the fork (REST) and is drawn back DRAW metres,
// straight away from where the shot will go. On release it springs forward past the fork and wobbles (see pouchPhysics).
const REST = new THREE.Vector3(0, 1.52, 0.07), DRAW = 0.95, TUBE_R = 0.03, TUB = new THREE.Vector3(0.95, 0, 0.8); // tub to the shooter's right
function makeCannon(color, hat, name, mine) {
  const sl = makeSling(color, low()), g = new THREE.Group(), yaw = new THREE.Group(), frame = new THREE.Group(); g.add(yaw); yaw.add(frame); frame.add(sl.root);
  const bands = sl.tips.map(() => { const b = new THREE.Mesh(G.band, M.band); b.castShadow = !low(); yaw.add(b); return b; });
  const pouch = new THREE.Mesh(G.pouch, M.pouch); yaw.add(pouch);
  const loaded = new THREE.Mesh(low() ? G.balloonLow : G.balloon, balloonMat(BALLOON_PAL[0])); yaw.add(loaded);
  const who = makePerson(hat, color); who.group.position.set(0, 0, 0.75); yaw.add(who.group);
  // the inflatable tub of spare balloons beside the shooter, and the one being carried to the pouch
  const tub = makeProp('BalloonTub', low()); tub.position.copy(TUB); yaw.add(tub);
  const slots = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 5) * Math.PI * 2, at = i === 5 ? new THREE.Vector3(0, 0.36, 0) : new THREE.Vector3(Math.cos(a) * 0.3, 0.28, Math.sin(a) * 0.3);
    const m = new THREE.Mesh(low() ? G.balloonLow : G.balloon, balloonMat(BALLOON_PAL[(i * 7 + hat) % 6])); m.position.copy(at); m.rotation.set(Math.random() - 0.5, Math.random() * 6, Math.random() - 0.5); tub.add(m);
    return { m, at, back: 0 };
  });
  const held = new THREE.Mesh(low() ? G.balloonLow : G.balloon, balloonMat(BALLOON_PAL[0])); held.visible = false; yaw.add(held);
  const tag = nameTag(name, color); tag.position.set(0, 2.6, 0.7); tag.visible = !mine; g.add(tag);
  const mark = new THREE.Group(), mm = new THREE.MeshBasicMaterial({ color }); // v1.56 range marker: a stripe across the deck in the shooter's colour, and a little flag
  mark.add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.03, 0.26), mm)); const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.32), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })); flag.position.set(0.95, 1.1, 0); mark.add(flag);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.3, 5), M.steel); pole.position.set(0.72, 0.65, 0); mark.add(pole); scene.add(mark);
  scene.add(g); return { mark, group: g, yaw, frame, tips: sl.tips.map((t) => t.position.clone()), bands, pouch, loaded, who, color, tub, slots, held, pick: null, d: 0, dv: 0, w: 0, wv: 0, shud: 0, shudv: 0, releasing: false };
}
// stretch a band mesh (unit cylinder along +y) from a to b, in the slingshot's own space
const up = new THREE.Vector3(0, 1, 0), tmpA = new THREE.Vector3();
// a rubber tube from a to b: it gets thinner as it stretches (same rubber, longer tube)
function stretchBand(m, a, b, rest = 0.22) { tmpA.subVectors(b, a); const l = Math.max(0.01, tmpA.length()), r = Math.max(0.011, TUBE_R * Math.sqrt(rest / Math.max(rest, l))); m.position.copy(a); m.scale.set(r, l, r); m.quaternion.setFromUnitVectors(up, tmpA.normalize()); }
// pouch spring: while drawing, the hands set the pull; after release, a stiff lightly damped spring snaps it forward past the fork and lets it wobble out
function pouchPhysics(v, c, dt) {
  if (c.pulling) { v.releasing = false; v.d += (c.pull * DRAW - v.d) * Math.min(1, dt * 14); v.dv = 0; v.w *= 0.9; v.wv = 0; }
  else if (v.releasing) {
    for (let t = dt; t > 0; t -= 1 / 240) { const h = Math.min(t, 1 / 240); v.dv += (-900 * v.d - 9 * v.dv) * h; v.d += v.dv * h; v.wv += (-500 * v.w - 6 * v.wv) * h; v.w += v.wv * h; v.shudv += (-600 * v.shud - 10 * v.shudv) * h; v.shud += v.shudv * h; }
    if (Math.abs(v.d) + Math.abs(v.dv) * 0.02 + Math.abs(v.w) < 0.002) { v.releasing = false; v.d = v.dv = v.w = v.wv = 0; }
  } else { v.d *= Math.max(0, 1 - dt * 12); v.w = 0; } // let go early: the hands ease the band back
  if (!v.releasing) { v.shud *= Math.max(0, 1 - dt * 8); }
}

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
let online = null, B = null, me = 0, view = null, players = [], acc = 0, last = 0, state = 'menu', msgT = 0, lastHud = 0;
const ballMeshes = new Map();
let dots = [], pullHeld = false, camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), camInit = false, shake = 0;
const keys = new Set(), touch = { j: false, t: false }, stick = { on: false, id: null, x: 0, y: 0, cx: 0, cy: 0 };
let myAim = { yaw: 0, pitch: 1, set: false }, aimTouchId = null, aimLast = null;
const isWreck = () => B?.kind === 'wreck';
const isClimb = () => B?.kind === 'climb'; // v1.71.0 course 3
const isHill = () => B?.kind === 'hill'; // v1.73.0 climb gym: a free runner on a rocky hill (shared/hill.js), alone
const myThrower = () => (isClimb() ? B.throwers.find((c) => c.id === me) : null);
let aimS = 0, orbitWas = false; const camOff = new THREE.Vector3(), lookOff = new THREE.Vector3(); // v1.84.0: the smoothed aim, and what is left of a camera move
const wcam = { yaw: 0, pitch: 0.35 }; // Wrecking Run attacker: the follow camera, turned with the mouse (sim heading; 0 = toward the finish)
const rcam = { yaw: 0, pitch: 0, quiet: 9 }; // v1.55.1 Wrecking Run runner: look around with the mouse (running stays along the path)
const myHold = () => isWreck() && B.attackers.some((a) => a.id === me && (a.state === 'hold' || a.state === 'grab'));
// Wrecking Run (course 2): its gantries, balls and attackers are drawn by client/wrecking-view.js; the runner, HUD and loop stay here
const wv = createWreckView({ camPos: () => camera.position, scene, makePerson, animPerson, nameTag, kick, low, players: () => players, me: () => me });
const cv = createClimbView({ scene, makePerson, animPerson, nameTag, kick, low, players: () => players, me: () => me }); // v1.71.0 course 3
const hv = createHillView({ scene, makePerson, animPerson, kick, low }); // v1.73.0 climb gym

function setupPlayers() {
  const nb = Math.max(1, Math.min(5, +S.wbBots || 4)), mine = cleanChar(+S.wbHat || 0); // char = which hat or character (v1.68.0)
  const bots = ROSTER.slice(0, nb).map((r, i) => ({ name: r.name, char: r.char === mine ? (r.char + 3) % 8 : r.char, color: COLORS[r.color], isBot: true }));
  const used = new Set(bots.map((b) => b.color)); const myCol = COLORS.find((c) => !used.has(c)) || COLORS[7];
  players = [{ name: myName(), char: mine, color: myCol, isBot: false }, ...bots];
}

function startMatch() {
  S = readS(); setupPlayers(); me = 0; online = null;
  const seed = (Math.random() * 1e9) | 0;
  if (S.wbCourse === 'gym') { players = [players[0]]; B = createHill({ players }); return enterPlay(); } // v1.73.0: always the same hill, so times compare
  if (S.wbCourse === 'climb') { B = createMount({ players, seed, options: { difficulty: S.wbDiff } }); return enterPlay(); } // v1.74.0: the Short climb (the Lighthouse, createClimb, is no longer in the menu)
  B = S.wbCourse === 'lap' ? createLap({ players, seed, options: { difficulty: S.wbDiff } }) // v1.55: Bridge then Wrecking Run as one timed run
    : S.wbCourse === 'wreck' ? createWrecking({ players, seed, options: { difficulty: S.wbDiff } }) : createBridge({ players, seed, options: { length: S.wbLen, difficulty: S.wbDiff } });
  enterPlay();
}
// an online match: the server runs it, B is the mirror of its state (client/bridge-net.js)
function startOnline(o) {
  S = readS(); online = o; me = o.seat;
  players = o.roster.map((r) => ({ name: r.name, char: r.char, color: COLORS[r.color] || COLORS[0], isBot: r.bot }));
  B = o.B; enterPlay();
}
function enterPlay() {
  buildWorldFor(); applyQuality(); buildRound();
  state = 'play'; acc = 0; last = performance.now(); camInit = false;
  $('menu').style.display = 'none'; if (camera.view?.enabled) camera.clearViewOffset(); $('res').style.display = 'none'; $('hHint').style.display = ''; $('hud').style.display = 'block'; $('quit').style.display = 'block';
  if (menuBuddy) { scene.remove(menuBuddy.group); menuBuddy = null; }
  audio.music(false); buildStrip(); hud(true); roundIntro();
  grabMouse(); // v1.67.8: no cursor in the match (works when a click started it; otherwise the first click on the game captures the mouse)
}
// runner figure and cannons for the current round
function buildRound() {
  if (view) { scene.remove(view.runner.group); view.cannons.forEach((c) => { scene.remove(c.group); scene.remove(c.mark); }); }
  const r = B.runner, rp = players[r.id], runner = makePerson(rp.char, rp.color), tag = nameTag(rp.name, rp.color);
  tag.position.set(0, 2.25, 0); tag.visible = r.id !== me; runner.group.add(tag); scene.add(runner.group);
  const cannons = new Map(); for (const c of B.cannons) cannons.set(c.id, makeCannon(players[c.id].color, players[c.id].char, players[c.id].name, c.id === me));
  view = { runner, cannons, tag };
  for (const m of ballMeshes.values()) scene.remove(m); ballMeshes.clear(); pullHeld = false; audio.stretch(false);
  if (!dots.length) dots = Array.from({ length: 9 }, () => { const d = new THREE.Mesh(G.dot, M.dot); scene.add(d); return d; });
  const myC = B.cannons.find((c) => c.id === me) || myThrower(); myAim = { yaw: myC ? myC.yaw : 0, pitch: myC ? myC.pitch : 1, set: !!myC }; if (!myC && !isWreck() && !iRun() && document.pointerLockElement) document.exitPointerLock(); // v1.67.8: Wrecking Run and runners keep the mouse (it released it every round)
  S_OFF = B.lap && B.stage > 0 ? LAP_OFF : 0; rcam.yaw = rcam.pitch = 0;
  if (isWreck()) { wv.build(B, S_OFF); myAim = { yaw: 0, pitch: 1, set: r.id !== me }; wcam.yaw = 0; wcam.pitch = 0.35; }
  else if (B.lap) { wv.build(lapPreview(), LAP_OFF, false); wv.draw(lapPreview(), 0, 0); } // the next course, seen ahead from the bridge
  else wv.clear();
  if (isClimb()) cv.build(B); else cv.clear();
  if (isHill()) hv.build(B); else hv.clear();
  camInit = false; $('touch').style.display = isTouch ? 'block' : 'none'; $('touch').classList.toggle('shoot', r.id !== me && !isWreck()); $('touch').classList.toggle('climbT', r.id !== me && isClimb()); $('tT').style.display = isWreck() || isHill() ? 'block' : 'none'; $('tT').textContent = isHill() ? '↺' : '😜';
}
const iRun = () => B && B.runner.id === me;

function message(html, secs = 1.6) { const m = $('hMsg'); m.innerHTML = html; m.style.opacity = 1; msgT = secs; }
function roundIntro() {
  $('hProg').style.display = $('hStrip').style.display = '';
  if (isHill()) { // v1.73.0
    $('hStrip').style.display = 'none'; message(B.mount ? 'SHORT CLIMB<small>round the pool and up · reach the flag!</small>' : 'CLIMB GYM<small>get to the flag, any way you like</small>', 2.4); $('hHint').classList.remove('fade'); void $('hHint').offsetWidth; $('hHint').classList.add('fade');
    $('hHint').textContent = isTouch ? 'Stick runs · drag turns the camera · JUMP · hold JUMP against rock to climb, let go to slide' : 'WASD run · mouse turns the camera · Shift sprint · Space jump · hold Space against rock to climb, let go to slide · R restart';
    if (B.mount) $('hHint').textContent = isTouch ? 'Stick runs · JUMP, double tap dives · hide behind the purple walls · hold JUMP to climb' : 'Shift runs · Space jumps, double Space dives · hide behind the purple walls · hold Space to climb · R restart'; return;
  }
  const r = B.runner, name = iRun() ? 'YOU' : esc(players[r.id].name);
  message(`ROUND ${B.round} / ${B.rounds}<small>${name} ${iRun() ? 'RUN' : 'RUNS'}!</small>`, B.cfg.INTRO);
  $('hHint').classList.remove('fade'); void $('hHint').offsetWidth; $('hHint').classList.add('fade'); // shown again for each new role, then fades (phones)
  $('hHint').textContent = isClimb() ? (iRun() ? (isTouch ? 'Stick walks (push far to sprint) · hold JUMP to grab edges and the rope · stick up pulls you up' : 'W walk · Shift sprint · hold Space to grab an edge · W pull up · A/D along the edge · let go of Space to drop · on the rope: W/S swing, let go to fly')
    : (isTouch ? 'Stick up/down: the lighthouse stairs · stop at a door to step out · drag to aim · hold PULL, let go to throw' : 'W/S: up and down the lighthouse stairs · stop at a door to step out · mouse aims · hold left click, let go to throw · one stone at a time')) : isWreck() ? (iRun() ? (isTouch ? 'Stick runs any way · drag turns the camera · fake them out · 😜 taunt · any ball hit = splash' : 'WASD run · mouse or A/D turns you · Shift sprint · T taunt · fake them into letting go early!') : (isTouch ? 'Stick runs · drag turns the camera · GRAB / LET GO (drag curves) · 😜 teases' : 'WASD run · mouse turns · Space/click: grab, let go or jump · holding: mouse or A/D curves · 1 to 6 tease')) :
  iRun() ? (isTouch ? 'Stick to walk or run · JUMP · dodge the water balloons' : 'W walk · hold Shift to sprint · S back · A/D dodge · Space jump · dodge the water balloons') : (isTouch ? 'Drag to aim up/down/left/right · hold PULL to draw · lift to fire' : 'Mouse or WASD to aim · hold left click to draw the band · let go to fire');
}
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ---------- input ----------
// v1.67.8 cursor: in a match the mouse is captured (no arrow on screen: it turns the camera and aims). Ctrl frees it to click the
// on-screen buttons (the Chaos Club arrow shows); Ctrl again, or a click on the game, captures it again. Esc also frees it (the browser
// always does). Menus and results use the Chaos Club arrow (CSS), never the system one. Mouse only: phones are unaffected.
const finePointer = matchMedia('(pointer: fine)').matches;
function grabMouse() { if (finePointer && state === 'play' && !document.pointerLockElement) { try { const p = canvas.requestPointerLock?.(); p?.catch?.(() => {}); } catch { /* not allowed now: the next click captures */ } } }
let cursorTipShown = false;
document.addEventListener('pointerlockchange', () => {
  if (state === 'play' && finePointer && !document.pointerLockElement && !cursorTipShown) { cursorTipShown = true; message('<b>Ctrl</b> or click the game to hide the cursor', 2.6); }
});
addEventListener('keydown', (e) => { if (state !== 'play') return;
  if ((e.code === 'ControlLeft' || e.code === 'ControlRight') && !e.repeat) { if (document.pointerLockElement) document.exitPointerLock(); else grabMouse(); return; }
  keys.add(e.code); if (e.code === 'Space') e.preventDefault(); if (e.code === 'Escape' && !online) toMenu(); }); // online: only the ✕ button leaves, so a stray Escape cannot drop you from a match
addEventListener('keyup', (e) => keys.delete(e.code));
// shooter aim: mouse movement (the pointer is captured on the first click), WASD / arrows, or a finger dragging on the screen
const AIM_X = 0.0022, AIM_Y = 0.0018;
function nudgeAim(dyaw, dpitch) {
  if (isHill()) { hv.look(dyaw, dpitch); return; }
  if (B && iRun() && (isWreck() || isClimb())) { rcam.yaw = isWreck() ? rcam.yaw - dyaw * 1.6 : Math.max(-2.6, Math.min(2.6, rcam.yaw - dyaw * 1.6)); rcam.quiet = 0; /* v1.59: mouse right looks right (it was reversed) */ rcam.pitch = Math.max(-0.3, Math.min(0.8, rcam.pitch - dpitch * 1.6)); return; } // runner: look around
  if (!B || iRun() || !myAim.set) return; const S = B.cfg;
  if (isWreck()) { wcam.yaw += dyaw * 1.6; wcam.pitch = Math.max(0.05, Math.min(1.1, wcam.pitch - dpitch * 1.6)); return; } // the mouse turns the camera (A/D curve a held ball)
  myAim.yaw += dyaw; if (isWreck()) myAim.yaw = Math.max(-1, Math.min(1, myAim.yaw)); myAim.pitch = Math.max(S.PITCH_MIN, Math.min(S.PITCH_MAX, myAim.pitch + dpitch)); }
canvas.addEventListener('pointermove', (e) => {
  if (state !== 'play') return;
  if (e.pointerType === 'mouse') { const d = mouseDelta(e, S, AIM_X); nudgeAim(d.yaw, d.pitch); } // v1.59: GTA style, with the shared Mouse look / Mouse speed settings
  else if (e.pointerId === aimTouchId && aimLast) { nudgeAim((e.clientX - aimLast[0]) * 0.006, -(e.clientY - aimLast[1]) * 0.005); aimLast = [e.clientX, e.clientY]; }
});
canvas.addEventListener('pointerdown', (e) => { // mouse: hold to draw the band; touch: drag to aim
  audio.unlock(); if (state !== 'play') return;
  if (e.pointerType === 'mouse' && e.button === 0 && !document.pointerLockElement) { grabMouse(); return; } // v1.67.8: a click on the game hides the cursor again; that click does nothing else
  if (iRun() && !isWreck() && !isClimb() && !isHill()) return;
  if (e.pointerType === 'mouse') { if (e.button !== 0) return; if (!iRun()) pullHeld = true; }
  else { aimTouchId = e.pointerId; aimLast = [e.clientX, e.clientY]; }
});
const letGo = (e) => { if (e.pointerType === 'mouse') { if (e.button === 0) pullHeld = false; } else if (e.pointerId === aimTouchId) { aimTouchId = null; aimLast = null; } };
canvas.addEventListener('pointerup', letGo); canvas.addEventListener('pointercancel', letGo); addEventListener('blur', () => { pullHeld = false; keys.clear(); });
{ // PULL button (phones): hold to draw, lift to fire
  const el = $('tPull'); el.addEventListener('pointerdown', (e) => { e.preventDefault(); audio.unlock(); pullHeld = true; el.setPointerCapture(e.pointerId); });
  for (const ev of ['pointerup', 'pointercancel']) el.addEventListener(ev, () => { pullHeld = false; });
}
let teaseN = 0, teaseUntil = 0, barOpen = false;
function teaseIn() { for (let n = 1; n <= 6; n++) if (keys.has('Digit' + n) || keys.has('Numpad' + n)) return n; return performance.now() < teaseUntil ? teaseN : 0; } // v1.85.0: 6 teases; phones pick one from the bar
const bar = $('hTease'); bar.replaceChildren(...TEASES.map((name, i) => { const b = document.createElement('button'), im = document.createElement('img'), k = document.createElement('i'); b.type = 'button'; b.setAttribute('aria-label', `Tease: ${name}`); im.alt = ''; im.dataset.src = teaseUrl(i + 1); k.textContent = i + 1; b.append(im, k); b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); audio.unlock(); teaseN = i + 1; teaseUntil = performance.now() + 220; barOpen = false; }); return b; }));
function teaseBar() { // phones: opened with the 😜 button; PC: shown with its number keys while you stand on the bridge
  const a = isWreck() && B.phase === 'play' ? B.attackers.find((q) => q.id === me) : null, on = !!a && a.state === 'walk' && (isTouch ? barOpen : !a.air && a.y < B.cfg.PLAT_Y - 1); if (!a || a.state !== 'walk') barOpen = false;
  if (on && !bar.dataset.on) for (const im of bar.querySelectorAll('img')) im.src ||= im.dataset.src; bar.dataset.on = on ? '1' : ''; bar.style.display = on ? 'flex' : 'none'; bar.classList.toggle('pc', !isTouch);
}
{ // taunt button (Wrecking Run: the runner's taunt, the attackers' teases)
  const el = $('tT'); el.addEventListener('pointerdown', (e) => { e.preventDefault(); touch.t = true; if (isWreck() && !iRun()) barOpen = !barOpen; /* attackers: open the six teases */ el.setPointerCapture(e.pointerId); });
  for (const ev of ['pointerup', 'pointercancel']) el.addEventListener(ev, () => { touch.t = false; });
}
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
  if (isHill()) { // v1.73.0: run where you push, seen from the camera; one button jumps and holds on
    const k = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0); let mx = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), my = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), run = keys.has('ShiftLeft') || keys.has('ShiftRight');
    if (stick.on) { const l = Math.hypot(stick.x, stick.y); mx = l > 0.2 ? stick.x : 0; my = l > 0.2 ? stick.y : 0; run = l > 0.7; }
    return { mx, my, run, yaw: hv.cam.yaw, hold: keys.has('Space') || touch.j, reset: keys.has('KeyR') || touch.t };
  }
  if (iRun()) {
    const L = keys.has('KeyA') || keys.has('ArrowLeft'), R = keys.has('KeyD') || keys.has('ArrowRight');
    const F = keys.has('KeyW') || keys.has('ArrowUp'), Bk = keys.has('KeyS') || keys.has('ArrowDown'), sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
    let steer = (R ? 1 : 0) - (L ? 1 : 0), fwd = (F ? 1 : 0) - (Bk ? 1 : 0), run = sprint; // v1.71.0 (Yash): walk by default, hold Shift to sprint
    if (stick.on) { steer = Math.abs(stick.x) > 0.25 ? Math.sign(stick.x) * Math.min(1, (Math.abs(stick.x) - 0.25) / 0.5) : 0; fwd = stick.y > 0.2 ? 1 : stick.y < -0.35 ? -1 : 0; run = stick.y > 0.7; } // small push walks, full push runs
    if (isWreck()) { // v1.84.0 (Yash): run where you push, seen from the camera, like the Short climb; the mouse turns the camera
      let mx = steer, my = fwd; if (stick.on) { const l = Math.hypot(stick.x, stick.y); mx = l > 0.2 ? stick.x : 0; my = l > 0.2 ? stick.y : 0; run = l > 0.7; const n = Math.max(l, 1e-3); mx /= n; my /= n; }
      const c = Math.cos(rcam.yaw), s = Math.sin(rcam.yaw); return { free: true, ms: my * c + mx * s, mx: -my * s + mx * c, run, fwd, steer, jump: keys.has('Space') || touch.j, taunt: keys.has('KeyT') || touch.t };
    }
    return { steer, fwd, run, jump: keys.has('Space') || touch.j, taunt: keys.has('KeyT') || touch.t };
  }
  if (isWreck()) { // attacker: run where you push (relative to the camera), grab / let go / jump with one button; A/D or the mouse curve a held ball
    if (!B.attackers.some((a) => a.id === me)) return null;
    let f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0), rt = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    if (stick.on) { f = Math.abs(stick.y) > 0.2 ? stick.y : 0; rt = Math.abs(stick.x) > 0.2 ? stick.x : 0; }
    if (myHold()) f = rt = 0; // A/D curve the ball while you hold it
    const cy = Math.cos(wcam.yaw), sy = Math.sin(wcam.yaw); // forward = (cos, sin) in (s, x); right = (-sin, cos)
    return { ms: f * cy - rt * sy, mx: f * sy + rt * cy, act: pullHeld || keys.has('Space') || touch.j, aim: myAim.yaw, tease: teaseIn() };
  }
  if (isClimb()) { // v1.72 course 3 thrower: W/S (phone: the stick) up and down the lighthouse stairs, the mouse aims, hold to wind up, let go to throw
    if (!myThrower()) return null;
    let move = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0); if (stick.on && Math.abs(stick.y) > 0.3) move = Math.sign(stick.y);
    return { move, yaw: myAim.yaw, pitch: myAim.pitch, pull: pullHeld || keys.has('Space') };
  }
  const c = B.cannons.find((q) => q.id === me) || myThrower(); if (!c) return null; // a slingshot or (course 3) a stone thrower: same controls
  return { yaw: myAim.yaw, pitch: myAim.pitch, pull: pullHeld || keys.has('Space'), jump: keys.has('KeyE') || touch.j };
}

// ---------- sound for sim events ----------
function nearW(e) { const d = camera.position.distanceTo(WV(e.X, e.Y, e.Z)); return Math.max(0, Math.min(1, 1.3 - d / 30)); } // course 3 stones (world points)
function nearness(s, x) { const d = camera.position.distanceTo(W(s, x, B.cfg.DECK)); return Math.max(0, Math.min(1, 1.3 - d / 30)); }
// v1.71.1 course 3: warn the runner about a stone that will pass close in the next second: a whistle once, and a "!" ring on the
// stone (at the screen edge, pointing to it, when it is off screen). It pulses slowly (under 3 flashes a second).
const warned = new Set(); let warnEl = null;
function stoneWarning() {
  if (!warnEl) { warnEl = document.createElement('div'); warnEl.id = 'stoneWarn'; warnEl.textContent = '!'; Object.assign(warnEl.style, { position: 'fixed', zIndex: 6, pointerEvents: 'none', width: '46px', height: '46px', margin: '-23px 0 0 -23px', borderRadius: '50%', border: '4px solid #ffe14a', color: '#ffe14a', font: '900 28px/38px Bungee, Impact, sans-serif', textAlign: 'center', textShadow: '0 2px 0 #000a', boxShadow: '0 0 0 3px #000a', display: 'none' }); document.body.appendChild(warnEl); }
  if (!B || !isClimb() || !iRun() || B.phase !== 'play' || B.runner.fall > 0 || B.runner.done) { warnEl.style.display = 'none'; return; }
  const r = B.runner, S = B.cfg, w = wrap(S, r.s, r.x, r.y + 0.8); let best = null;
  for (const st of B.stones) { // (v1.72: stones fly in world coordinates)
    let dmin = 1e9, tmin = 0;
    for (let t = 0; t <= 1; t += 0.04) { const d = Math.hypot(st.p[0] + st.v[0] * t - w[0], st.p[1] + st.v[1] * t - 0.5 * S.STONE_GRAV * t * t - w[1], st.p[2] + st.v[2] * t - w[2]); if (d < dmin) { dmin = d; tmin = t; } }
    if (dmin < 1.4 && tmin > 0 && (!best || tmin < best.t)) best = { st, t: tmin };
  }
  if (!best) { warnEl.style.display = 'none'; return; }
  if (!warned.has(best.st.n)) { warned.add(best.st.n); if (warned.size > 200) warned.clear(); audio.sfx('whistle', 0.45); }
  const p = WV(best.st.p[0], best.st.p[1], best.st.p[2]).project(camera); let x = p.x, y = p.y;
  if (p.z > 1) { x = -x; y = -y; } // behind the camera: point the other way
  const m = Math.max(Math.abs(x), Math.abs(y)), edge = p.z > 1 || m > 0.88;
  if (edge) { const k = 0.88 / Math.max(m, 1e-3); x *= k; y *= k; }
  warnEl.style.display = 'block'; warnEl.style.left = `${((x + 1) / 2) * innerWidth}px`; warnEl.style.top = `${((1 - y) / 2) * innerHeight}px`;
  warnEl.style.transform = `scale(${1 + 0.15 * Math.sin(performance.now() / 1000 * Math.PI * 2 * 2.5)})`; // 2.5 pulses a second
}
function climbEvent(e) { // v1.71.0 course 3: the runner's climbing and the stones. true = handled here
  const r = B.runner;
  switch (e.type) {
    case 'grab': audio.sfx('hop', iRun() ? 1 : 0.5); kick(view.runner.rig, 'land'); return true;
    case 'pullup': audio.sfx('jump', iRun() ? 0.6 : 0.3); return true;
    case 'up': kick(view.runner.rig, 'land'); return true;
    case 'drop': if (iRun()) audio.sfx('whoosh', 0.6); return true;
    case 'rope': audio.sfx('hop', 1); if (iRun()) message('<small>W / S to swing · let go of Space to fly</small>', 1.6); return true;
    case 'unrope': audio.sfx('whoosh', 1); return true;
    case 'thud': audio.sfx('bounce', 1); shake = iRun() ? 0.35 : 0.1; kick(view.runner.rig, 'land'); return true;
    case 'land': kick(view.runner.rig, 'land'); return true;
    case 'knock': audio.sfx('boing'); return true;
    case 'wind': return true;
    case 'unwind': return true;
    case 'throw': { const c = B.throwers.find((q) => q.id === e.id); audio.sfx('whoosh', c && e.id !== me ? 0.5 : 1); cv.kickThrower(e.id, 'fire'); return true; }
    case 'thunk': splash(WV(e.X, e.Y + 0.1, e.Z), '#c9c3b8', 6, 2.5); audio.sfx('pop', nearW(e) * 0.5); return true;
    case 'plop': splash(WV(e.X, 0.1, e.Z), '#ffffff', 8, 2.5, 1); audio.sfx('plop', nearW(e)); return true;
    case 'hit': {
      splash(WV(e.X, e.Y, e.Z), '#c9c3b8', 14, 3.5); audio.sfx('hit'); if (e.head) audio.sfx('boing', 0.8); kick(view.runner.rig, 'hit', Math.sign(r.kx) || 1); cv.kickThrower(e.by, 'cheer');
      shake = iRun() ? (e.head ? 0.6 : 0.4) : 0.12;
      if (e.by === me) message(e.knock ? 'KNOCKED OFF! +1' : e.head ? 'HEADSHOT! +1<small>dizzy!</small>' : 'HIT! +1', 0.8);
      else if (iRun()) message(e.knock ? 'OUCH!<small>second head hit: off you go</small>' : e.head ? 'DIZZY!<small>one more head hit knocks you off</small>' : `<small>${esc(players[e.by].name)} got you!</small>`, 0.9);
      return true;
    }
    case 'pick': if (e.id === me) audio.sfx('click', 0.8); return true; // v1.72: picked a stone off the shared pile
    case 'pileEmpty': if (e.id === me) message('PILE EMPTY!<small>WHO WASTED THE STONES?! Find another balcony (W / S)</small>', 1.6); return true;
    case 'balcony': if (e.id === me) { audio.sfx('pop', 0.7); const b = B.balc[e.k], h = handAt(B.cfg, b), w = wrap(B.cfg, B.runner.s, B.runner.x, B.runner.y + 0.9); if (clearView(B.cfg, h, w)) { myAim.yaw = Math.atan2(w[0] - h[0], -(w[2] - h[2])); myAim.pitch = pitchTo(B.cfg, Math.hypot(w[0] - h[0], w[2] - h[2]), w[1] - h[1]) ?? 0.3; } else { myAim.yaw = Math.PI - b.phi; myAim.pitch = 0.3; } /* face the runner if I can see them */ message(`<small>${b.top ? 'top gallery' : `balcony ${e.k + 1}`} · ${b.pile} stones here</small>`, 1); } return true;
    case 'inside': return true;
    case 'checkpoint': if (iRun()) message('<small>✔ rest ledge (checkpoint)</small>', 0.9); return true;
    case 'fall': audio.sfx('ooh'); if (e.by === me) message('SPLASH! +3', 1.1); else if (iRun()) message('SPLASH!<small>back to the last rest ledge</small>', 1.3); else if (e.by >= 0) message(`<small>${esc(players[e.by].name)} knocked them into the pool!</small>`, 1.1); return true;
  }
  return false;
}
function hillEvent(e) { // v1.73.0 climb gym
  const rig = view.runner.rig;
  switch (e.type) {
    case 'jump': audio.sfx('jump'); break;
    case 'pop': { const at = hv.at(e.x, e.y + 0.1, e.z), near = Math.max(0, Math.min(1, 1.2 - camera.position.distanceTo(at) / 26)), w = e.on === 'water'; splash(at, BALLOON_PAL[e.col], w ? 10 : 18, w ? 3 : 4.5, w ? 1.6 : 0); audio.sfx(w ? 'plop' : 'pop', near); break; }
    case 'fire': { const q = view.cannons.get(e.id); audio.sfx('twang', 0.35); if (q) { q.releasing = true; q.dv = 0; q.wv = (Math.random() - 0.5) * 3; q.shudv = 2.5; kick(q.who.rig, 'fire'); const slot = q.slots[5]; slot.m.material = balloonMat(BALLOON_PAL[e.next]); q.pick = { slot, col: e.next }; q.held.material = slot.m.material; } break; }
    case 'hit': splash(hv.at(e.x, e.y, e.z), BALLOON_PAL[e.col], 30, 5); audio.sfx('pop', 1); audio.sfx('hit'); shake = 0.45; kick(rig, 'hit', e.side); if (view.cannons.get(e.by)) kick(view.cannons.get(e.by).who.rig, 'cheer'); message(e.rope ? `SPLAT!<small>hold on, swing again</small>` : e.climbing ? `SPLAT!<small>${isTouch ? 'tap JUMP again and hold' : 'press Space again'} to catch the wall</small>` : `SPLAT!<small>${esc(players[e.by].name)} got you</small>`, 0.9); break;
    case 'bounce': audio.sfx('jump', 1); audio.sfx('bounce', 0.8); hv.bounce(e.k); kick(rig, 'land'); break; // v1.75.0
    case 'block': audio.sfx('bounce', 0.4); hv.block(e.k); break; // v1.83.0: the walls are fixed: they shield you
    case 'bar': audio.sfx('hit', 0.8); audio.sfx('boing', 0.6); shake = 0.35; kick(rig, 'hit', 1); message('TRIPPED!<small>jump over the bars</small>', 0.9); break;
    case 'checkpoint': audio.sfx('horn', 0.5); message('CHECKPOINT<small>the attackers\' lift goes up</small>', 1.1); break;
    case 'dive': case 'letgo': audio.sfx('whoosh', 0.7); break;
    case 'grab': audio.sfx(e.slip > 2 ? 'slide' : 'hop', 0.8); kick(rig, 'land'); break;
    case 'up': audio.sfx('jump', 0.5); kick(rig, 'land'); break;
    case 'slide': case 'belly': audio.sfx('slide', 0.7); break;
    case 'thud': audio.sfx('bounce', 1); shake = 0.35; break;
    case 'splash': { const at = hv.at(e.x, 0.1, e.z); splash(at, '#ffffff', 46, 7, 4); audio.sfx('splash'); message(B.ring ? 'DUNKED!<small>back to the start of this part</small>' : 'SPLASH!<small>back to your last flat spot</small>', 1.2); break; }
    case 'respawn': kick(rig, 'respawn'); break;
    case 'reset': hv.build(B); warned.clear(); for (const m of ballMeshes.values()) scene.remove(m); ballMeshes.clear(); kick(rig, 'respawn'); break;
    case 'top': audio.sfx('horn'); audio.sfx('cheer'); kick(rig, 'cheer'); message(`${B.mount ? 'CAMP!' : 'TOP!'} ${e.t.toFixed(1)} s${e.hits !== undefined ? ` · ${e.hits} hit${e.hits === 1 ? '' : 's'}` : ''}<small>${e.best ? 'your best so far' : `best ${B.best.toFixed(1)} s`} · ${isTouch ? '↺' : 'R'} to start again</small>`, 3.5); break;
  }
}
function onEvents(ev) {
  for (const e of ev) {
    if (isHill()) { hillEvent(e); continue; }
    if (isClimb() && climbEvent(e)) continue;
    switch (e.type) {
      case 'count': audio.sfx('beep'); setTimeout(() => state === 'play' && B.phase === 'count' && audio.sfx('beep'), 1000); setTimeout(() => state === 'play' && B.phase === 'count' && audio.sfx('beep'), 2000); message('3', 1); setTimeout(() => B?.phase === 'count' && message('2', 1), 1000); setTimeout(() => B?.phase === 'count' && message('1', 1), 2000); break;
      case 'go': audio.sfx('whistle'); message('GO!', 0.8); break;
      case 'pull': if (e.id === me) audio.stretch(true); break;
      case 'unpull': if (e.id === me) audio.stretch(false); break;
      case 'fire': { const c = B.cannons.find((q) => q.id === e.id); if (e.id === me) audio.stretch(false); audio.sfx('twang', c ? nearness(c.s, c.x) : 0.5); const v = view.cannons.get(e.id); if (v) { v.releasing = true; v.dv = 0; v.wv = (Math.random() - 0.5) * 3; v.shudv = 2.5; kick(v.who.rig, 'fire'); const slot = v.slots[Math.max(0, (e.ammo ?? 1) - 1)]; slot.m.material = balloonMat(BALLOON_PAL[e.next]); if (e.ammo > 0) { v.pick = { slot, col: e.next }; v.held.material = slot.m.material; } } break; }
      case 'pop': { const at = W(e.s, e.x, e.y + 0.1); splash(at, BALLOON_PAL[e.col ?? 0], e.on === 'water' ? 10 : 18, e.on === 'water' ? 3 : 4.5, e.on === 'water' ? 1.6 : 0); audio.sfx(e.on === 'water' ? 'plop' : 'pop', nearness(e.s, e.x)); break; }
      case 'splash': { splash(W(e.s, e.x, 0.1), '#ffffff', 46, 7, 4); audio.sfx('splash'); break; }
      case 'hit': splash(W(e.s, e.x, e.y), BALLOON_PAL[e.col ?? 0], 24, 4.5); audio.sfx('pop', 1); kick(view.runner.rig, 'hit', Math.sign(B.runner.kx) || 1); if (view.cannons.get(e.by)) kick(view.cannons.get(e.by).who.rig, 'cheer'); audio.sfx('hit'); shake = iRun() ? 0.5 : 0.15; if (e.by === me) message('HIT! +1', 0.7); else if (iRun()) message(`<small>${esc(players[e.by].name)} got you!</small>`, 0.8); break;
      case 'whack': { splash(W(e.s, e.x, e.y), '#ffffff', 30, 5); audio.sfx('hit'); audio.sfx('boing'); shake = iRun() ? 0.7 : 0.2; wv.kickAttacker(e.by, 'cheer'); kick(view.runner.rig, 'hit', Math.sign(B.runner.kx) || 1); break; }
      case 'grab': audio.sfx('hop', e.id === me ? 1 : 0.5); if (e.id === me) { const a = B.attackers.find((q) => q.id === me); wcam.yaw = a.side > 0 ? -Math.PI / 2 : Math.PI / 2; wcam.pitch = 0.45; } break; // face the path
      case 'afall': audio.sfx('ooh', 0.6); if (e.id === me) message('SPLASH!<small>back to your last platform</small>', 1.4); else message(`<small>${esc(players[e.id].name)} fell in the pool!</small>`, 1); break;
      case 'asplash': splash(W(e.s, e.x, 0.1), '#ffffff', 30, 6, 3); audio.sfx('splash'); break;
      case 'aback': wv.kickAttacker(e.id, 'respawn'); break; // v1.55.1: stand up straight again after the swim
      case 'ajump': if (e.id === me) audio.sfx('jump'); break;
      case 'deck': wv.kickAttacker(e.id, 'land'); if (e.id === me) { audio.sfx('bounce', 0.6); message(`ON THE BRIDGE!<small>${isTouch ? 'tap 😜 to tease' : '1 to 6: tease'} · jump toward your side to go back up</small>`, 1.8); } break; // v1.83.0
      case 'clack': { const near = nearness(e.s, e.x) * Math.min(1, 0.35 + e.v / 8); audio.sfx('bounce', near); audio.sfx('hit', near * 0.5); wv.clack(e.k, e.k2); break; } // v1.83.0: two wrecking balls met
      case 'tease': wv.tease(e.id, e.n); audio.sfx(['boing', 'hop', 'cheer', 'horn', 'slide', 'cheer'][e.n - 1], e.id === me || iRun() ? 0.8 : 0.4); break;
      case 'release': audio.sfx('whoosh', e.id === me ? 1 : 0.7); wv.kickAttacker(e.id, 'fire'); break;
      case 'taunt': kick(view.runner.rig, 'cheer'); audio.sfx('jump', 0.7); break;
      case 'fall': audio.sfx('ooh'); if (e.by === me) message('KNOCK-OFF! +3', 1.1); else if (iRun()) message(`SPLAT!<small>back to the ${isWreck() ? 'start' : 'checkpoint'}</small>`, 1.3); else if (e.by >= 0) message(`<small>${esc(players[e.by].name)} knocked them off!</small>`, 1.1); break;
      case 'jump': if (iRun()) audio.sfx('jump'); break;
      case 'dive': audio.sfx('whoosh', iRun() ? 1 : 0.6); break;
      case 'slide': kick(view.runner.rig, 'land'); audio.sfx('slide', iRun() ? 1 : 0.6); break;
      case 'respawn': kick(view.runner.rig, 'respawn'); break;
      case 'hop': if (e.id === me) { message('WHEEE!<small>tube slide to the next slingshot</small>', 1.2); audio.stretch(false); audio.sfx('jump'); } audio.sfx('hop', 0.6); break;
      case 'arrive': if (e.id === me) { const c = B.cannons.find((q) => q.id === me), m = c && muzzle(B.cfg, { s: platform(B.cfg, e.k).s, x: platform(B.cfg, e.k).x }); if (m) { myAim.yaw = Math.atan2(-m.x, Math.max(B.runner.s + 3, m.s - 6) - m.s); if (c) c.yaw = myAim.yaw; } } if (e.id === me) message('<small>full tub: 🎈 × 6</small>', 1); audio.sfx('pop', e.id === me ? 0.8 : 0.3); break;
      case 'moveUp': if (e.id === me) { message(e.why === 'empty' ? 'TUB EMPTY!<small>jump in the tube</small>' : 'MOVE UP!<small>jump in the tube</small>', 1.4); audio.sfx('hop', 1); } break;
      case 'tubeFull': if (e.id === me) message('<small>every spot ahead is taken, keep shooting</small>', 1.2); break;
      case 'checkpoint': if (iRun()) message('<small>✔ checkpoint</small>', 0.8); break;
      case 'finish': audio.sfx('horn'); audio.sfx('cheer'); break;
      case 'roundEnd': { if (!e.finished) audio.sfx('horn'); const p = players[e.runner]; message(`${e.finished ? 'MADE IT!' : 'TIME!'}<small>${esc(e.runner === me ? 'You' : p.name)} +${e.pts} points${e.splits ? ` · lap ${e.total.toFixed(1)} s (${e.splits.map((x) => x.toFixed(1)).join(' + ')})` : ''}</small>`, B.cfg.END - 0.2); break; }
      case 'round': if (B.lap) { buildWorldFor(); applyQuality(); } buildRound(); buildStrip(); roundIntro(); break;
      case 'stage': { // v1.55 lap: the corner platform, then the next course
        buildRound(); buildStrip(); roundIntro(); // same world: Wrecking Run is already there, after the corner
        const sp = (x) => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`;
        message(`COURSE ${e.stage + 1}: ${e.name.toUpperCase()}<small>corner split ${sp(e.split)} · lap ${sp(e.total)}</small>`, 2.2); audio.sfx('whistle'); break;
      }
      case 'done': showResults(); break;
    }
  }
}

// ---------- per-frame drawing ----------
const tmpV = new THREE.Vector3();
// Reload = turn to the tub, bend down, grab a random balloon, carry it over and drop it in the pouch.
const tubWorld = new THREE.Vector3(), hp = new THREE.Vector3();
function pickAnim(v, c, cfg, dt, pouchAt) {
  const vis = Math.max(0, (c.ammo ?? 6) - (v.pick && !v.pick.taken ? 0 : 1)); // v1.56: the tub only empties; the loaded balloon has left it. A new spot = a full tub
  v.slots.forEach((sl, i) => { const on = i < vis; if (on && !sl.m.visible) { sl.m.material = balloonMat(BALLOON_PAL[Math.floor(Math.random() * 6)]); sl.m.scale.setScalar(0.2); } sl.m.visible = on; });
  for (const sl of v.slots) if (sl.m.visible && sl.m.scale.x < 1) sl.m.scale.setScalar(Math.min(1, sl.m.scale.x + dt * 4));
  const who = v.who, mm = who.m, P = v.pick;
  if (!P || c.move > 0) { v.held.visible = false; if (P && c.move > 0) v.pick = null; who.group.rotation.y *= Math.max(0, 1 - dt * 10); return; }
  const u = Math.min(1, 1 - Math.max(0, c.reload) / cfg.RELOAD); // 0 → 1 over the reload
  const dx = TUB.x - who.group.position.x, dz = TUB.z - who.group.position.z, face = Math.atan2(-dx, -dz);
  const turn = u < 0.3 ? u / 0.3 : u < 0.55 ? 1 : Math.max(0, 1 - (u - 0.55) / 0.3);
  who.group.rotation.y = face * turn * (1 - (1 - turn) * 0); // turn to the tub and back
  const bend = u < 0.45 ? Math.sin(Math.min(1, u / 0.45) * Math.PI) : 0;
  mm.body.rotation.x = -0.6 * bend; mm.arms.forEach((a) => { a.rotation.x = -0.4 - 1.0 * bend - (u > 0.45 ? 1.1 : 0); a.rotation.z += (a === mm.arms[0] ? 0.25 : -0.25) * bend; });
  if (u >= 0.32 && !P.taken) P.taken = true;
  if (P.taken && u < 0.93) { // carry: up out of the tub, an arc over to the pouch
    v.held.visible = true; tubWorld.copy(P.slot.at).add(TUB);
    const k = Math.max(0, (u - 0.32) / 0.61), lift = new THREE.Vector3(TUB.x * 0.6, 1.25, TUB.z * 0.9);
    hp.copy(tubWorld).lerp(lift, Math.min(1, k * 2)); if (k > 0.5) hp.copy(lift).lerp(pouchAt, (k - 0.5) * 2);
    v.held.position.copy(hp);
  } else v.held.visible = false;
  if (u >= 1) { v.pick = null; v.held.visible = false; }
}
function poseSling(v, c, cfg, dt) { // the slingshot turned to the aim, the pouch, the tubes and its shooter (bridge and Short climb)
  let dy = -c.yaw - v.yaw.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); v.yaw.rotation.y += dy * Math.min(1, dt * 12);
  pouchPhysics(v, c, dt);
  const dir = new THREE.Vector3(0, Math.sin(c.pitch), -Math.cos(c.pitch)); // the shot, in the slingshot's own space
  const side = new THREE.Vector3(1, 0, 0), pp = REST.clone().addScaledVector(dir, -v.d).addScaledVector(side, v.w);
  v.frame.rotation.x = -v.shud * 0.08;
  v.pouch.position.copy(pp); v.pouch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir);
  v.tips.forEach((t, i) => { const tip = t.clone(); tip.z -= v.shud * 0.08 * tip.y; stretchBand(v.bands[i], tip, pp.clone().addScaledVector(side, (i ? 1 : -1) * 0.12)); });
  const lm = balloonMat(BALLOON_PAL[c.load ?? 0]); if (v.loaded.material !== lm) v.loaded.material = lm;
  v.loaded.visible = c.move <= 0 && (c.ammo ?? 1) > 0 && (c.pulling || c.reload <= 0) && !v.releasing; v.loaded.position.copy(pp).addScaledVector(dir, 0.13);
  // the shooter stands behind the pouch; while drawing, both hands hold it and the body leans back
  const pz = pp.z, standZ = c.pulling ? Math.max(0.6, pz + 0.42) : 0.8;
  v.who.group.position.z += (standZ - v.who.group.position.z) * Math.min(1, dt * 12);
  animPerson(v.who, dt, { speed: c.move > 0 ? 1.5 : 0, air: false, vy: 0, steer: 0, falling: false });
  const mm = v.who.m;
  if (c.pulling) {
    const sh = 0.66, f = Math.max(0.05, v.who.group.position.z - pz), reach = Math.atan2(f, -(pp.y - sh));
    mm.arms.forEach((a, i) => { a.rotation.x = -reach; a.rotation.z = (i ? -1 : 1) * 0.35; }); mm.body.rotation.x = 0.1 + 0.25 * c.pull;
  }
  pickAnim(v, c, cfg, dt, REST.clone().addScaledVector(dir, 0.13));
}
function drawBalls(dt, where) {
  // water balloons: wobble in flight (no landing rings: the runner has to judge them)
  const live = new Set();
  for (const b of B.balls) {
    live.add(b.n); let m = ballMeshes.get(b.n);
    if (!m) { m = new THREE.Mesh(low() ? G.balloonLow : G.balloon, balloonMat(BALLOON_PAL[b.col ?? 0])); m.add(new THREE.Mesh(G.knot, m.material)); m.castShadow = !low(); scene.add(m); ballMeshes.set(b.n, m); }
    m.position.copy(where(b)); const j = Math.sin(b.age * 26) * 0.07; m.scale.set(1 + j, 1 - j, 1 + j); m.rotation.z += dt * 2; m.rotation.x += dt * 1.3;
  }
  for (const [n, m] of ballMeshes) if (!live.has(n)) { scene.remove(m); ballMeshes.delete(n); }
}
function poolTick(dt) { // the pool: water drifts, life rings bob, the finish screen's arrows scroll
  waterTex.offset.x += dt * 0.012; waterTex.offset.y += dt * 0.02; arrowTex.offset.x -= dt * 0.8; world.beach?.tick(dt);
  if (world.ringGroup) { const t = performance.now() / 1000; world.rings.forEach(([x, s0, i]) => { const mx = world.mx(x, 0.05 + Math.sin(t * 1.3 + i) * 0.06, -s0, t * 0.1 + i); world.ringGroup.children.forEach((im) => im.setMatrixAt(i, mx)); }); world.ringGroup.children.forEach((im) => (im.instanceMatrix.needsUpdate = true)); }
  stepSplashes(dt);
}
function drawHill(dt) { // v1.73.0 climb gym: its own runner drawing and orbit camera
  dots.forEach((d) => (d.visible = false)); poolTick(dt); const c = hv.draw(B, view.runner, dt, isTouch);
  if (B.mount) { // v1.74.0 the Short climb: the slingshots on their stacks, the balloons, wet rock, and a whistle for a balloon coming my way
    for (const q of B.cannons) { const v = view.cannons.get(q.id); v.mark.visible = false; v.group.position.copy(hv.at(q.x, q.y, q.z)); poseSling(v, q, B.cfg, dt); }
    drawBalls(dt, (b) => hv.at(b.x, b.y, b.z)); for (const m of ballMeshes.values()) m.visible = m.position.distanceTo(c.pos) > 2.6; const soon = hv.drawFire(B); if (soon && !warned.has(soon.n)) { warned.add(soon.n); if (warned.size > 200) warned.clear(); audio.sfx('whistle', 0.4); }
  }
  camera.position.copy(c.pos); if (shake > 0) { camera.position.x += (Math.random() - 0.5) * shake * 0.4; camera.position.y += (Math.random() - 0.5) * shake * 0.4; shake = Math.max(0, shake - dt * 2); }
  camera.lookAt(c.look);
  if (sun.castShadow) { sun.target.position.copy(c.look); sun.position.copy(c.look).add(new THREE.Vector3(-20, 30, 26)); }
}
function draw(dt) {
  if (isHill()) return drawHill(dt);
  const cfg = B.cfg, r = B.runner, rv = view.runner;
  // runner
  const falling = r.fall > 0;
  rv.group.position.copy(W(r.s, r.x, r.y)); rv.group.rotation.x = 0;
  if (isClimb()) { rv.group.rotation.order = 'YXZ'; rv.group.rotation.y = frameAt(cfg, r.s).th - Math.PI / 2; } // v1.72: face along the bent route
  const accel = (r.vs - (rv.lastVs ?? r.vs)) / Math.max(dt, 1e-3); rv.lastVs = r.vs;
  const hang = isClimb() && r.mode === 'hang', onRope = isClimb() && r.mode === 'rope';
  const vH = isWreck() ? Math.hypot(r.vs, r.vx) : r.vs; if (isWreck() && !falling) { if (vH > 0.25 && !(r.dive === 3)) { let d = -Math.atan2(r.vx, r.vs) - rv.group.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); rv.group.rotation.y += d * Math.min(1, dt * 14); } } // v1.84.0: the body turns to the way you run
  animPerson(rv, dt, { speed: falling || hang || onRope ? 0 : vH, air: r.air, vy: r.vy, steer: isWreck() ? 0 : (r.vx - r.kx) / 2.4, falling, dive: r.dive, accel: isWreck() ? 0 : accel });
  rv.blob.visible = !r.air && !falling && !hang && !onRope; rv.group.visible = !(r.grace > 0 && Math.floor(r.grace * 10) % 2 === 1);
  let head = null;
  if (hang || onRope) { // v1.71.0 course 3: both hands up on the edge or the rope
    rv.m.arms.forEach((a, i) => { a.rotation.x = -2.95; a.rotation.z = (i ? -1 : 1) * 0.2; });
    if (hang && r.pullTot > 0 && r.pullT > 0) { const u = 1 - r.pullT / r.pullTot, e = u * u * (3 - 2 * u); rv.group.position.lerp(W(r.face + cfg.R_RAD + 0.12, r.x, r.ledge), e); rv.m.body.rotation.x = -0.5 * Math.sin(u * Math.PI); } // pulling up: up and over the edge
    if (onRope) { const hands = W(r.s, r.x, r.y + cfg.HANG_DROP), f = frameAt(cfg, r.s).f; rv.group.rotation.x = r.th; rv.group.position.copy(hands).add(new THREE.Vector3(f[0] * cfg.HANG_DROP * Math.sin(r.th), -cfg.HANG_DROP * Math.cos(r.th), f[1] * cfg.HANG_DROP * Math.sin(r.th))); }
  }
  if (isClimb()) { rv.group.updateMatrixWorld(); head = rv.group.localToWorld(new THREE.Vector3(0, 1.75, 0)); }
  // slingshots: stand at their spot turned to the aim; the pouch is drawn straight away from the shot (low for a high lob), tubes stretch thin,
  // the shooter leans back holding it in both hands; on release the pouch snaps through the fork and the frame shudders
  for (const c of B.cannons) {
    const v = view.cannons.get(c.id); if (!v) continue;
    const sliding = c.move > 0, mk = platform(cfg, c.k); // v1.56: in the tube only the buddy travels (slingshot and tub wait at the new spot)
    v.mark.visible = !isWreck() && !c.go && (B.phase === 'play' || B.phase === 'count'); v.mark.position.set(0, cfg.DECK + 0.015, -(mk.s + cfg.MARK)); v.mark.scale.x = Math.sign(mk.x) || 1;
    v.frame.visible = v.pouch.visible = v.tub.visible = !sliding; v.bands.forEach((b) => (b.visible = !sliding));
    if (sliding) {
      const at = W(c.s, c.x, (c.y ?? cfg.WALK_Y) - 0.35), d = at.clone().sub(v.group.position); v.group.position.copy(at);
      if (d.lengthSq() > 1e-6) v.yaw.rotation.y = Math.atan2(-d.x, -d.z);
      v.who.group.position.set(0, 0, 0); v.who.group.rotation.y = 0; v.held.visible = v.loaded.visible = false; v.pick = null;
      animPerson(v.who, dt, { speed: 0, air: false, vy: 0, steer: 0, falling: false }); v.who.m.body.rotation.x = -1.0; v.who.m.arms.forEach((a, i) => { a.rotation.x = -2.9; a.rotation.z = (i ? -1 : 1) * 0.4; }); // feet first, hands up
      continue;
    }
    const m = muzzle(cfg, c); v.group.position.set(m.x, cfg.WALK_Y, -m.s);
    poseSling(v, c, cfg, dt);
  }
  drawBalls(dt, (b) => W(b.s, b.x, b.y));
  // my aim: the first part of the arc only (where it lands stays hidden)
  const myC = B.cannons.find((c) => c.id === me), showArc = !!myC && myC.move <= 0 && B.phase === 'play';
  dots.forEach((d) => (d.visible = showArc));
  if (showArc) {
    const m = muzzle(cfg, myC), p = myC.pitch, vh = cfg.V_SHOT * Math.cos(p), vy = cfg.V_SHOT * Math.sin(p), yd = cfg.DECK + cfg.BALL_R - m.y;
    const disc = vy * vy - 2 * cfg.BALL_GRAV * yd, T = disc > 0 ? (vy + Math.sqrt(disc)) / cfg.BALL_GRAV : (2 * vy) / cfg.BALL_GRAV;
    dots.forEach((dd, i) => { const t = 0.03 * T + (i / (dots.length - 1)) * 0.3 * T; dd.position.copy(W(m.s + Math.cos(myAim.yaw) * vh * t, m.x + Math.sin(myAim.yaw) * vh * t, m.y + vy * t - 0.5 * cfg.BALL_GRAV * t * t)); dd.material.opacity = 0.85 - i * 0.07; });
  }
  poolTick(dt);
  if (isWreck()) { wv.draw(B, dt, myAim.yaw); view.tag.visible = r.id !== me && camera.position.distanceTo(rv.group.position) > 4.5; } // (no name tag in my face when I stand next to the runner)
  if (isClimb()) cv.draw(B, dt, myAim, head);
  // camera
  let want, look, orbit = false; aimS += (myAim.yaw - aimS) * (orbitWas ? 1 - Math.exp(-dt * 26) : 1);
  if (iRun()) {
    if (falling) { // watch yourself fall into the pool, from the side
      const at = W(r.s, r.x, r.y), side = isClimb() ? 1 : Math.sign(r.x) || 1; want = W(r.s - 3.5, r.x + side * 5.5, Math.max(r.y + 3.5, 3.5)); look = at.clone().add(new THREE.Vector3(0, 0.4, 0)); // out to the side, so the bridge never hides you
    } else if (isClimb()) { // v1.71.0: behind and a little above, looking ahead and up at the next edge; further back on the rope
      const base = rv.group.position.clone(), a = rcam.yaw + (r.s < cfg.S_EXIT ? 0.55 : 0), p = rcam.pitch, far = onRope ? 7.5 : 5.6, lookUp = hang ? 2.2 : 1.4, fr = frameAt(cfg, r.s); // v1.72: along the bent route, from a little outside it so the lighthouse (and its balconies) is in view
      const f = new THREE.Vector3(fr.f[0], 0, fr.f[1]), n = new THREE.Vector3(fr.n[0], 0, fr.n[1]), back = f.clone().multiplyScalar(-Math.cos(a)).addScaledVector(n, Math.sin(a));
      want = base.clone().addScaledVector(back, far).addScaledVector(n, 0.8).add(new THREE.Vector3(0, 2.3 + 4 * p, 0)); look = base.clone().addScaledVector(back, -7).add(new THREE.Vector3(0, lookUp - 3 * p, 0));
      if (keys.has('KeyW') && !document.pointerLockElement) rcam.yaw *= Math.exp(-dt * 0.8);
    } else {
      if (isWreck()) { // left alone, the camera eases round behind you while you run (as in the Short climb)
        rcam.quiet += dt; const v = Math.hypot(r.vs, r.vx); if (rcam.quiet > 1.2 && v > 0.5) { let d = -Math.atan2(r.vx, r.vs) - rcam.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < 2.4) rcam.yaw += d * (1 - Math.exp(-dt * 0.9)); }
        orbit = true;
      }
      const base = W(r.s, isWreck() ? r.x : r.x * 0.5, cfg.DECK), a = rcam.yaw, p = rcam.pitch; // rcam: Wrecking Run runner looking around (0 = straight down the path)
      want = base.clone().add(new THREE.Vector3(5.4 * Math.sin(a), 3.1 + 4 * p, 5.4 * Math.cos(a))); look = base.clone().add(new THREE.Vector3(-7 * Math.sin(a), 0.6 - 3 * p, -7 * Math.cos(a)));
    }
  } else if (isClimb()) {
    const c = cv.camera(B, myAim); if (c) ({ want, look } = c); else { want = W(r.s - 6, 9, r.y + 4); look = W(r.s + 3, 0, r.y + 1); }
  } else if (isWreck()) {
    const c = wv.camera(B, myAim.yaw, wcam); if (c) { ({ want, look } = c); orbit = true; } else { want = W(r.s - 6, 8, cfg.DECK + 5); look = W(r.s + 4, 0, cfg.DECK); }
  } else if (myC && myC.move > 0) { // sliding: ride along behind your buddy
    const at = W(myC.s, myC.x, myC.y ?? cfg.WALK_Y); want = at.clone().add(new THREE.Vector3(Math.sign(myC.x) * 3, 3.2, 4.5)); look = at.clone().add(new THREE.Vector3(0, 0, -4));
  } else if (myC) {
    // right behind your shooter, looking where you aim (yaw); aiming higher tilts the view up a little
    const m = muzzle(cfg, myC), base = W(m.s, m.x, cfg.WALK_Y), portrait = innerHeight > innerWidth, yaw = aimS; orbit = true;
    const fwd = new THREE.Vector3(Math.sin(yaw), 0, -Math.cos(yaw)), right = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
    want = base.clone().addScaledVector(fwd, portrait ? -5.6 : -4.7).addScaledVector(right, 0.45).add(new THREE.Vector3(0, portrait ? 2.7 : 2.3, 0)); // your buddy's back, the slingshot and the bridge all in view
    look = base.clone().addScaledVector(fwd, 14).add(new THREE.Vector3(0, 1.0 + (myAim.pitch - cfg.PITCH_MIN) * 8, 0)); // aim higher, look higher: you see the arc start
  }
  if (!camInit) { camPos.copy(want); camLook.copy(look); camInit = true; camOff.set(0, 0, 0); lookOff.set(0, 0, 0); orbitWas = orbit; }
  const aiming = !iRun() && (!!myC || isWreck() || !!myThrower()), k = Math.min(1, dt * (aiming ? 14 : 5));
  if (orbit) { // v1.84.0: a camera you turn yourself circles round you. (It used to cut straight across, through your slingshot, on a fast turn.) Only a change of place is blended.
    if (!orbitWas) { camOff.copy(camPos).sub(want); lookOff.copy(camLook).sub(look); } const e = Math.exp(-dt * 7); camOff.multiplyScalar(e); lookOff.multiplyScalar(e); camPos.copy(want).add(camOff); camLook.copy(look).add(lookOff);
  } else { camPos.lerp(want, k); camLook.lerp(look, Math.min(1, dt * (aiming ? 18 : 7))); }
  orbitWas = orbit;
  camera.position.copy(camPos); if (shake > 0) { camera.position.x += (Math.random() - 0.5) * shake * 0.4; camera.position.y += (Math.random() - 0.5) * shake * 0.4; shake = Math.max(0, shake - dt * 2); }
  camera.lookAt(camLook);
  if (sun.castShadow) { sun.target.position.copy(W(r.s, 0, isClimb() ? Math.max(0, r.y) : cfg.DECK)); sun.position.copy(sun.target.position).add(new THREE.Vector3(-20, 30, -40)); }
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
  teaseBar();
  const now = performance.now(); if (!force && now - lastHud < 100) return; lastHud = now;
  if (isHill()) { // v1.73.0: height, time, and what the button does here
    const near = hv.nearRock(B), r = B.runner, clear = B.t > 8 || B.tipped; $('hRound').innerHTML = `<em>${Math.max(0, r.y).toFixed(1)}</em> / 10 m${B.mount ? ` · 💦 <em>${B.hits}</em>` : ''}`; $('hTime').textContent = `⏱ ${(B.topped ? B.last : B.t).toFixed(1)}`; $('hTime').classList.remove('low');
    $('hProg').firstChild.style.width = `${Math.min(100, (Math.max(0, r.y) / B.cfg.H1) * 100)}%`; $('hReload').style.display = $('hAmmo').style.display = 'none'; $('tJ').textContent = near ? 'HOLD' : 'JUMP';
    if (r.mode === 'rope') $('tJ').textContent = 'LET GO'; // v1.75.0 the rope swing
    const always = r.smooth > 0 || (r.wet && r.mode === 'climb') || r.mode === 'rope', tip = r.mode === 'rope' ? (isTouch ? 'Stick up / down to swing higher · JUMP to let go' : 'W / S to swing higher (with the swing) · Space to let go') : r.smooth > 0 ? 'Too smooth to hold: go round it' : r.wet && r.mode === 'climb' ? 'Wet! Slippery: move sideways' : near && r.mode === 'ground' && !isTouch ? 'Hold Space to climb' : ''; if (always) B.tipped = true; if (clear || always) $('hHint').textContent = tip; $('hHint').style.opacity = $('hHint').textContent ? 1 : 0; return;
  }
  const cfg = B.cfg, left = Math.max(0, B.phase === 'play' ? cfg.TIME - B.t : B.phase === 'end' ? cfg.TIME - Math.min(B.t, cfg.TIME) : cfg.TIME);
  $('hRound').innerHTML = `ROUND <em>${B.round}</em> / ${B.rounds}${B.lap ? ` · COURSE <em>${B.stage + 1}</em> / 2` : ''}`;
  const tl = Math.ceil(left); $('hTime').textContent = `⏱ ${String(Math.floor(tl / 60)).padStart(2, '0')}:${String(tl % 60).padStart(2, '0')}`; $('hTime').classList.toggle('low', tl <= 10 && B.phase === 'play');
  $('hProg').firstChild.style.width = `${Math.min(100, (Math.max(0, B.runner.s) / cfg.L) * 100)}%`;
  for (const el of $('hStrip').querySelectorAll('.s')) el.textContent = B.players[+el.dataset.i].score;
  const myC = B.cannons.find((c) => c.id === me) || myThrower(), rl = $('hReload'); // v1.71.0: a stone thrower uses the same bar
  rl.style.display = myC && B.phase === 'play' ? 'block' : 'none';
  if (myC) { const pulling = myC.pulling; rl.firstChild.style.width = `${Math.round((pulling ? myC.pull : 1 - Math.max(0, myC.reload) / cfg.RELOAD) * 100)}%`; rl.firstChild.style.background = pulling ? (myC.pull >= 1 ? '#3ddc84' : '#ffb21a') : '#3fa9ff'; } // orange while drawing, green when ready to let go
  $('hHint').style.opacity = B.phase === 'play' && B.t > 6 ? 0 : 1;
  if (isWreck()) { // attackers: where to run, and what the button does
    const a = B.attackers.find((q) => q.id === me);
    const nf = a && a.state === 'walk' && B.phase === 'play' ? wv.nextFree(B) : null;
    $('tJ').textContent = !a ? 'JUMP' : a.state === 'hold' ? 'LET GO' : nf?.here ? 'GRAB' : a.state === 'walk' ? 'JUMP' : '…';
    if (a?.state === 'swim') { $('hHint').style.opacity = 1; $('hHint').textContent = 'SPLASH! Swimming back to your last platform…'; }
    else if (nf) { $('hHint').style.opacity = 1; $('hHint').textContent = a.y < B.cfg.PLAT_Y - 1 ? `${isTouch ? 'Tap 😜 to tease' : 'Keys 1 to 6 tease'} · jump toward your side to spring back up` : nf.d === null ? 'No balls left on your side: run up and jump to the bridge, then tease!' : nf.here ? 'GRAB IT! (Space / click)' : `Next free ball: ${Math.abs(nf.d).toFixed(0)} m ${nf.d > 0 ? 'ahead' : 'back'} · mouse turns · WASD runs · Space jumps`; }
  } else if (isClimb() && myC && B.phase === 'play') { // v1.72 course 3: the stone in my hand, the pile here, and where to go
    const bal = myC.out && myC.at >= 0 ? B.balc[myC.at] : null, rw = wrap(B.cfg, B.runner.s, B.runner.x, B.runner.y + 0.9), sees = bal && clearView(B.cfg, handAt(B.cfg, bal), rw);
    const tip = !myC.out ? `On the stairs: stop at a door to step out (${isTouch ? 'stick up / down' : 'W up · S down'})` : !myC.carry && bal.pile <= 0 ? 'This pile is empty! Find another balcony' : !sees ? `You can't see the runner from here: ${isTouch ? 'stick up / down' : 'W / S'} to another balcony` : null;
    if (tip) { $('hHint').style.opacity = 1; $('hHint').textContent = tip; hud.tip = true; } else if (hud.tip) { $('hHint').style.opacity = 0; $('hHint').textContent = ''; hud.tip = false; }
    $('hAmmo').textContent = !bal ? '' : `${myC.carry ? '🪨 in hand' : 'picking up…'} · pile ${bal.pile}`;
  } else if (myC && B.phase === 'play') { // v1.56: balloons left, and the call to move on
    $('tJ').textContent = 'TUBE'; $('touch').classList.toggle('go', myC.go && myC.move <= 0);
    const tip = myC.move > 0 ? 'Sliding to your next slingshot…' : myC.go ? `${myC.ammo > 0 ? 'Runner passed your marker!' : 'Tub empty!'} ${isTouch ? 'Tap TUBE' : 'Press E'} to jump in the tube slide` : null;
    if (tip) { $('hHint').style.opacity = 1; $('hHint').textContent = tip; }
    $('hAmmo').textContent = myC.move > 0 ? '' : `🎈 × ${myC.ammo}`;
  } else $('tJ').textContent = 'JUMP';
  $('hAmmo').style.display = myC && B.phase === 'play' && !isWreck() ? 'block' : 'none';
}

// ---------- results ----------
function showResults() {
  state = 'results'; audio.music(true); audio.sfx('cheer'); if (document.pointerLockElement) document.exitPointerLock();
  if (B.champion === me) crazy.happy();
  const order = [...B.players].sort((a, b) => b.score - a.score), champ = players[B.champion];
  $('rTitle').textContent = B.champion === me ? 'YOU WIN!' : `${champ.name.toUpperCase()} WINS!`;
  $('rSub').textContent = `${B.rounds} rounds · ${B.lap ? 'Bridge + Wrecking Run lap' : isWreck() ? 'Wrecking Run' : isClimb() ? 'Climb + rope swing' : `bridge ${B.cfg.L} m`} · ${B.cfg.difficulty} bots`;
  const head = document.createElement('tr'); head.innerHTML = '<td></td><td>Player</td><td class="n">Run</td><td class="n">Hits</td><td class="n">KO</td><td class="n">Total</td>';
  $('rTable').replaceChildren(head, ...order.map((p, i) => {
    const tr = document.createElement('tr'), cells = [`${i + 1}`, p.id === me ? 'You' : players[p.id].name, `${p.run?.pts ?? 0}${p.run?.finished ? ' ✔' : ''}`, p.hits, p.kos, p.score];
    cells.forEach((c, j) => { const td = document.createElement('td'); td.textContent = c; if (j >= 2) td.className = 'n'; if (j === 1) td.style.color = players[p.id].color; tr.append(td); }); return tr;
  }));
  $('rAgain').textContent = online ? 'BACK TO ROOM' : 'PLAY AGAIN';
  $('res').style.display = 'block'; $('hHint').style.display = $('hReload').style.display = 'none'; $('touch').style.display = 'none'; $('quit').style.display = 'none';
}
function toMenu(leave = true) {
  if (leave && online) { lobby.leave(); }
  online = null;
  if (document.pointerLockElement) document.exitPointerLock();
  if (view) { scene.remove(view.runner.group); view.cannons.forEach((c) => { scene.remove(c.group); scene.remove(c.mark); }); view = null; }
  wv.clear(); cv.clear(); hv.clear(); if (warnEl) warnEl.style.display = 'none';
  for (const m of ballMeshes.values()) scene.remove(m); ballMeshes.clear(); dots.forEach((d) => (d.visible = false)); pullHeld = false; audio.stretch(false);
  refreshMenuBuddy();
  state = 'menu'; $('hud').style.display = 'none'; $('res').style.display = 'none'; $('quit').style.display = 'none'; $('touch').style.display = 'none'; $('menu').style.display = 'flex';
  audio.music(true);
}
// v1.54: on CrazyGames a short ad may play between matches (never during one); sound is off while it plays
let adMute = false; const applyMute = () => audio.setMuted(adMute || crazy.muteAudio);
const afterAd = (fn) => async () => { await crazy.midgame((on) => { adMute = on; applyMute(); }); fn(); };
$('rAgain').onclick = afterAd(() => { audio.unlock(); if (online) { toMenu(false); lobby.showRoom(); } else startMatch(); });
$('rMenu').onclick = afterAd(() => { audio.unlock(); toMenu(); });
$('quit').onclick = () => toMenu();

// ---------- menu ----------
function seg(id, opts, key, labels) {
  const el = $(id), render = () => el.replaceChildren(...opts.map((o, i) => { const b = document.createElement('button'); b.textContent = labels ? labels[i] : o; if (id === 'mRider' && HAT_ICONS[i]) b.insertAdjacentHTML('afterbegin', HAT_ICONS[i]); /* v1.63: a picture of each hat */ if (id === 'mRider' && i >= HAT_ICONS.length) b.insertAdjacentHTML('afterbegin', `<img class="hico chr" alt="" loading="lazy" src="${import.meta.env?.BASE_URL || '/'}chars/${CHARACTERS[i - HAT_ICONS.length][0]}.png">`); /* v1.68.0 */ b.className = String(S[key]) === String(o) ? 'on' : ''; b.onclick = () => { audio.unlock(); audio.sfx('click'); save({ [key]: o }); render(); if (key === 'quality') applyQuality(); if (key === 'wbHat' || key === 'quality') refreshMenuBuddy(); }; return b; }));
  render();
}
function menu() {
  $('mName').value = (() => { try { return JSON.parse(localStorage.getItem('gk-profile') || '{}').name || ''; } catch (e) { return ''; } })();
  $('mName').addEventListener('input', (e) => { try { const p = JSON.parse(localStorage.getItem('gk-profile') || '{}'); p.name = e.target.value.slice(0, 12); localStorage.setItem('gk-profile', JSON.stringify(p)); } catch (err) {} });
  seg('mRider', [...HAT_NAMES.map((_, i) => String(i)), ...CHARACTERS.map((_, i) => String(CHAR_BASE + i))], 'wbHat', [...HAT_NAMES, ...CHARACTERS.map((c) => c[1])]); // v1.68.0: + the ten characters
  seg('mBots', [1, 2, 3, 4, 5], 'wbBots'); seg('mDiff', ['easy', 'normal', 'hard'], 'wbDiff', ['Easy', 'Normal', 'Hard']);
  seg('mCourse', ['bridge', 'wreck', 'climb', 'gym', 'lap'], 'wbCourse', ['Bridge', 'Wrecking', 'Short climb', 'Climb gym', 'Lap']); // v1.71.0: + course 3; v1.73.0: + the climb gym (movement test, no attackers)
  seg('mLen', ['short', 'long'], 'wbLen', ['Short 60 m', 'Long 100 m']); seg('mQual', ['low', 'high'], 'quality', ['Low (phones)', 'High']);
  seg('mMouse', ['off', 'on'], 'mouseInv', ['Normal', 'Invert up/down']); seg('mMSpd', ['slow', 'normal', 'fast'], 'mouseSpd', ['Slow', 'Normal', 'Fast']); // v1.59: shared with the kart games
  $('mPlay').onclick = () => { audio.unlock(); startMatch(); };
  $('mFriends').onclick = () => { audio.unlock(); audio.sfx('click'); lobby.open(); };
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
  const narrow = innerWidth < 860, W = innerWidth, H = innerHeight; // the buddy stands between the title and the setup panel; on phones, under the title
  camera.position.set(Math.sin(t * 0.3) * 0.15, 7.45, narrow ? -1.9 : -1.4); camera.lookAt(0, narrow ? 6.5 : 6.75, 2.4);
  camera.setViewOffset(W, H, 0, (0.5 - (narrow ? 0.52 : 0.4)) * H, W, H);
  if (menuBuddy) {
    menuBuddy.group.rotation.y = -0.35 + Math.sin(t * 0.6) * 0.3; // face the camera (buddies face -z), sway a little
    if ((menuHop -= dt) <= 0) { kick(menuBuddy.rig, Math.random() < 0.5 ? 'cheer' : 'jump'); menuHop = 2.5 + Math.random() * 2; }
    animPerson(menuBuddy, dt, { speed: 0, air: false, vy: 0, steer: 0, falling: false });
  }
}

// ---------- Play with Friends ----------
const lobby = initBridgeLobby({
  getHat: () => cleanChar(+readS().wbHat || 0), unlock: () => audio.unlock(),
  onStart: (o) => startOnline(o), onOpen: () => {},
  onLost: () => { toMenu(false); lobby.open(); $('bMsg').textContent = 'Lost the connection to the server.'; $('bMsg').className = 'bad'; },
});

// ---------- main loop ----------
function frame(now) {
  requestAnimationFrame(frame);
  crazy.playing(state === 'play' && !!B); // tells CrazyGames when someone is actually playing
  const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
  if (state === 'menu') { menuCamera(now / 1000, dt); renderer.render(scene, camera); return; }
  if (state === 'play' && B) {
    acc += dt;
    if (myHold()) { const k = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0); myAim.yaw = Math.max(-1, Math.min(1, myAim.yaw + ((k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft')) * 1.2 + (stick.on ? stick.x * 1.5 : 0)) * dt)); } // the curve: A/D (phone: stick)
    else if (!iRun() && myAim.set && !isWreck()) { const k = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0); nudgeAim((k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft')) * 1.2 * dt, isClimb() ? 0 : (k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown')) * 0.8 * dt); } // (course 3: W/S are the stairs)
    if (online) { // the server runs the match: show its state a little behind, and tell it what I am doing
      const inp = myInput(); online.step(dt, onEvents, inp); if (state !== 'play') return; // v1.67.8: my own runner / attacker moves at once (predicted)
      const myC = B.cannons?.find((c) => c.id === me); if (myC && myAim.set) { myC.yaw = myAim.yaw; myC.pitch = myAim.pitch; } // my own aim is shown at once, not after the round trip
      online.sendInput(inp);
    } else while (acc >= H) {
      const inputs = new Map(), inp = myInput(); if (inp) inputs.set(me, inp);
      onEvents((B.lap ? stepLap : isWreck() ? stepWrecking : isClimb() ? stepClimb : isHill() ? (B.mount ? stepMount : stepHill) : stepBridge)(B, H, inputs)); acc -= H; if (state !== 'play') break;
    }
  }
  if (B && view) { draw(dt); hud(); stoneWarning(); }
  if (msgT > 0) { msgT -= dt; if (msgT <= 0) $('hMsg').style.opacity = 0; }
  renderer.render(scene, camera);
}

// ---------- boot ----------
(async () => {
  applyQuality(); menu();
initFullscreen();
  await initCrazy(); crazy.loadingStart(); crazy.onSettings(applyMute); // CrazyGames builds only
  try { await loadBridgeModels(); } catch (e) { $('load').textContent = 'Could not load the models. Check your connection and refresh.'; return; }
  buildWorld(createBridge({ players: [{}, {}], seed: 1 }).cfg); refreshMenuBuddy();
  onCharLoaded((c) => { if (state === 'menu' && c === cleanChar(+readS().wbHat || 0)) refreshMenuBuddy(); }); loadAllChars(cleanChar(+readS().wbHat || 0)); // v1.68.0: characters load in the background
  globalThis.__bbbInfo = () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles });
  if (/[?&]peek\b/.test(location.search)) globalThis.__bbbPeek = () => ({ B, me }); // v1.71.0: browser checks can move the runner (test URL only)
  $('load').style.display = 'none'; crazy.loadingStop(); last = performance.now(); requestAnimationFrame(frame);
  lobby.autoJoin();
  if (crazy.inviteRoom) lobby.joinCode(crazy.inviteRoom); else if (crazy.instantMultiplayer) lobby.instant();
  crazy.onJoinRoom((code) => lobby.joinCode(code));
})();
