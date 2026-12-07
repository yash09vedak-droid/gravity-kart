// Bridge Basket Blast on screen: menu, the bridge world, runner and cannons, cameras, aiming, HUD and results.
// The rules and physics live in shared/bridge.js (no drawing there). Solo vs bots for now; online rooms come next.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadModels, modelsReady, buildKartModel, CHAR_NAMES } from './models.js';
import { createBridge, stepBridge, landing, platform, platformCount, muzzle } from '../shared/bridge.js';
import { ROSTER } from '../shared/rivals.js';
import { COLORS } from '../shared/protocol.js';
import { createBridgeAudio } from './bridge-audio.js';

const H = 1 / 120, $ = (id) => document.getElementById(id);
const isTouch = matchMedia('(pointer: coarse)').matches;

// ---------- settings (shared gk-settings, so rider, graphics and volumes match the other games) ----------
const DEF = { char: '0', quality: isTouch ? 'low' : 'high', music: 60, sfx: 100, wbBots: 4, wbDiff: 'normal', wbLen: 'short' };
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
function skyTex() { // sunset: deep purple overhead to orange at the horizon
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#2a1f5c'); gr.addColorStop(0.45, '#7b3f8f'); gr.addColorStop(0.72, '#e2668a'); gr.addColorStop(0.88, '#ffa25c'); gr.addColorStop(1, '#ffc977');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
scene.background = skyTex(); scene.fog = new THREE.Fog('#c8668a', 60, 260);
scene.add(new THREE.HemisphereLight('#ffd3e6', '#3b2a55', 1.25));
const sun = new THREE.DirectionalLight('#ffb27a', 2.4); sun.position.set(-20, 30, -60); scene.add(sun, sun.target);
sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 140 });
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
const matTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#d8344a'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(80,0,20,.35)'; g.lineWidth = 6; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, h); g.stroke(); g.beginPath(); g.moveTo(0, i * h / 4); g.lineTo(w, i * h / 4); g.stroke(); }
  for (const [r, c] of [[190, '#ff9a3c'], [140, '#ffd24a'], [90, '#ff9a3c'], [40, '#ffe58a']]) { g.fillStyle = c; g.globalAlpha = 0.75; g.beginPath(); g.arc(w / 2, h / 2, r, 0, 7); g.fill(); }
  g.globalAlpha = 1;
}, [1, 1]);
const ballTex = canvasTex(256, 128, (g, w, h) => {
  g.fillStyle = '#e8701f'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2a1408'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
  for (const x of [w / 4, 3 * w / 4]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  g.beginPath(); g.ellipse(w / 2, h / 2, w / 8, h / 2, 0, 0, 7); g.stroke();
});
function textTex(text, color = '#fff', bg = null, w = 512, h = 128, font = '400 76px Bungee, sans-serif') {
  return canvasTex(w, h, (g) => { if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } g.fillStyle = color; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 4); });
}
function nameTag(name, color) { // names come from players: drawn as text on a canvas, never as HTML
  const t = canvasTex(256, 64, (g) => { g.fillStyle = 'rgba(10,14,30,.75)'; g.beginPath(); g.roundRect(4, 8, 248, 48, 14); g.fill(); g.fillStyle = color; g.fillRect(14, 22, 20, 20); g.fillStyle = '#fff'; g.font = '700 30px Barlow, sans-serif'; g.textBaseline = 'middle'; g.fillText(name.slice(0, 12), 44, 33); });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true })); s.scale.set(2.2, 0.55, 1); return s;
}

