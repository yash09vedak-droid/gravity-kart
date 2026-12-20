// Blender-made kart and bumper car (public/models/*.glb). The riders are Blob Buddies now (bridge-models.js); riders.glb is gone. Everything here is optional: if a file fails to load, game.js keeps using the built-in procedural kart.
import { GAME } from './which-game.js';
import * as THREE from 'three';
import { CHARACTERS, CHAR_BASE } from '../shared/protocol.js'; // v1.68.0
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const CHAR_NAMES = ['Cap', 'Beanie', 'Crown', 'Propeller', 'Bunny', 'Curly wig', 'Pigtails', 'Afro'];
// v1.68.0: every look a player can pick: the 8 classic head items, then the 10 characters (value CHAR_BASE + i, picture chars/<id>.png)
export const LOOKS = [...CHAR_NAMES.map((name, v) => ({ v, name })), ...CHARACTERS.map(([id, name], i) => ({ v: CHAR_BASE + i, name, img: `${import.meta.env?.BASE_URL || '/'}chars/${id}.png` }))]; // v1.57: the mascot's head items (same list as HAT_NAMES in bridge-models.js)
let kartSrc = null, bumperSrc = null;
const garageSrc = new Map(), garageLoad = new Map(); // v1.67: the Garage karts (kart-<id>.glb), loaded once, in the background
// Blender numbers repeated names (Upper, Upper001, ...), so look nodes up by prefix
const byPrefix = (root, prefix) => { let f = null; root.traverse((o) => { if (!f && o !== root && o.name.startsWith(prefix) && !o.isMesh) f = o; }); return f; };
const meshByPrefix = (root, prefix) => { let f = null; root.traverse((o) => { if (!f && o.isMesh && o.name.startsWith(prefix)) f = o; }); return f; };
export const modelsReady = () => !!kartSrc;

export async function loadModels(base = import.meta.env?.BASE_URL || '/') {
  if (GAME !== 'gravity') new GLTFLoader().loadAsync(`${base}models/bumper.glb`).then((g) => { if (g.scene.getObjectByName('BumpRoot')) bumperSrc = g.scene; }).catch(() => {}); // the Bumpy Karts car; optional
  try {
    const L = new GLTFLoader();
    const emb = globalThis.__GK_MODELS; // the phone test page embeds the files as base64 (its host cannot serve .glb)
    const buf = (n) => { const b = atob(emb[n]), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
    const k = await (emb ? L.parseAsync(buf('kart'), '') : L.loadAsync(`${base}models/kart.glb`));
    if (!['Bar', 'Lever', 'Body'].every((n) => k.scene.getObjectByName(n))) throw new Error('model nodes missing');
    stripLegs(k.scene); kartSrc = k.scene; return true;
  } catch (e) { console.warn('3D models unavailable, using the built-in kart', e); kartSrc = null; return false; }
}

// v1.50: the Blender kart came with a pair of black legs and white boots moulded into it. The rider (Blob Buddy) has its own, so they only
// got in the way (in the rider's own view they were two huge black tubes). They are separate pieces inside the 'Dark' and 'White' meshes:
// find each connected piece by its triangles and drop the ones that are legs. Pure geometry work, tested in tests/kart-legs.mjs.
export function legPieces(pos, index) {
  const par = new Int32Array(pos.count).map((_, i) => i), find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  for (let t = 0; t < index.count; t += 3) { const a = find(index.getX(t)); for (const o of [1, 2]) { const b = find(index.getX(t + o)); if (b !== a) par[b] = a; } }
  const box = new Map();
  for (let v = 0; v < pos.count; v++) {
    const r = find(v); let b = box.get(r); if (!b) box.set(r, b = { n: 0, ymin: 1e9, ymax: -1e9, zmin: 1e9, zmax: -1e9 });
    b.n++; b.ymin = Math.min(b.ymin, pos.getY(v)); b.ymax = Math.max(b.ymax, pos.getY(v)); b.zmin = Math.min(b.zmin, pos.getZ(v)); b.zmax = Math.max(b.zmax, pos.getZ(v));
  }
  const isLeg = (name, b) => name.startsWith('Dark') ? b.zmax <= 0.47 && b.ymax >= 0.7 : name.startsWith('White') ? b.zmax < -0.4 && b.ymax < 0.6 && b.n < 20 : false; // thighs, knees and shins rise to 0.7 m; the seat, wing and pelvis do not
  return { find, drop: (name) => new Set([...box].filter(([, b]) => isLeg(name, b)).map(([r]) => r)) };
}
function stripLegs(root) {
  root.traverse((o) => {
    if (!o.isMesh || !(o.name.startsWith('Dark') || o.name.startsWith('White')) || !o.geometry.index) return;
    const g = o.geometry, { find, drop } = legPieces(g.attributes.position, g.index), gone = drop(o.name); if (!gone.size) return;
    const keep = []; for (let t = 0; t < g.index.count; t += 3) if (!gone.has(find(g.index.getX(t)))) keep.push(g.index.getX(t), g.index.getX(t + 1), g.index.getX(t + 2));
    g.setIndex(keep);
  });
}

// Paint is re-coloured per racer; the rest is shared. Low quality swaps every material for a cheap matte one.
const cache = new Map();
function material(src, paint, low) {
  const isPaint = src.name === 'Paint', isDeep = src.name === 'PaintDark', key = `${src.uuid}|${isPaint || isDeep ? paint : ''}|${low ? 1 : 0}`;
  let m = cache.get(key); if (m) return m;
  const col = isPaint ? new THREE.Color(paint) : isDeep ? new THREE.Color(paint).offsetHSL(0, 0.1, -0.22) : null; // PaintDark: a deeper shade (the bumper ring)
  if (low) {
    m = new THREE.MeshLambertMaterial({ color: col || src.color, vertexColors: !!src.vertexColors, emissive: src.emissive || 0x000000, emissiveIntensity: src.emissiveIntensity ?? 1 }); // v1.67.2: glows (lamps, neon) still glow on Low
  } else {
    m = src.clone(); if (col) { m.color.copy(col); if (isPaint && m.isMeshStandardMaterial) m.roughness = Math.min(m.roughness, 0.28); }
  }
  cache.set(key, m); return m;
}
function skin(root, paint, low) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const src = o.userData.srcMat || (o.userData.srcMat = o.material);
    o.material = material(src, paint, low); o.castShadow = true; o.receiveShadow = false;
  });
}

