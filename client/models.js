// Blender-made kart and riders (public/models/*.glb). Everything here is optional: if a file fails to load, game.js keeps using the built-in procedural kart.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const CHAR_NAMES = ['Rex', 'Mochi', 'Zippy', 'Koa', 'Blaze', 'Pixie', 'Finn', 'Pom'];
let kartSrc = null, ridersSrc = null, bumperSrc = null;
// Blender numbers repeated names (Upper, Upper001, ...), so look nodes up by prefix
const byPrefix = (root, prefix) => { let f = null; root.traverse((o) => { if (!f && o !== root && o.name.startsWith(prefix) && !o.isMesh) f = o; }); return f; };
const meshByPrefix = (root, prefix) => { let f = null; root.traverse((o) => { if (!f && o.isMesh && o.name.startsWith(prefix)) f = o; }); return f; };
export const modelsReady = () => !!(kartSrc && ridersSrc);

export async function loadModels(base = import.meta.env?.BASE_URL || '/') {
  new GLTFLoader().loadAsync(`${base}models/bumper.glb`).then((g) => { if (g.scene.getObjectByName('BumpRoot')) bumperSrc = g.scene; }).catch(() => {}); // the Bumpy Karts car; optional
  try {
    const L = new GLTFLoader();
    const emb = globalThis.__GK_MODELS; // the phone test page embeds the files as base64 (its host cannot serve .glb)
    const buf = (n) => { const b = atob(emb[n]), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
    const [k, r] = await Promise.all(['kart', 'riders'].map((n) => (emb ? L.parseAsync(buf(n), '') : L.loadAsync(`${base}models/${n}.glb`))));
    const need = (root, names) => names.every((n) => root.getObjectByName(n));
    if (!need(k.scene, ['Bar', 'Lever', 'Body']) || !CHAR_NAMES.every((_, i) => need(r.scene, [`Rider${i}`]) && byPrefix(r.scene.getObjectByName(`Rider${i}`), 'Upper'))) throw new Error('model nodes missing');
    kartSrc = k.scene; ridersSrc = r.scene; return true;
  } catch (e) { console.warn('3D models unavailable, using the built-in kart', e); kartSrc = ridersSrc = null; return false; }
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

// Returns { parts: [kart children], upper, bar, lever, pupils } for one racer. The caller adds `parts` and `upper` to its own group.
export function buildKartModel(charIdx, paint, low) {
  const kart = kartSrc.clone(true), rider = ridersSrc.getObjectByName(`Rider${((charIdx % 8) + 8) % 8}`).clone(true);
  skin(kart, paint, low); skin(rider, paint, low);
  const upper = byPrefix(rider, 'Upper'); upper.removeFromParent();
  const bar = kart.getObjectByName('Bar'), lever = kart.getObjectByName('Lever'), pm = meshByPrefix(upper, 'Pupils');
  pm.userData.bx = pm.position.x;
  return { parts: [...kart.children], upper, bar, lever, pupils: [pm] };
}

// The Bumpy Karts bumper car (Blender): Paint re-coloured per racer; Cap is the spark on the pole; Seat is where the rider sits. null until loaded.
export function buildBumperModel(paint, low) {
  if (!bumperSrc) return null;
  const root = bumperSrc.getObjectByName('BumpRoot').clone(true); skin(root, paint, low);
  return { group: root, cap: meshByPrefix(root, 'Cap'), seat: byPrefix(root, 'Seat') || root.getObjectByName('Seat') };
}
