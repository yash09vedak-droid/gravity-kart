// Bridge Basket Blast models from Blender (art/bbb_buddy.py, art/bbb_props.py):
//   models/buddy.glb      the Blob Buddy (one body, 8 party hats + a racing helmet)
//   models/bbb-props.glb  BridgeSeg, FinishGate, Tower, PoolEdge, Slingshot, LifeRing, Tent, BannerTower, Tree, Pine, Flag
// To keep phones fast, each moving part is baked into ONE mesh with vertex colours (one draw call per part),
// and props that repeat (bridge segments, pool walkway, trees, tents, towers) are drawn as instanced meshes.
import * as THREE from 'three';
import { CHARACTERS, CHAR_BASE, isCharacter } from '../shared/protocol.js'; // v1.68.0
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const HAT_NAMES = ['Cap', 'Beanie', 'Crown', 'Propeller', 'Bunny', 'Curly wig', 'Pigtails', 'Afro']; // v1.57: head items for the Chaos Club mascot (Propeller = the full mascot look)
let buddySrc = null, props = null;

export async function loadBridgeModels(base = `${import.meta.env?.BASE_URL || '/'}models/`) {
  const L = new GLTFLoader();
  const [b, p] = await Promise.all([L.loadAsync(base + 'buddy.glb'), L.loadAsync(base + 'bbb-props.glb')]);
  buddySrc = b.scene.getObjectByName('Buddy'); props = p.scene;
  buddySrc.updateMatrixWorld(true); props.updateMatrixWorld(true);
  return true;
}
export async function loadBuddy(base = `${import.meta.env?.BASE_URL || '/'}models/`) { // just the Buddy (Bumpy Karts needs no bridge props)
  if (buddySrc) return true;
  buddySrc = (await new GLTFLoader().loadAsync(base + 'buddy.glb')).scene.getObjectByName('Buddy'); buddySrc.updateMatrixWorld(true); return true;
}
export const buddyReady = () => !!buddySrc;
// ---------- v1.68.0: playable characters (char-<id>.glb: CharHead, CharBody, CharArmL/R, CharLegL/R) ----------
// Each is a small file loaded in the background once the base mascot is in; until a character has loaded, its wearer shows the
// classic mascot. onCharLoaded(fn) lets a screen rebuild who it shows when one arrives.
const charSrc = new Map(), charWait = new Map(), charCbs = [];
const BASE_OUTFIT = /^(Shirt|Collar|Necklace|Backpack|Strap|Sleeve|SleeveFlower|Shoe|Stripe|Sole|Sock)/;
const ATTACH = { CharHead: 'HatAnchor', CharBody: 'Body', CharArmL: 'ArmL', CharArmR: 'ArmR', CharLegL: 'LegL', CharLegR: 'LegR' };
export const charLoaded = (c) => !isCharacter(c) || charSrc.has(CHARACTERS[c - CHAR_BASE][0]);
export function onCharLoaded(fn) { charCbs.push(fn); }
export function loadChar(c, base = `${import.meta.env?.BASE_URL || '/'}models/`) {
  if (!isCharacter(c)) return Promise.resolve(true);
  const id = CHARACTERS[c - CHAR_BASE][0]; if (charSrc.has(id)) return Promise.resolve(true);
  if (!charWait.has(id)) charWait.set(id, new GLTFLoader().loadAsync(`${base}char-${id}.glb`).then((g) => { charSrc.set(id, g.scene); bakedBuddies.clear(); for (const f of charCbs) { try { f(c); } catch { /* a screen's redraw failed: it shows the classic look */ } } return true; }).catch(() => false));
  return charWait.get(id);
}
export function loadAllChars(first = null) { // the player's own first, then the rest one after another (no burst on a slow phone line)
  const order = [first, ...CHARACTERS.map((_, i) => CHAR_BASE + i)].filter((c, i, a) => isCharacter(c) && a.indexOf(c) === i);
  return order.reduce((p, c) => p.then(() => loadChar(c)), Promise.resolve());
}
function withCharacter(c, fn) { // dress the base mascot as character c for one bake, then undo it
  const id = CHARACTERS[c - CHAR_BASE][0], src = charSrc.get(id), hidden = [], added = [];
  buddySrc.traverse((o) => { if (o.visible && BASE_OUTFIT.test(o.name)) { o.visible = false; hidden.push(o); } });
  for (const [g, at] of Object.entries(ATTACH)) { const part = src.getObjectByName(g), host = buddySrc.getObjectByName(at); if (part && host) { const cl = part.clone(true); cl.position.set(0, 0, 0); cl.quaternion.identity(); cl.scale.set(1, 1, 1); host.add(cl); added.push(cl); } }
  buddySrc.updateMatrixWorld(true);
  try { return fn(); } finally { for (const a of added) a.removeFromParent(); for (const h of hidden) h.visible = true; buddySrc.updateMatrixWorld(true); }
}
export async function loadProps(base = `${import.meta.env?.BASE_URL || '/'}models/`) { // just the bridge props (the home screen uses them)
  if (props) return true;
  props = (await new GLTFLoader().loadAsync(base + 'bbb-props.glb')).scene; props.updateMatrixWorld(true); return true;
}
export const propsReady = () => !!props;
export const bridgeModelsReady = () => !!(buddySrc && props);