// v1.67: load a Garage kart (once). Resolves true when it is ready; until then buildKartModel falls back to the toy kart.
export function loadKart(id, base = import.meta.env?.BASE_URL || '/') {
  if (!id || id === 'toy') return Promise.resolve(true);
  if (!garageLoad.has(id)) garageLoad.set(id, new GLTFLoader().loadAsync(`${base}models/kart-${id}.glb`).then((g) => {
    if (!['Bar', 'Lever', 'Body'].every((n) => g.scene.getObjectByName(n))) throw new Error('model nodes missing');
    garageSrc.set(id, g.scene); return true;
  }).catch((e) => { console.warn('kart model unavailable', id, e); garageLoad.delete(id); return false; }));
  return garageLoad.get(id);
}
export const kartLoaded = (id) => !id || id === 'toy' || garageSrc.has(id);

// Returns { parts: [kart children], bar, lever } for one racer, without a rider. The caller adds `parts` to its own group.
// kartId: a Garage kart (v1.67); the toy kart if it is not loaded (yet).
const WHEEL_NAMES = ['WheelFL', 'WheelFR', 'WheelRL', 'WheelRR'], wheelR = new WeakMap(); // v1.67.5: wheel radius per model, measured once
export function buildKartModel(charIdx, paint, low, kartId = 'toy') {
  const src = garageSrc.get(kartId) || kartSrc, kart = src.clone(true); skin(kart, paint, low);
  if (!wheelR.has(src)) { const w = src.getObjectByName('WheelRL'); let R = 0.24; if (w) { src.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(w); R = Math.max(0.1, (b.max.y - b.min.y) / 2); } wheelR.set(src, R); }
  const wheels = WHEEL_NAMES.map((n) => kart.getObjectByName(n)).filter(Boolean), steers = ['SteerL', 'SteerR'].map((n) => kart.getObjectByName(n)).filter(Boolean), tilts = ['TiltL', 'TiltR'].map((n) => kart.getObjectByName(n)).filter(Boolean);
  return { parts: [...kart.children], bar: kart.getObjectByName('Bar'), lever: kart.getObjectByName('Lever'), wheels, steers, tilts, wheelR: wheelR.get(src) }; // v1.67.5: wheels spin, front ones steer
}

// The Bumpy Karts bumper car (Blender): Paint re-coloured per racer; Cap is the spark on the pole; Seat is where the rider sits. null until loaded.
export function buildBumperModel(paint, low) {
  if (!bumperSrc) return null;
  const root = bumperSrc.getObjectByName('BumpRoot').clone(true); skin(root, paint, low);
  return { group: root, cap: meshByPrefix(root, 'Cap'), seat: byPrefix(root, 'Seat') || root.getObjectByName('Seat') };
}