// ---------- shared geometry and materials ----------
const G = {
  ball: new THREE.SphereGeometry(0.3, 18, 12), ballLow: new THREE.SphereGeometry(0.3, 10, 8),
  ring: new THREE.RingGeometry(0.42, 0.6, 28).rotateX(-Math.PI / 2), aim: new THREE.RingGeometry(0.34, 0.46, 28).rotateX(-Math.PI / 2), dot: new THREE.SphereGeometry(0.07, 6, 4),
  leg: new THREE.CapsuleGeometry(0.1, 0.36, 3, 8).translate(0, -0.28, 0), shoe: new THREE.BoxGeometry(0.16, 0.1, 0.26),
  barrel: new THREE.CylinderGeometry(0.42, 0.5, 2.0, 16).rotateX(Math.PI / 2), mouth: new THREE.TorusGeometry(0.42, 0.09, 8, 18), base: new THREE.CylinderGeometry(0.75, 0.9, 0.7, 14), band: new THREE.CylinderGeometry(0.52, 0.52, 0.28, 16).rotateX(Math.PI / 2),
  light: new THREE.BoxGeometry(0.16, 0.12, 0.16), blob: new THREE.CircleGeometry(0.45, 16).rotateX(-Math.PI / 2),
};
const lam = (c) => new THREE.MeshLambertMaterial({ color: c });
const M = {
  steel: lam('#4b4f60'), steel2: lam('#2d3040'), yellow: new THREE.MeshStandardMaterial({ color: '#ffc21a', roughness: 0.45, metalness: 0.2 }), dark: lam('#1c1e28'),
  red: new THREE.MeshBasicMaterial({ color: '#ff2a3a' }), lamp: new THREE.MeshBasicMaterial({ color: '#fff4c8' }), railRed: lam('#d8344a'),
  ball: new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.7 }),
  ring: new THREE.MeshBasicMaterial({ color: '#ff8a1a', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }),
  aim: new THREE.MeshBasicMaterial({ color: '#7fd0ff', transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide }), dot: new THREE.MeshBasicMaterial({ color: '#cfeaff', transparent: true, opacity: 0.7 }),
  blob: new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.3, depthWrite: false }), skin: lam('#e0b08a'),
};

// ---------- people: the existing riders' upper bodies on two little running legs ----------
function makePerson(char, color) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body); body.scale.setScalar(0.85);
  const pants = lam('#2b2f45'), hip = 0.56;
  const legs = [-0.13, 0.13].map((x) => { const l = new THREE.Group(); l.position.set(x, hip, 0); const m = new THREE.Mesh(G.leg, pants); m.castShadow = true; l.add(m); const s = new THREE.Mesh(G.shoe, lam(color)); s.position.set(0, -0.6, -0.05); l.add(s); body.add(l); return l; });
  let upper = null;
  if (modelsReady()) { upper = buildKartModel(char, color, low()).upper; upper.position.set(0, hip - 0.04, 0); upper.rotation.set(0, 0, 0); body.add(upper); }
  else { upper = new THREE.Group(); const t = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.55, 10), lam(color)); t.position.y = 0.3; const h = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), M.skin); h.position.y = 0.78; upper.add(t, h); upper.position.y = hip; body.add(upper); }
  const blob = new THREE.Mesh(G.blob, M.blob); blob.position.y = 0.02; g.add(blob);
  return { group: g, body, legs, upper, blob, phase: Math.random() * 6 };
}
function animPerson(p, dt, { speed = 0, air = false, lean = 0, idle = false }) {
  p.phase += dt * (3 + speed * 3.2);
  const sw = air ? 0 : Math.sin(p.phase) * Math.min(1, speed / 2.5) * 0.85;
  p.legs[0].rotation.x = air ? -0.9 : sw; p.legs[1].rotation.x = air ? 0.5 : -sw;
  p.upper.position.y = 0.52 + (air ? 0 : Math.abs(Math.cos(p.phase)) * 0.05 * Math.min(1, speed));
  p.upper.rotation.x = -0.12 * Math.min(1, speed / 3) + (idle ? Math.sin(p.phase * 0.5) * 0.03 : 0);
  p.body.rotation.z = lean;
}