// ---------- baking ----------
const tmpC = new THREE.Color();
// Merge every mesh under `node` (stopping at child pivots listed in `stop`) into one geometry in node space,
// colouring vertices by material. `paint` replaces the colour of materials named in `recolor`.
function bake(node, stop, recolor = {}) {
  const inv = new THREE.Matrix4().copy(node.matrixWorld).invert(), solid = [], glow = [];
  const visit = (o) => {
    if (o !== node && stop.has(o)) return;
    if (!o.visible) return; // hidden hats are left out
    if (o.isMesh && o.visible) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const g0 = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      const g = new THREE.BufferGeometry(); g.setAttribute('position', g0.getAttribute('position')); if (g0.getAttribute('normal')) g.setAttribute('normal', g0.getAttribute('normal')); else g.computeVertexNormals();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      const m = mats[0], col = recolor[m.name] ? tmpC.set(recolor[m.name]) : tmpC.copy(m.color), n = g.getAttribute('position').count;
      const ca = new Float32Array(n * 3); for (let i = 0; i < n; i++) { ca[i * 3] = col.r; ca[i * 3 + 1] = col.g; ca[i * 3 + 2] = col.b; }
      g.setAttribute('color', new THREE.BufferAttribute(ca, 3));
      const isGlow = m.emissive && m.emissive.r + m.emissive.g + m.emissive.b > 0.3 && !recolor[m.name];
      (isGlow ? glow : solid).push(g); g0.dispose();
    }
    for (const c of o.children) visit(c);
  };
  visit(node);
  return { solid: solid.length ? mergeGeometries(solid) : null, glow: glow.length ? mergeGeometries(glow) : null };
}
const MAT = {};
function mats(low) {
  const k = low ? 'low' : 'high';
  if (!MAT[k]) MAT[k] = {
    solid: low ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  };
  return MAT[k];
}
function meshesFor(baked, low, shadow) {
  const out = [], m = mats(low);
  if (baked.solid) { const s = new THREE.Mesh(baked.solid, m.solid); s.castShadow = shadow; s.receiveShadow = shadow; out.push(s); }
  if (baked.glow) out.push(new THREE.Mesh(baked.glow, m.glow));
  return out;
}
// Build a light copy of a hierarchy: an empty Group per kept pivot (same local transform), carrying its baked mesh.
function rebuild(src, keep, recolor, low, shadow) {
  const stop = new Set(keep.map((n) => src.getObjectByName(n)).filter(Boolean)), map = {};
  const make = (node) => {
    const g = new THREE.Group(); g.name = node.name; g.position.copy(node.position); g.quaternion.copy(node.quaternion); g.scale.copy(node.scale);
    for (const m of meshesFor(bake(node, stop, recolor), low, shadow)) g.add(m);
    map[node.name] = g;
    // kept pivots below this node (not below another kept pivot) become children
    const kids = []; const find = (o) => { for (const c of o.children) { if (stop.has(c)) kids.push(c); else find(c); } }; find(node);
    for (const k of kids) { const kg = make(k); if (k.parent !== node) { /* keep its transform relative to node */ const rel = new THREE.Matrix4().multiplyMatrices(new THREE.Matrix4().copy(node.matrixWorld).invert(), k.matrixWorld); rel.decompose(kg.position, kg.quaternion, kg.scale); } g.add(kg); }
    return g;
  };
  return { root: make(src), parts: map };
}

