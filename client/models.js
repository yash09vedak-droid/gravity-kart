// Blender-made kart and bumper car (public/models/*.glb). The riders are Blob Buddies now (bridge-models.js); riders.glb is gone. Everything here is optional: if a file fails to load, game.js keeps using the built-in procedural kart.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const CHAR_NAMES = ['Rex', 'Mochi', 'Zippy', 'Koa', 'Blaze', 'Pixie', 'Finn', 'Pom'];
let kartSrc = null, bumperSrc = null;
// Blender numbers repeated names (Upper, Upper001, ...), so look nodes up by prefix
const byPrefix = (root, prefix) => { let f = null; root.traverse((o) => { if (!f && o !== root && o.name.startsWith(prefix) && !o.isMesh) f = o; }); return f; };
const meshByPrefix = (root, prefix) => { let f = null; root.traverse((o) => { if (!f && o.isMesh && o.name.startsWith(prefix)) f = o; }); return f; };
export const modelsReady = () => !!kartSrc;

export async function loadModels(base = import.meta.env?.BASE_URL || '/') {
  new GLTFLoader().loadAsync(`${base}models/bumper.glb`).then((g) => { if (g.scene.getObjectByName('BumpRoot')) bumperSrc = g.scene; }).catch(() => {}); // the Bumpy Karts car; optional
  try {
    const L = new GLTFLoader();
    const emb = globalThis.__GK_MODELS; // the phone test page embeds the files as base64 (its host cannot serve .glb)
    const buf = (n) => { const b = atob(emb[n]), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
    const k = await (emb ? L.parseAsync(buf('kart'), '') : L.loadAsync(`${base}models/kart.glb`));
    if (!['Bar', 'Lever', 'Body'].every((n) => k.scene.getObjectByName(n))) throw new Error('model nodes missing');
    kartSrc = k.scene; return true;
  } catch (e) { console.warn('3D models unavailable, using the built-in kart', e); kartSrc = null; return false; }
}

// Paint is re-coloured per racer; the rest is shared. Low quality swaps every material for a cheap matte one.
const cache = new Map();
function material(src, paint, low) {
  const isPaint = src.name === 'Paint', isDeep = src.name === 'PaintDark', key = `${src.uuid}|${isPaint || isDeep ? paint : ''}|${low ? 1 : 0}`;
  let m = cache.get(key); if (m) return m;
  const col = isPaint ? new THREE.Color(paint) : isDeep ? new THREE.Color(paint).offsetHSL(0, 0.1, -0.22) : null; // PaintDark: a deeper shade (the bumper ring)
  if (low) {
    m = new THREE.MeshLambertMaterial({ color: col || src.color, vertexColors: !!src.vertexColors });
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

// Returns { parts: [kart children], bar, lever } for one racer, without a rider. The caller adds `parts` to its own group.
export function buildKartModel(charIdx, paint, low) {
  const kart = kartSrc.clone(true); skin(kart, paint, low);
  return { parts: [...kart.children], bar: kart.getObjectByName('Bar'), lever: kart.getObjectByName('Lever') };
}

// The Bumpy Karts bumper car (Blender): Paint re-coloured per racer; Cap is the spark on the pole; Seat is where the rider sits. null until loaded.
export function buildBumperModel(paint, low) {
  if (!bumperSrc) return null;
  const root = bumperSrc.getObjectByName('BumpRoot').clone(true); skin(root, paint, low);
  return { group: root, cap: meshByPrefix(root, 'Cap'), seat: byPrefix(root, 'Seat') || root.getObjectByName('Seat') };
}