// ---------- the world ----------
let world = null;
function buildWorld(cfg) {
  if (world) { scene.remove(world.group); world.group.traverse((o) => { if (o.geometry && !Object.values(G).includes(o.geometry)) o.geometry.dispose(); }); }
  const g = new THREE.Group(), L = cfg.L, D = cfg.DECK, Wd = cfg.W, sh = !low();
  const add = (geo, mat, x, y, z, cast = false) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast && sh; m.receiveShadow = sh; g.add(m); return m; };
  // deck with chevrons, yellow edges, side girders and red edge lights
  const len = L + 10; add(new THREE.BoxGeometry(Wd, 0.32, len), [M.steel, M.steel, new THREE.MeshLambertMaterial({ map: deckTex(len) }), M.steel, M.steel, M.steel], 0, D - 0.16, -L / 2);
  for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.22, 0.9, len), M.steel2, sx * (Wd / 2 + 0.05), D - 0.7, -L / 2);
  const lights = new THREE.InstancedMesh(G.light, M.red, Math.ceil(len / 2) * 2); let li = 0; const mtx = new THREE.Matrix4();
  for (let s = -5; s < L + 5; s += 2) for (const sx of [-1, 1]) { mtx.makeTranslation(sx * (Wd / 2 + 0.17), D - 0.45, -s); lights.setMatrixAt(li++, mtx); }
  lights.count = li; g.add(lights);
  // trusses: legs down to the mat every 10 m, with X braces
  for (let s = 0; s <= L; s += 10) for (const sx of [-1, 1]) { add(new THREE.BoxGeometry(0.28, D - cfg.MAT_Y, 0.28), M.steel2, sx * (Wd / 2 + 0.15), (D + cfg.MAT_Y) / 2 - 0.3, -s, true); }
  for (let s = 0; s < L; s += 10) for (const sx of [-1, 1]) { const b = add(new THREE.BoxGeometry(0.1, Math.hypot(10, D - 1.4), 0.1), M.steel2, sx * (Wd / 2 + 0.15), D / 2 - 0.2, -(s + 5)); b.rotation.x = Math.atan2(10, D - 1.4); const b2 = b.clone(); b2.rotation.x = -b.rotation.x; g.add(b2); }
  // start pad and checkpoint lines
  add(new THREE.BoxGeometry(3.2, 0.5, 3.2), M.steel2, 0, D - 0.25, 2.6); add(new THREE.BoxGeometry(Wd, 0.02, 0.2), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 0, D + 0.01, 0);
  for (let s = cfg.CHECK; s < L; s += cfg.CHECK) { add(new THREE.BoxGeometry(Wd, 0.02, 0.18), new THREE.MeshBasicMaterial({ color: '#2f8cff' }), 0, D + 0.012, -s); for (const sx of [-1, 1]) { add(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 6), M.steel, sx * (Wd / 2 + 0.1), D + 0.7, -s); add(new THREE.PlaneGeometry(0.6, 0.38), new THREE.MeshBasicMaterial({ color: '#2f8cff', side: THREE.DoubleSide }), sx * (Wd / 2 + 0.4), D + 1.2, -s); } }
  // finish gate with the crown
  const fz = -L;
  add(new THREE.PlaneGeometry(Wd, 0.6), new THREE.MeshBasicMaterial({ map: canvasTex(64, 16, (c) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { c.fillStyle = (i + j) % 2 ? '#111' : '#fff'; c.fillRect(i * 4, j * 4, 4, 4); } }) }), 0, D + 0.015, fz).rotation.x = -Math.PI / 2;
  for (const sx of [-1, 1]) { add(new THREE.BoxGeometry(0.5, 4.2, 0.5), M.steel2, sx * 2, D + 2.1 - 0.3, fz, true); for (let k = 0; k < 6; k++) add(new THREE.BoxGeometry(0.12, 0.3, 0.12), new THREE.MeshBasicMaterial({ color: '#ffe066' }), sx * 1.72, D + 0.6 + k * 0.55, fz); }
  add(new THREE.BoxGeometry(4.6, 0.9, 0.4), M.dark, 0, D + 3.9, fz);
  const fin = add(new THREE.PlaneGeometry(3.4, 0.8), new THREE.MeshBasicMaterial({ map: textTex('FINISH', '#fff'), transparent: true }), 0, D + 3.9, fz + 0.21);
  const fin2 = fin.clone(); fin2.position.z = fz - 0.21; fin2.rotation.y = Math.PI; g.add(fin2);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.45, 0.45, 5, 1, true), new THREE.MeshStandardMaterial({ color: '#ffcc22', metalness: 0.6, roughness: 0.3, side: THREE.DoubleSide })); crown.position.set(0, D + 4.75, fz); g.add(crown);
  // the crash mat underneath, quilted with target rings
  const matW = 2 * cfg.MAT_HALF;
  add(new THREE.BoxGeometry(matW, cfg.MAT_Y, L + 24), [M.railRed, M.railRed, new THREE.MeshLambertMaterial({ map: matTex }), M.railRed, M.railRed, M.railRed], 0, cfg.MAT_Y / 2, -L / 2);
  const tgt = new THREE.MeshBasicMaterial({ map: matTex, transparent: true, opacity: 0.9 });
  for (let s = 10; s < L; s += 20) { const p = new THREE.Mesh(new THREE.CircleGeometry(2.6, 28).rotateX(-Math.PI / 2), tgt); p.position.set(0, cfg.MAT_Y + 0.02, -s); g.add(p); }
  add(new THREE.BoxGeometry(400, 1, 400), lam('#3a2c52'), 0, -0.5, -L / 2); // dusk ground (top at y = 0)
  // cannon spots on the ground: a yellow pad with a ring in the colour of the side
  const n = platformCount(cfg), pad = new THREE.CylinderGeometry(1.3, 1.4, 0.12, 20), padM = lam('#ffc21a'), padIn = new THREE.CylinderGeometry(0.9, 0.9, 0.13, 20);
  for (let k = 0; k < n; k++) { const p = platform(cfg, k); add(pad, padM, p.x, 0.06, -p.s); add(padIn, M.steel2, p.x, 0.07, -p.s); }
  // floodlight towers and far hills
  for (const [x, s] of [[-14, -6], [14, L * 0.45], [-14, L * 0.8], [14, L + 6]]) {
    add(new THREE.BoxGeometry(0.5, 16, 0.5), M.steel2, x, 8, -s); add(new THREE.BoxGeometry(2.6, 1.2, 0.4), M.dark, x, 16.4, -s);
    for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(0.6, 0.6, 0.1), M.lamp, x - 0.8 + i * 0.8, 16.4, -s + (x < 0 ? 0.22 : -0.22) * (s > L / 2 ? -1 : 1));
  }
  const hill = lam('#4a2f63'), hill2 = lam('#3a2752');
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, r = 150 + (i % 3) * 25, hgt = 25 + ((i * 37) % 30); const m = new THREE.Mesh(new THREE.ConeGeometry(40 + (i % 4) * 8, hgt, 7), i % 2 ? hill : hill2); m.position.set(Math.cos(a) * r, hgt / 2 - 2, -L / 2 + Math.sin(a) * r); g.add(m); }
  bakeStatic(g); scene.add(g); world = { group: g };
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