// ---------- the Blob Buddy ----------
const BUDDY_KEEP = ['Body', 'EyeL', 'EyeR', 'ArmL', 'ArmR', 'LegL', 'LegR', 'HatAnchor', 'Prop'];
const bakedBuddies = new Map(); // colour|hat|quality -> geometry set (shared by everyone with the same look)
export function makeBuddy(color, hat = 0, low = false, shadow = true) {
  const chr = isCharacter(hat) && charLoaded(hat) ? hat : null; // v1.68.0: a playable character (10-19), once its file is in
  if (isCharacter(hat)) { loadChar(hat); hat = chr === null ? 3 : -1; } // not loaded yet: the classic mascot meanwhile
  else hat = ((hat % 9) + 9) % 9; // 0-7 party hats, 8 = racing helmet
  for (let i = 0; i < 9; i++) { const h = buddySrc.getObjectByName('Hat' + i); if (h) h.visible = i === hat; }
  const r = chr === null ? rebuild(buddySrc, BUDDY_KEEP, { Paint: color }, low, shadow) : withCharacter(chr, () => rebuild(buddySrc, BUDDY_KEEP, { Paint: color }, low, shadow));
  for (let i = 0; i < 9; i++) { const h = buddySrc.getObjectByName('Hat' + i); if (h) h.visible = true; }
  const P = r.parts;
  if (P.Prop && hat !== 3) { P.Prop.removeFromParent(); P.Prop = null; } // v1.67.5: the spinning propeller is kept apart so it can turn; only the Propeller head item has it
  return { root: r.root, body: P.Body, eyes: [P.EyeL, P.EyeR], arms: [P.ArmL, P.ArmR], legs: [P.LegL, P.LegR], prop: P.Prop || null, hat: P.HatAnchor,
    rest: { bodyY: P.Body.position.y, arms: [P.ArmL.rotation.clone(), P.ArmR.rotation.clone()], eyes: [P.EyeL.position.clone(), P.EyeR.position.clone()] } };
}
export function disposeBuddy(b) { b.root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); }

// ---------- props ----------
const propCache = {};
function bakedProp(name, keep = [], recolor = {}, low = false) {
  const src = props.getObjectByName(name); return rebuild(src, keep, recolor, low, !low);
}
// a slingshot whose grip band matches the shooter; TipL / TipR are where the rubber band is tied
export function makeSling(color, low) {
  const r = bakedProp('Slingshot', ['TipL', 'TipR'], { Band: color }, low);
  return { root: r.root, tips: [r.parts.TipL, r.parts.TipR] };
}
export function makeProp(name, low) { return bakedProp(name, [], {}, low).root; }
// many copies of one prop as instanced meshes (one draw call per material for all copies)
export function instanceProp(name, matrices, low) {
  const key = name + (low ? ':low' : ':high'); propCache[key] ||= bake(props.getObjectByName(name), new Set(), {});
  const g = new THREE.Group(), m = mats(low), b = propCache[key];
  for (const [geo, mat, sh] of [[b.solid, m.solid, !low], [b.glow, m.glow, false]]) {
    if (!geo) continue;
    const im = new THREE.InstancedMesh(geo, mat, matrices.length); im.castShadow = sh; im.receiveShadow = sh;
    matrices.forEach((mx, i) => im.setMatrixAt(i, mx)); im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); g.add(im);
  }
  return g;
}