// ---------- a cannon (yellow barrel, band in the gunner's colour) with its gunner standing behind ----------
function makeCannon(color, char, name, mine) {
  const g = new THREE.Group(), yaw = new THREE.Group(), pitch = new THREE.Group(); g.add(yaw); yaw.add(pitch); yaw.position.y = 0.55;
  const base = new THREE.Mesh(G.base, M.dark); base.position.y = 0.2; base.castShadow = !low(); g.add(base);
  const barrel = new THREE.Mesh(G.barrel, M.yellow); barrel.position.z = -0.55; barrel.castShadow = !low(); pitch.add(barrel);
  const mouth = new THREE.Mesh(G.mouth, M.dark); mouth.position.z = -1.55; pitch.add(mouth);
  const band = new THREE.Mesh(G.band, lam(color)); band.position.z = -0.1; pitch.add(band);
  const who = makePerson(char, color); who.group.position.set(0, -0.05, 1.05); yaw.add(who.group);
  const tag = nameTag(name, color); tag.position.set(0, 2.6, 0.6); tag.visible = !mine; g.add(tag);
  scene.add(g); return { group: g, yaw, pitch, who, recoil: 0 };
}

// ---------- match state ----------
let B = null, me = 0, view = null, players = [], acc = 0, last = 0, state = 'menu', msgT = 0, lastHud = 0;
const ballMeshes = new Map(), ringMeshes = new Map();
let aimRing = null, dots = [], camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), camInit = false, shake = 0;
const keys = new Set(), touch = { j: false }, stick = { on: false, id: null, x: 0, y: 0, cx: 0, cy: 0 };
let aim = { s: 0, x: 0, has: false }, fireReq = false, aimTouchId = null;

function setupPlayers() {
  const nb = Math.max(1, Math.min(5, +S.wbBots || 4)), mine = (+S.char || 0) % 8;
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
  audio.music(false); buildStrip(); hud(true); roundIntro();
}
// runner figure and cannons for the current round
function buildRound() {
  if (view) { scene.remove(view.runner.group); view.cannons.forEach((c) => scene.remove(c.group)); }
  const r = B.runner, rp = players[r.id], runner = makePerson(rp.char, rp.color), tag = nameTag(rp.name, rp.color);
  tag.position.set(0, 2.25, 0); tag.visible = r.id !== me; runner.group.add(tag); scene.add(runner.group);
  const cannons = new Map(); for (const c of B.cannons) cannons.set(c.id, makeCannon(players[c.id].color, players[c.id].char, players[c.id].name, c.id === me));
  view = { runner, cannons, tag };
  for (const m of ballMeshes.values()) scene.remove(m); ballMeshes.clear();
  for (const m of ringMeshes.values()) scene.remove(m); ringMeshes.clear();
  if (!aimRing) { aimRing = new THREE.Mesh(G.aim, M.aim); scene.add(aimRing); dots = Array.from({ length: 14 }, () => { const d = new THREE.Mesh(G.dot, M.dot); scene.add(d); return d; }); }
  const myC = B.cannons.find((c) => c.id === me); aim = { s: myC ? myC.aimS : 0, x: 0, has: false };
  camInit = false; $('touch').style.display = isTouch && r.id === me ? 'block' : 'none';
}
const iRun = () => B && B.runner.id === me;

function message(html, secs = 1.6) { const m = $('hMsg'); m.innerHTML = html; m.style.opacity = 1; msgT = secs; }
function roundIntro() {
  const r = B.runner, name = iRun() ? 'YOU' : esc(players[r.id].name);
  message(`ROUND ${B.round} / ${B.rounds}<small>${name} ${iRun() ? 'RUN' : 'RUNS'}!</small>`, B.cfg.INTRO);
  $('hHint').textContent = iRun() ? (isTouch ? 'Stick to walk or run · JUMP · dodge the orange rings' : 'W run · Shift+W walk · S back · A/D dodge · Space jump · watch the orange rings') : (isTouch ? 'Drag to aim, let go to fire' : 'Aim with the mouse · click to fire');
}
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ---------- input ----------
addEventListener('keydown', (e) => { if (state !== 'play') return; keys.add(e.code); if (e.code === 'Space') { e.preventDefault(); if (!iRun()) fireReq = true; } if (e.code === 'Escape') toMenu(); });
addEventListener('keyup', (e) => keys.delete(e.code));
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitP = new THREE.Vector3();
function aimAt(cx, cy) {
  if (!B || iRun()) return; plane.constant = -(B.cfg.DECK + B.cfg.BALL_R);
  ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  if (ray.ray.intersectPlane(plane, hitP)) { aim.s = -hitP.z; aim.x = hitP.x; aim.has = true; }
}
canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') aimAt(e.clientX, e.clientY); else if (e.pointerId === aimTouchId) aimAt(e.clientX, e.clientY - 70); });
canvas.addEventListener('pointerdown', (e) => {
  audio.unlock(); if (state !== 'play' || iRun()) return;
  if (e.pointerType === 'mouse') { aimAt(e.clientX, e.clientY); fireReq = true; } else { aimTouchId = e.pointerId; aimAt(e.clientX, e.clientY - 70); }
});
canvas.addEventListener('pointerup', (e) => { if (e.pointerId === aimTouchId) { aimTouchId = null; fireReq = true; } });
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
  const inp = { aim: aim.has ? [aim.s, aim.x] : [c.aimS, c.aimX] }; if (fireReq) inp.fire = true; return inp;
}

// ---------- sound for sim events ----------
function nearness(s, x) { const d = camera.position.distanceTo(W(s, x, B.cfg.DECK)); return Math.max(0, Math.min(1, 1.3 - d / 30)); }
function onEvents(ev) {
  for (const e of ev) {
    switch (e.type) {
      case 'count': audio.sfx('beep'); setTimeout(() => state === 'play' && B.phase === 'count' && audio.sfx('beep'), 1000); setTimeout(() => state === 'play' && B.phase === 'count' && audio.sfx('beep'), 2000); message('3', 1); setTimeout(() => B?.phase === 'count' && message('2', 1), 1000); setTimeout(() => B?.phase === 'count' && message('1', 1), 2000); break;
      case 'go': audio.sfx('whistle'); message('GO!', 0.8); break;
      case 'fire': { const c = B.cannons.find((q) => q.id === e.id); audio.sfx('fire', c ? nearness(c.s, c.x) : 0.5); const v = view.cannons.get(e.id); if (v) v.recoil = 1; break; }
      case 'bounce': audio.sfx('bounce', nearness(e.s, e.x), e.on === 'mat'); break;
      case 'hit': audio.sfx('hit'); shake = iRun() ? 0.5 : 0.15; if (e.by === me) message('HIT! +1', 0.7); else if (iRun()) message(`<small>${esc(players[e.by].name)} got you!</small>`, 0.8); break;
      case 'fall': audio.sfx('boing'); audio.sfx('ooh'); if (e.by === me) message('KNOCK-OFF! +3', 1.1); else if (iRun()) message('SPLAT!<small>back to the checkpoint</small>', 1.3); else if (e.by >= 0) message(`<small>${esc(players[e.by].name)} knocked them off!</small>`, 1.1); break;
      case 'jump': if (iRun()) audio.sfx('jump'); break;
      case 'hop': if (e.id === me) message('<small>cannon moving up…</small>', 1); audio.sfx('hop', 0.6); break;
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
const flightT = (cfg, d) => Math.max(cfg.FLIGHT[0], Math.min(cfg.FLIGHT[1], cfg.FLIGHT[0] + (d - 4) * 0.03)); // same as launch() in shared/bridge.js
function draw(dt) {
  const cfg = B.cfg, r = B.runner, rv = view.runner;
  // runner
  const falling = r.fall > 0;
  rv.group.position.copy(W(r.s, r.x, r.y));
  rv.group.rotation.set(falling ? (cfg.FALL_TIME - r.fall) * 5 : 0, 0, falling ? Math.sign(r.x) * -0.8 : 0);
  animPerson(rv, dt, { speed: falling ? 0 : Math.abs(r.vs), air: r.air || falling, lean: -r.kx * 0.12 - r.steer * 0.12 });
  rv.blob.visible = !r.air && !falling; rv.group.visible = !(r.grace > 0 && Math.floor(r.grace * 10) % 2 === 1);
  // cannons: follow the platform hop, swing toward the aim, recoil after a shot
  for (const c of B.cannons) {
    const v = view.cannons.get(c.id); if (!v) continue;
    v.group.position.set(c.x, 0.12 + (c.move > 0 ? Math.abs(Math.sin(Math.PI * 3 * (1 - c.move / cfg.MOVE_TIME))) * 0.25 : 0), -c.s);
    const m = muzzle(cfg, c), dx = c.aimX - m.x, ds = c.aimS - m.s, yaw = Math.atan2(-dx, ds);
    v.yaw.rotation.y += (yaw - v.yaw.rotation.y) * Math.min(1, dt * 10);
    const hd = Math.hypot(dx, ds), T = flightT(cfg, hd); v.pitch.rotation.x = Math.atan2((cfg.DECK + cfg.BALL_R - m.y + 0.5 * cfg.BALL_GRAV * T * T) / T, hd / T); v.recoil = Math.max(0, v.recoil - dt * 4); v.pitch.position.z = v.recoil * 0.35;
    animPerson(v.who, dt, { speed: 0, idle: true });
  }
  // balls and their landing rings
  const live = new Set();
  for (const b of B.balls) {
    live.add(b.n); let m = ballMeshes.get(b.n);
    if (!m) { m = new THREE.Mesh(low() ? G.ballLow : G.ball, M.ball); m.castShadow = !low(); scene.add(m); ballMeshes.set(b.n, m); }
    m.position.copy(W(b.s, b.x, b.y)); m.rotation.x -= dt * b.vs * 3; m.rotation.z -= dt * b.vx * 3;
    const L = b.hit ? null : landing(cfg, b); let ring = ringMeshes.get(b.n);
    if (L) {
      if (!ring) { ring = new THREE.Mesh(G.ring, M.ring); scene.add(ring); ringMeshes.set(b.n, ring); }
      ring.visible = true; ring.position.copy(W(L.s, L.x, cfg.DECK + 0.03)); const k = Math.max(0.6, Math.min(1.6, 0.6 + L.t)); ring.scale.setScalar(k);
    } else if (ring) ring.visible = false;
  }
  for (const [n, m] of ballMeshes) if (!live.has(n)) { scene.remove(m); ballMeshes.delete(n); }
  for (const [n, m] of ringMeshes) if (!live.has(n)) { scene.remove(m); ringMeshes.delete(n); }
  // my aim ring and the arc preview
  const myC = B.cannons.find((c) => c.id === me), showAim = !!myC && B.phase !== 'end' && myC.move <= 0;
  aimRing.visible = showAim; dots.forEach((d) => (d.visible = showAim));
  if (showAim) {
    aimRing.position.copy(W(myC.aimS, myC.aimX, cfg.DECK + 0.04)); aimRing.material.opacity = myC.reload > 0 ? 0.4 : 0.95;
    const m = muzzle(cfg, myC), T = flightT(cfg, Math.hypot(myC.aimS - m.s, myC.aimX - m.x));
    const vy = (cfg.DECK + cfg.BALL_R - m.y + 0.5 * cfg.BALL_GRAV * T * T) / T;
    dots.forEach((dd, i) => { const t = (T * (i + 1)) / (dots.length + 1); dd.position.copy(W(m.s + (myC.aimS - m.s) * t / T, m.x + (myC.aimX - m.x) * t / T, m.y + vy * t - 0.5 * cfg.BALL_GRAV * t * t)); });
  }
  // camera
  let want, look;
  if (iRun()) {
    const base = falling ? W(r.cp, 0, cfg.DECK) : W(r.s, r.x * 0.5, cfg.DECK);
    want = base.clone().add(new THREE.Vector3(0, 3.1, 5.4)); look = base.clone().add(new THREE.Vector3(0, 0.6, -7));
  } else if (myC) {
    const side = Math.sign(myC.x), cpos = W(myC.s, myC.x, 0);
    const target = W(falling ? r.cp : r.s, 0, cfg.DECK), portrait = innerHeight > innerWidth;
    want = cpos.clone().add(new THREE.Vector3(side * (portrait ? 7 : 5.5), portrait ? 8 : 6.6, 0)).add(tmpV.copy(cpos).sub(target).setY(0).normalize().multiplyScalar(portrait ? 6.5 : 5.5));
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
  rl.style.display = myC && B.phase === 'play' ? 'block' : 'none'; if (myC) rl.firstChild.style.width = `${Math.round((1 - Math.max(0, myC.reload) / cfg.RELOAD) * 100)}%`;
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
  state = 'menu'; $('hud').style.display = 'none'; $('res').style.display = 'none'; $('quit').style.display = 'none'; $('touch').style.display = 'none'; $('menu').style.display = 'flex';
  audio.music(true);
}
$('rAgain').onclick = () => { audio.unlock(); startMatch(); };
$('rMenu').onclick = () => { audio.unlock(); toMenu(); };
$('quit').onclick = () => toMenu();

// ---------- menu ----------
function seg(id, opts, key, labels) {
  const el = $(id), render = () => el.replaceChildren(...opts.map((o, i) => { const b = document.createElement('button'); b.textContent = labels ? labels[i] : o; b.className = String(S[key]) === String(o) ? 'on' : ''; b.onclick = () => { audio.unlock(); audio.sfx('click'); save({ [key]: o }); render(); if (key === 'quality') applyQuality(); }; return b; }));
  render();
}
function menu() {
  $('mName').value = (() => { try { return JSON.parse(localStorage.getItem('gk-profile') || '{}').name || ''; } catch (e) { return ''; } })();
  $('mName').addEventListener('input', (e) => { try { const p = JSON.parse(localStorage.getItem('gk-profile') || '{}'); p.name = e.target.value.slice(0, 12); localStorage.setItem('gk-profile', JSON.stringify(p)); } catch (err) {} });
  seg('mRider', CHAR_NAMES.map((_, i) => String(i)), 'char', CHAR_NAMES);
  seg('mBots', [1, 2, 3, 4, 5], 'wbBots'); seg('mDiff', ['easy', 'normal', 'hard'], 'wbDiff', ['Easy', 'Normal', 'Hard']);
  seg('mLen', ['short', 'long'], 'wbLen', ['Short 60 m', 'Long 100 m']); seg('mQual', ['low', 'high'], 'quality', ['Low (phones)', 'High']);
  $('mPlay').onclick = () => { audio.unlock(); startMatch(); };
  document.addEventListener('pointerdown', () => { audio.unlock(); if (state === 'menu') audio.music(true); }, { once: true });
}

// a menu backdrop: the empty bridge from the side
function menuCamera(t) { const L = 60, D = 6; camera.position.set(-16 + Math.sin(t * 0.05) * 3, D + 5, -L * 0.15); camera.lookAt(0, D, -L * 0.55); }

// ---------- main loop ----------
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
  if (state === 'menu') { menuCamera(now / 1000); renderer.render(scene, camera); return; }
  if (state === 'play' && B) {
    acc += dt;
    while (acc >= H) {
      const inputs = new Map(), inp = myInput(); if (inp) inputs.set(me, inp); fireReq = false;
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
  await loadModels().catch(() => false);
  buildWorld(createBridge({ players: [{}, {}], seed: 1 }).cfg);
  globalThis.__bbbInfo = () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles });
  $('load').style.display = 'none'; last = performance.now(); requestAnimationFrame(frame);
})();
