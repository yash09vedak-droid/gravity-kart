import * as THREE from 'three';
import { HALF_W, FINISH_PAD, FALL_TIME, TUNE_DEFAULT, trackFor, sample, worldPos, createRace, stepRace, standings } from '../shared/core.js';
import { COLORS } from '../shared/protocol.js';
import { TRACKS } from '../shared/tracks.js';
import { initLobby } from './lobby.js';

try { await Promise.race([Promise.all([document.fonts.load('400 56px Bungee'), document.fonts.load('700 36px Barlow')]), new Promise((r) => setTimeout(r, 2500))]); } catch (e) {}
const $ = (id) => document.getElementById(id);
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const DEF = { track: 0, view: 'chase', quality: isTouch ? 'low' : 'high', assist: isTouch ? 'on' : 'off', others: 'ahead', tune: { ...TUNE_DEFAULT } };
let S = DEF;
try { const j = JSON.parse(localStorage.getItem('gk-settings') || 'null'); if (j) S = { ...DEF, ...j, tune: { ...TUNE_DEFAULT, ...(j.tune || {}) } }; } catch (e) {}
const save = () => { try { localStorage.setItem('gk-settings', JSON.stringify(S)); } catch (e) {} };

let tr = trackFor(Number(S.track) || 0);
const UP = new THREE.Vector3(0, 1, 0);
const O = {};

// ---------- renderer & scene ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const SKY = new THREE.Color('#a9cde0');
scene.background = SKY;
scene.fog = new THREE.Fog(SKY, 90, 420);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 900);
scene.add(new THREE.HemisphereLight('#dff1ff', '#56703a', 1.1));
const sun = new THREE.DirectionalLight('#fff4dc', 1.6);
sun.position.set(60, 120, 40);
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera; sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 1; sc.far = 300;
scene.add(sun); scene.add(sun.target);

function tex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
const roadTex = tex(256, 256, (g, w, h) => {
  g.fillStyle = '#bdb9b0'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) { const v = 150 + Math.random() * 70 | 0; g.fillStyle = `rgba(${v},${v - 4},${v - 10},.5)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  g.fillStyle = 'rgba(60,55,50,.55)'; g.fillRect(0, 0, w, 3);
  g.strokeStyle = 'rgba(70,65,60,.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(40, 30); g.lineTo(70, 90); g.lineTo(62, 140); g.stroke();
  g.fillStyle = 'rgba(40,38,36,.12)'; g.fillRect(70, 0, 22, h); g.fillRect(164, 0, 22, h);
}, true);
const kerbTex = tex(32, 64, (g) => { g.fillStyle = '#f5c400'; g.fillRect(0, 0, 32, 32); g.fillStyle = '#161616'; g.fillRect(0, 32, 32, 32); }, true);
const wallTex = tex(512, 256, (g) => {
  g.fillStyle = '#9a958c'; g.fillRect(0, 96, 512, 160);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(80,75,70,${Math.random() * .3})`; g.fillRect(Math.random() * 512, 96 + Math.random() * 160, 3, 3); }
  g.fillStyle = '#161616'; g.fillRect(0, 64, 512, 32);
  g.fillStyle = '#f5c400'; for (let x = -32; x < 544; x += 32) { g.beginPath(); g.moveTo(x, 96); g.lineTo(x + 16, 64); g.lineTo(x + 32, 64); g.lineTo(x + 16, 96); g.fill(); }
  g.fillStyle = '#0f6b45'; g.fillRect(0, 0, 512, 64);
  g.fillStyle = '#e9f5ee'; g.fillRect(0, 0, 512, 4); g.fillRect(0, 0, 4, 64);
  g.font = '700 36px Barlow, sans-serif'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
  g.fillText('GRAVITY', 40, 34); g.fillStyle = '#f5c400'; g.fillText('KART', 196, 34); g.fillStyle = '#fff'; g.fillText('GRAVITY', 300, 34);
}, true);
const checkTex = tex(64, 16, (g) => { for (let x = 0; x < 8; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * 8, y * 8, 8, 8); } }, true);
const blobTex = tex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 4, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,.55)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });

const mats = [];
const lam = (opts) => { const m = new THREE.MeshLambertMaterial(opts); mats.push(m); return m; };

function strip(s0, s1, dA, dB, lift, vPerM, material, step = 2) {
  const pos = [], uv = [], idx = []; const p = new THREE.Vector3(); let row = 0;
  for (let s = s0; ; s += step) {
    const ss = Math.min(s, s1); sample(tr, ss, O);
    worldPos(O, dA, p); pos.push(p.x, p.y + lift, p.z); uv.push(0, ss * vPerM);
    worldPos(O, dB, p); pos.push(p.x, p.y + lift, p.z); uv.push(1, ss * vPerM);
    if (row > 0) { const a = (row - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    row++; if (ss >= s1) break;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, material); m.receiveShadow = true; world.add(m); return m;
}
const world = new THREE.Group(); scene.add(world); // everything that belongs to the current track
let worldMats = [], worldTex = [], minX = 0, maxX = 0, minZ = 0, maxZ = 0, treesPlaced = 0, L = 0, FIN = 0;
const wlam = (opts) => { const m = lam(opts); worldMats.push(m); return m; };
const TREE_MAX = 650;
const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.25, 2, 5), lam({ color: '#5a4030' }), TREE_MAX);
const crowns = new THREE.InstancedMesh(new THREE.ConeGeometry(1.8, 5, 7), lam({ color: '#2f6a35' }), TREE_MAX);
trunks.castShadow = crowns.castShadow = true; scene.add(trunks, crowns);
const treeCap = () => (S.quality === 'low' ? 120 : S.quality === 'medium' ? 320 : TREE_MAX);
function clearWorld() {
  for (const c of [...world.children]) { world.remove(c); c.geometry?.dispose(); }
  for (const m of worldMats) { m.dispose(); const i = mats.indexOf(m); if (i >= 0) mats.splice(i, 1); }
  for (const t of worldTex) t.dispose();
  worldMats = []; worldTex = [];
}
function buildWorld() {
  clearWorld();
  L = tr.len; FIN = L - FINISH_PAD;
  strip(0, L, -HALF_W, HALF_W, 0, 1 / 8, wlam({ map: roadTex }));
  strip(0, L, -HALF_W, -HALF_W + 0.6, 0.015, 1 / 1.2, wlam({ map: kerbTex }));
  strip(0, L, HALF_W - 0.6, HALF_W, 0.015, 1 / 1.2, wlam({ map: kerbTex }));
  strip(36, 37.2, -HALF_W, HALF_W, 0.02, 1, wlam({ color: '#ffffff' }), 1);
  const finM = wlam({ map: checkTex }); checkTex.repeat.set(1, 1);
  strip(FIN, FIN + 2, -HALF_W, HALF_W, 0.02, 0.5, finM, 2);
  
  function wall(side) {
    const pos = [], uv = [], idx = []; const p = new THREE.Vector3(); let row = 0;
    for (let s = 0; s <= L; s += 2) {
      sample(tr, s, O); worldPos(O, side * (HALF_W + 0.05), p);
      const u = -side * s / 10;
      pos.push(p.x, p.y - 1.5, p.z, p.x, p.y + 0.9, p.z); uv.push(u, 0, u, 1);
      if (row > 0) { const a = (row - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      row++;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, wlam({ map: wallTex, side: THREE.DoubleSide })); m.receiveShadow = true; world.add(m);
  }
  wall(-1); wall(1);
  
  function banner(s, text, color) {
    sample(tr, s, O); const a = new THREE.Vector3(), b = new THREE.Vector3();
    worldPos(O, -HALF_W - 0.4, a); worldPos(O, HALF_W + 0.4, b);
    const postM = wlam({ color: '#222' });
    for (const p of [a, b]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.6, 0.3), postM); post.position.set(p.x, p.y + 2.3, p.z); post.castShadow = true; world.add(post); }
    const t = tex(512, 96, (g) => { g.fillStyle = color; g.fillRect(0, 0, 512, 96); g.fillStyle = '#fff'; g.font = '400 56px Bungee, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 52); });
    worldTex.push(t);
    const w = a.distanceTo(b);
    const ban = new THREE.Mesh(new THREE.BoxGeometry(w, 1.1, 0.15), [postM, postM, postM, postM, wlam({ map: t }), wlam({ map: t })]);
    ban.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 + 4.1, (a.z + b.z) / 2);
    ban.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x);
    world.add(ban);
  }
  banner(36.6, 'START', '#0f6b45'); banner(FIN + 1, 'FINISH', '#c0261a');
  
  // terrain
  minX = 1e9; maxX = -1e9; minZ = 1e9; maxZ = -1e9;
  for (let i = 0; i < tr.n; i++) { minX = Math.min(minX, tr.px[i]); maxX = Math.max(maxX, tr.px[i]); minZ = Math.min(minZ, tr.pz[i]); maxZ = Math.max(maxZ, tr.pz[i]); }
  minX -= 140; maxX += 140; minZ -= 140; maxZ += 140;
  function groundAt(x, z) {
    let bd = 1e9, by = 0;
    for (let i = 0; i < tr.n; i += 3) { const dx = tr.px[i] - x, dz = tr.pz[i] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; by = tr.py[i]; } }
    const d = Math.sqrt(bd);
    const rise = Math.max(0, d - HALF_W - 4) * 0.22;
    return { d, y: by - 2 + Math.min(rise, 30) + Math.sin(x * 0.05) * Math.cos(z * 0.04) * Math.min(1, rise / 4) * 3 };
  }
  {
    const g = new THREE.PlaneGeometry(maxX - minX, maxZ - minZ, Math.min(260, Math.ceil((maxX - minX) / 8)), Math.min(260, Math.ceil((maxZ - minZ) / 8))); g.rotateX(-Math.PI / 2);
    const pa = g.attributes.position; const cols = new Float32Array(pa.count * 3); const c1 = new THREE.Color('#6f8f45'), c2 = new THREE.Color('#8f8355'), c = new THREE.Color();
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i) + (minX + maxX) / 2, z = pa.getZ(i) + (minZ + maxZ) / 2; const r = groundAt(x, z);
      pa.setXYZ(i, x, r.y, z); c.copy(c1).lerp(c2, Math.min(1, Math.max(0, (r.d - 8) / 40)) * 0.5 + Math.random() * 0.15);
      cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, wlam({ vertexColors: true })); m.receiveShadow = true; world.add(m);
  }
  // trees
  {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3(); let n = 0, tries = 0;
    while (n < TREE_MAX && tries < 8000) {
      tries++; const i = Math.floor(Math.random() * tr.n), a = Math.random() * 6.283, dist = 14 + Math.random() * Math.random() * 130;
      const x = tr.px[i] + Math.cos(a) * dist, z = tr.pz[i] + Math.sin(a) * dist; const r = groundAt(x, z); // trees stand near the track, whatever its length
      if (r.d < 13) continue; const k = 0.7 + Math.random() * 0.8;
      sv.set(k, k, k); pv.set(x, r.y + k, z); m.compose(pv, q, sv); trunks.setMatrixAt(n, m);
      pv.set(x, r.y + k * 4.2, z); m.compose(pv, q, sv); crowns.setMatrixAt(n, m); n++;
    }
    trunks.count = crowns.count = Math.min(n, treeCap()); trunks.instanceMatrix.needsUpdate = crowns.instanceMatrix.needsUpdate = true; treesPlaced = n;
  }
}

// ---------- karts ----------
const KCOL = ['#2bb3c0', '#e8384f', '#ffb000', '#4a7bd8', '#8a5cf0', '#3fbf5a', '#f25fae', '#ff6a1a'];
const HCOL = ['#ffd23f', '#ffffff', '#c7f464', '#ff4d6d', '#9b8cff', '#4dd0e1', '#ff9f1c', '#9be35a'];
const geo = {
  body: new THREE.BoxGeometry(0.95, 0.28, 1.6), nose: new THREE.BoxGeometry(0.9, 0.18, 0.4), back: new THREE.BoxGeometry(0.85, 0.4, 0.12),
  wheel: new THREE.CylinderGeometry(0.14, 0.14, 0.1, 10), torso: new THREE.BoxGeometry(0.5, 0.55, 0.32), helmet: new THREE.SphereGeometry(0.18, 12, 10),
  legs: new THREE.BoxGeometry(0.42, 0.15, 0.7), tbar: new THREE.CylinderGeometry(0.018, 0.018, 0.62, 8), stem: new THREE.CylinderGeometry(0.02, 0.02, 0.24, 8), grip: new THREE.CylinderGeometry(0.03, 0.03, 0.12, 8), hand: new THREE.BoxGeometry(0.1, 0.07, 0.11), lever: new THREE.BoxGeometry(0.16, 0.015, 0.03), shoe: new THREE.BoxGeometry(0.16, 0.18, 0.26), blob: new THREE.PlaneGeometry(1.8, 2.4)
};
const skinM = lam({ color: '#c99a78' }), darkM = lam({ color: '#1b1b1b' }), shoeM = lam({ color: '#f2f2f2' }), clothM = lam({ color: '#262a2e' });
const blobM = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false });
const kartColor = (k, i, me) => (k.color !== undefined ? COLORS[k.color] : me ? '#ff6a1a' : KCOL[i % KCOL.length]); // online karts bring their colour
function kartMesh(k, i, player) {
  const bm = lam({ color: kartColor(k, i, player) });
  const g = new THREE.Group(), add = (geom, mat, x, y, z, parent = g) => { const m = new THREE.Mesh(geom, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  add(geo.body, bm, 0, 0.26, 0); add(geo.nose, bm, 0, 0.36, -0.82).rotation.x = -0.35; add(geo.back, bm, 0, 0.55, 0.72);
  for (const [x, z] of [[-0.5, -0.6], [0.5, -0.6], [-0.5, 0.6], [0.5, 0.6]]) add(geo.wheel, darkM, x, 0.14, z).rotation.z = Math.PI / 2;
  const upper = new THREE.Group(); g.add(upper);
  add(geo.torso, clothM, 0, 0.68, 0.4, upper).rotation.x = 0.35;
  add(geo.helmet, lam({ color: player ? '#ff4d1a' : HCOL[i % HCOL.length] }), 0, 1.02, 0.5, upper);
  add(geo.legs, clothM, 0, 0.46, -0.2);
  add(geo.shoe, shoeM, -0.12, 0.55, -0.6); add(geo.shoe, shoeM, 0.12, 0.55, -0.6);
  const bar = new THREE.Group(); bar.position.set(0, 0.62, -0.08); g.add(bar);
  add(geo.tbar, darkM, 0, 0, 0, bar).rotation.z = Math.PI / 2;
  add(geo.stem, darkM, 0, -0.12, 0, bar);
  add(geo.grip, darkM, -0.36, 0, 0, bar).rotation.z = Math.PI / 2; add(geo.grip, darkM, 0.36, 0, 0, bar).rotation.z = Math.PI / 2;
  add(geo.hand, skinM, -0.36, 0.03, 0.02, bar); add(geo.hand, skinM, 0.36, 0.03, 0.02, bar);
  const lever = add(geo.lever, lam({ color: '#888' }), 0.3, 0.02, -0.07, bar); lever.rotation.y = 0.25;
  g.userData.bar = bar; g.userData.lever = lever;
  const blob = new THREE.Mesh(geo.blob, blobM); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03; g.add(blob);
  g.userData.upper = upper;
  if (k.name && !player) g.userData.label = nameLabel(k.name, kartColor(k, i, false), g);
  scene.add(g); return g;
}
// A name floating above another racer. Text is drawn on a canvas, never inserted as HTML: names come from other players.
function nameLabel(name, color, parent) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d'); g.font = '700 34px Barlow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.min(244, g.measureText(name).width + 28);
  g.fillStyle = 'rgba(15,20,22,.72)'; g.beginPath(); if (g.roundRect) g.roundRect(128 - w / 2, 8, w, 48, 14); else g.rect(128 - w / 2, 8, w, 48); g.fill(); // older phones lack roundRect
  g.fillStyle = color; g.fillRect(128 - w / 2 + 8, 22, 6, 20);
  g.fillStyle = '#fff'; g.fillText(name, 128 + 6, 33, 216);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  s.scale.set(2.2, 0.55, 1); s.position.set(0, 1.75, 0.4); parent.add(s); return s;
}
const vP = new THREE.Vector3(), vT = new THREE.Vector3(), vR = new THREE.Vector3(), vN = new THREE.Vector3(), vF = new THREE.Vector3(), vX = new THREE.Vector3(), mB = new THREE.Matrix4();
function kartFrame(k) {
  sample(tr, k.s, O); worldPos(O, k.d, vP);
  vT.set(O.tx, -O.grade, O.tz).normalize();
  const cb = Math.cos(O.bank), sb = Math.sin(O.bank);
  vR.set(-O.tz * cb, -sb, O.tx * cb).normalize();
  vN.crossVectors(vR, vT).normalize();
  vF.copy(vT).multiplyScalar(Math.cos(k.psi)).addScaledVector(vR, Math.sin(k.psi)).normalize();
  vX.crossVectors(vF, vN).normalize();
}
function placeKart(k, mesh, t) {
  kartFrame(k);
  mB.makeBasis(vX, vN, vF.clone().negate()); mesh.quaternion.setFromRotationMatrix(mB);
  mesh.position.copy(vP);
  // body roll: leans outward as balance load builds; tips onto its side when the rider falls
  const roll = k.fallen > 0 ? k.fallSide * Math.min(1.45, (FALL_TIME - k.fallen) * 5) : -Math.sign(k.yaw) * Math.min(1, k.tip) * 0.22;
  if (roll) { mesh.rotateZ(-roll); if (k.fallen > 0) mesh.position.addScaledVector(vN, 0.35 * Math.min(1, (FALL_TIME - k.fallen) * 3)); }
  mesh.visible = !(k.ghost > 0 && Math.floor(t * 10) % 2 === 0 && !(k === player && S.view === 'pov'));
  const lean = -k.steer * 0.12 * Math.min(1, k.v / 10);
  const up = mesh.userData.upper; up.rotation.z = lean; up.rotation.x += ((k.tuck ? 0.6 : 0) - up.rotation.x) * 0.15;
  mesh.userData.bar.rotation.y = -k.steer * 0.45; mesh.userData.lever.position.z = -0.07 + k.brake * 0.05;
  mesh.position.addScaledVector(vN, Math.sin(t * 40 + k.id) * 0.006 * Math.min(1, k.v / 15));
  const label = mesh.userData.label; if (label) label.visible = mesh.position.distanceTo(camera.position) < 70; // far names are only clutter
}

// ---------- state ----------
let race = null, player = null, online = null, meshes = [], state = 'menu', acc = 0, last = performance.now(), camInit = false, resTimer = 0;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), camUp = new THREE.Vector3(0, 1, 0);
// Common setup for a single-player or online race, once race and player are set
function showRace(mode) {
  for (const m of meshes) scene.remove(m);
  meshes = race.karts.map((k, i) => kartMesh(k, i, k === player));
  state = mode; camInit = false; resTimer = 0; shownOT = -1;
  for (const m of balloonMeshes.values()) { scene.remove(m); m.material.dispose(); } balloonMeshes.clear();
  const balloons = mode === 'online' && online.mode === 'balloon';
  const boosts = mode === 'online' && online.boostMax > 0;
  $('tH').style.display = balloons ? 'flex' : 'none'; $('bln').style.display = balloons ? 'block' : 'none';
  $('tBo').style.display = boosts ? 'flex' : 'none'; $('bst').style.display = boosts ? 'block' : 'none';
  for (const q of puffs) q.sprite.visible = false;
  showNet();
  const solo = mode === 'race';
  for (const id of ['bRestart', 'bTune', 'hot']) $(id).style.display = solo ? '' : 'none'; // live overtakes come with chunk 5
  $('again').textContent = solo ? 'Race again' : 'Back to lobby';
  $('toasts').replaceChildren();
  $('res').style.display = 'none'; $('menu').style.display = 'none'; $('tune').style.display = 'none';
  $('hud').style.display = 'block'; $('tools').style.display = 'flex';
  $('touch').style.display = isTouch ? 'block' : 'none';
  AU.init();
}
function newRace() {
  online = null; setTrack(Number(S.track) || 0); splits = new Map();
  race = createRace(tr, S.tune, S.tune.bots);
  player = race.karts[race.karts.length - 1]; // humans start at the back of the grid
  showRace('race');
}
function onlineRace(o) {
  online = o; splits = new Map(); setTrack(o.trackId || 0); race = o.race; player = race.karts[o.myId]; o.others = S.others === 'behind' ? 'behind' : 'ahead';
  for (const k in keys) keys[k] = false;
  showRace('online');
}
function toMenu() {
  state = 'menu'; online = null; showNet(); $('menu').style.display = 'flex'; $('hud').style.display = 'none'; $('tools').style.display = 'none';
  $('touch').style.display = 'none'; $('res').style.display = 'none'; $('cd').style.display = 'none'; $('tune').style.display = 'none';
}

// ---------- input ----------
const keys = {};
const lobby = initLobby({ getTune: () => S.tune, onOpen: toMenu, onRace: onlineRace });
addEventListener('keydown', (e) => {
  if (lobby.isOpen()) return; // the lobby has text boxes: no game shortcuts there
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'KeyC') toggleView();
  if ((e.code === 'KeyE' || e.code === 'KeyF') && state === 'online') thrLatch = true; // throw a water balloon (balloon mode)
  if ((e.code === 'KeyQ' || e.code === 'KeyX') && state === 'online') bstLatch = true; // boost
  if (e.code === 'KeyP') { netOn = !netOn; showNet(); }
  if (e.code === 'KeyO' && netOn && online) { S.others = online.others = online.others === 'ahead' ? 'behind' : 'ahead'; save(); netT = 0; } // compare how other karts are drawn
  if (state === 'online') AU.init(); // a guest's first key press may be what unlocks sound
  if (e.code === 'KeyR' && state === 'race') newRace();
  if (e.code === 'KeyT' && state !== 'online') toggleTune();
  if (e.code === 'KeyM') AU.toggle();
  if (e.code === 'Enter' && state === 'menu') newRace();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden) online?.release(); });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; for (const k in tb) tb[k] = false; });
const tb = { tL: false, tR: false, tB: false, tT: false, tH: false, tBo: false, tBk: false };
let thrLatch = false, bstLatch = false; // throw and boost presses, kept until the next frame reads them
for (const id of Object.keys(tb)) {
  const el = $(id);
  const on = (e) => { e.preventDefault(); tb[id] = true; el.classList.add('on'); AU.init(); if (id === 'tH') thrLatch = true; if (id === 'tBo') bstLatch = true; };
  const off = (e) => { e.preventDefault(); tb[id] = false; el.classList.remove('on'); };
  el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off);
}
const input = { steer: 0, brake: 0, tuck: 0, assist: false, throw: 0, boost: 0 };
const inputs = new Map(); // kart id -> input, as stepRace expects
function readInput() {
  let st = 0, br = 0, tk = 0, bo = 0;
  if (keys.KeyA || keys.ArrowLeft || tb.tL) st -= 1;
  if (keys.KeyD || keys.ArrowRight || tb.tR) st += 1;
  if (keys.KeyS || keys.ArrowDown || keys.Space || tb.tB) br = 1;
  if (keys.KeyW || keys.ArrowUp || keys.ShiftLeft || keys.ShiftRight || tb.tT) tk = 1;
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const gp of pads) {
    if (!gp) continue;
    const ax = gp.axes[0] || 0; if (Math.abs(ax) > 0.12) st = Math.max(-1, Math.min(1, st + ax));
    const lt = gp.buttons[6] ? gp.buttons[6].value : 0; if (lt > 0.1) br = Math.max(br, lt);
    if (gp.buttons[1] && gp.buttons[1].pressed) br = 1;
    if (gp.buttons[2] && gp.buttons[2].pressed) bo = 1; // X: boost
    if ((gp.buttons[7] && gp.buttons[7].value > 0.3) || (gp.buttons[0] && gp.buttons[0].pressed)) tk = 1;
  }
  input.steer = st; input.brake = br; input.tuck = tk; input.assist = S.assist === 'on';
  input.throw = keys.KeyE || keys.KeyF || thrLatch ? 1 : 0; thrLatch = false;
  input.boost = keys.KeyQ || keys.KeyX || bstLatch || bo ? 1 : 0; bstLatch = false;
}

// ---------- audio ----------
const AU = {
  ctx: null, muted: false,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      const C = new (window.AudioContext || window.webkitAudioContext)(); this.ctx = C;
      const buf = C.createBuffer(1, C.sampleRate * 2, C.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.master = C.createGain(); this.master.gain.value = 0.7; this.master.connect(C.destination);
      const chain = (type, f, q) => { const s = C.createBufferSource(); s.buffer = buf; s.loop = true; const fl = C.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = C.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(this.master); s.start(); return { fl, g }; };
      this.wind = chain('bandpass', 400, 0.6); this.roll = chain('lowpass', 160, 1); this.skid = chain('bandpass', 2400, 4);
      this.buf = buf;
    } catch (e) { this.ctx = null; }
  },
  toggle() { this.muted = !this.muted; if (this.master) this.master.gain.value = this.muted ? 0 : 0.7; },
  update(k) {
    if (!this.ctx) return; const t = this.ctx.currentTime, v = k ? k.v : 0;
    this.wind.g.gain.setTargetAtTime(Math.min(0.5, v * v * 0.0006), t, 0.1); this.wind.fl.frequency.setTargetAtTime(300 + v * 45, t, 0.1);
    this.roll.g.gain.setTargetAtTime(Math.min(0.6, v * 0.03), t, 0.1); this.roll.fl.frequency.setTargetAtTime(90 + v * 6, t, 0.1);
    this.skid.g.gain.setTargetAtTime(k && (k.sliding > 0.15 || k.brake > 0.5) && v > 3 ? 0.18 + k.sliding * 0.2 : 0, t, 0.05);
  },
  thump(mag) {
    if (!this.ctx || mag < 0.5) return; const C = this.ctx, t = C.currentTime;
    const s = C.createBufferSource(); s.buffer = this.buf; const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500; const g = C.createGain();
    g.gain.setValueAtTime(Math.min(1, mag * 0.15), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + 0.3);
  }
};

// ---------- UI wiring ----------
function syncSeg() {
  document.querySelectorAll('.seg[data-k]').forEach((seg) => {
    const k = seg.dataset.k;
    seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(String(S[k]) === b.dataset.v)));
  });
  $('botR').value = S.tune.bots; $('botN').textContent = S.tune.bots;
}
document.querySelectorAll('.seg[data-k]').forEach((seg) => seg.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; S[seg.dataset.k] = seg.dataset.k === 'track' ? +b.dataset.v : b.dataset.v; save(); if (seg.dataset.k === 'track') { setTrack(S.track); trackText(); } syncSeg(); if (seg.dataset.k === 'quality') applyQuality();
}));
$('botR').addEventListener('input', (e) => { S.tune.bots = +e.target.value; $('botN').textContent = S.tune.bots; save(); buildTune(); });
$('start').addEventListener('click', newRace);
const leaveRace = () => (state === 'online' ? lobby.quit() : toMenu());
$('again').addEventListener('click', () => (state === 'online' ? lobby.showRoom() : newRace()));
$('toMenu').addEventListener('click', leaveRace);
$('bMenu').addEventListener('click', leaveRace);
$('bRestart').addEventListener('click', newRace);
$('bView').addEventListener('click', toggleView);
$('bTune').addEventListener('click', toggleTune);
function toggleView() { S.view = S.view === 'chase' ? 'pov' : 'chase'; save(); syncSeg(); }
function toggleTune() { const t = $('tune'); t.style.display = t.style.display === 'flex' ? 'none' : 'flex'; }
const TUNE_ROWS = [
  ['slope', 'Gravity strength', 0.6, 2.2, 0.05], ['grip', 'Tyre grip', 0.5, 1.6, 0.05], ['drag', 'Air drag', 0.3, 2, 0.05],
  ['brake', 'Brake power', 0.4, 2, 0.05], ['skill', 'Bot skill', 0.6, 1.1, 0.01], ['bots', 'Bots (next race)', 0, 7, 1]
];
function buildTune() {
  $('tuneRows').innerHTML = TUNE_ROWS.map(([k, l, a, b, st]) => `<div class="row"><span class="lbl">${l}: <b data-o="${k}">${S.tune[k]}</b></span><input type="range" data-t="${k}" min="${a}" max="${b}" step="${st}" value="${S.tune[k]}"></div>`).join('');
}
$('tuneRows').addEventListener('input', (e) => {
  const k = e.target.dataset.t; if (!k) return; S.tune[k] = +e.target.value;
  $('tuneRows').querySelector(`[data-o="${k}"]`).textContent = S.tune[k];
  if (k === 'skill' && race) for (const kk of race.karts) if (kk.isBot) kk.skill = S.tune.skill * (0.92 + (kk.id % 3) * 0.04);
  if (k === 'bots') { $('botR').value = S.tune.bots; $('botN').textContent = S.tune.bots; }
  save();
});
$('tReset').addEventListener('click', () => { S.tune = { ...TUNE_DEFAULT }; save(); buildTune(); syncSeg(); });
function applyQuality() {
  const q = S.quality, dpr = window.devicePixelRatio || 1;
  renderer.setPixelRatio(Math.min(dpr, q === 'low' ? 1 : q === 'medium' ? 1.5 : 2));
  const sh = q === 'high'; renderer.shadowMap.enabled = sh; sun.castShadow = sh;
  trunks.count = crowns.count = Math.min(treesPlaced, treeCap());
  scene.fog.far = q === 'low' ? 260 : 420;
  for (const m of mats) m.needsUpdate = true;
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

// ---------- HUD ----------
const mini = $('mini'), mg = mini.getContext('2d');
let mmPts = []; function buildMini() { mmPts = []; const sx = maxX - minX - 280, sz = maxZ - minZ - 280, sc = 220 / Math.max(sx, sz);
  const ox = (minX + 140), oz = (minZ + 140);
  for (let i = 0; i < tr.n; i += 6) mmPts.push([20 + (tr.px[i] - ox) * sc, 20 + (tr.pz[i] - oz) * sc]);
  mini.mm = { sc, ox, oz }; }
function setTrack(id) {
  const t = trackFor(id); if (t === tr) return;
  tr = t; buildWorld(); buildMini();
}
function trackText() { const t = TRACKS[tr.id]; $('menuTrack').textContent = `Physics test · ${t.name}`; $('menuBlurb').textContent = `${t.name}: ${t.blurb}.`; }
buildWorld(); buildMini(); trackText();
function drawMini() {
  mg.clearRect(0, 0, 260, 260); mg.lineWidth = 9; mg.lineJoin = 'round'; mg.strokeStyle = 'rgba(255,255,255,.85)'; mg.beginPath();
  mmPts.forEach(([x, y], i) => (i ? mg.lineTo(x, y) : mg.moveTo(x, y))); mg.stroke();
  const { sc, ox, oz } = mini.mm;
  race.karts.forEach((k, i) => { sample(tr, k.s, O); const me = k === player; mg.fillStyle = kartColor(k, i, me); mg.beginPath(); mg.arc(20 + (O.x - ox) * sc, 20 + (O.z - oz) * sc, me ? 10 : 7, 0, 7); mg.fill(); if (me) { mg.lineWidth = 3; mg.strokeStyle = '#111'; mg.stroke(); } });
}
const fmt = (t) => { t = Math.max(0, t); const m = Math.floor(t / 60); const s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`; };
// Gaps in seconds. Every 20 m we note when each kart passed; the gap to a rival is how long ago they were where you are now.
const CP = 20; let splits = new Map();
function stampSplits() {
  if (race.time < 0) return;
  for (const k of race.karts) {
    let a = splits.get(k); if (!a) splits.set(k, a = new Float32Array(Math.ceil(tr.len / CP) + 2).fill(-1));
    for (let i = 0, n = Math.min(a.length - 1, Math.floor(k.s / CP)); i <= n; i++) if (a[i] < 0) a[i] = race.time;
  }
}
function timeAt(k, s) { // when kart k passed distance s (it must be at or past s)
  const a = splits.get(k); if (!a || s > k.s) return null;
  const i = Math.min(a.length - 2, Math.floor(s / CP)); if (a[i] < 0) return null;
  return a[i + 1] >= 0 ? a[i] + (a[i + 1] - a[i]) * Math.min(1, (s - i * CP) / CP) : a[i];
}
const racerName = (k) => (k === player ? 'You' : k.name || `Bot ${k.id + 1}`);
function updGaps(p, st, pos) {
  const A = $('gapA'), B = $('gapB'); let ga = null, gb = null;
  if (race.time > 1 && !p.finished) {
    const ahead = st[pos - 2], behind = st[pos];
    if (ahead) { const t = timeAt(ahead, p.s); if (t !== null) ga = Math.max(0, race.time - t); }
    if (behind) { const t = timeAt(p, behind.s); if (t !== null) gb = Math.max(0, race.time - t); }
    if (ga !== null) { A.replaceChildren(); const b = document.createElement('b'); b.textContent = `+${ga.toFixed(2)} s`; A.append(b, `${racerName(ahead)} ahead`); }
    if (gb !== null) { B.replaceChildren(); const b = document.createElement('b'); b.textContent = `−${gb.toFixed(2)} s`; B.append(b, `${racerName(behind)} behind`); }
  }
  A.style.display = ga !== null ? 'block' : 'none'; B.style.display = gb !== null ? 'block' : 'none';
}
function updHud() {
  const p = player, st = standings(race), pos = st.indexOf(p) + 1;
  stampSplits(); updGaps(p, st, pos);
  $('hpos').firstChild.textContent = `P${pos}/${st.length}`;
  $('htime').textContent = fmt(p.finished ? p.finishTime : race.time);
  if (p.overtakes !== shownOT) { shownOT = p.overtakes; const el = $('hot'); el.querySelector('b').textContent = shownOT; el.classList.remove('pop'); void el.offsetWidth; if (shownOT) el.classList.add('pop'); }
  $('hv').textContent = Math.round(p.v * 3.6);
  $('momF').style.width = Math.min(100, p.v / 30 * 100) + '%';
  $('slip').style.opacity = p.slip > 0.05 ? 1 : 0;
  const bal = $('bal'); const showBal = p.tip > 0.02 || Math.abs(p.steer) > 1.02;
  bal.style.opacity = showBal ? 1 : 0; $('balF').style.width = Math.min(100, p.tip * 100) + '%';
  $('balT').textContent = p.tip > 0.6 ? 'Easing off or you fall!' : Math.abs(p.steer) > 1.02 ? 'Forcing the turn: losing speed' : 'Balance';
  race.karts.forEach((k) => { if (k.falls > (k._shownFalls || 0)) { k._shownFalls = k.falls; toast(k === player ? 'You fell! Respawning…' : `Bot ${k.id + 1} fell`, k === player); } });
  $('rush').style.opacity = Math.max(0, Math.min(0.9, (p.v - 14) / 16), boostFx * 0.6);
  if (online && online.boostMax > 0) { const el = $('bst'); el.classList.toggle('on', p.boostT > 0); el.textContent = p.boostT > 0 ? '🔥 BOOST!' : `🔥 Boosts: ${p.boosts} (Q / button)`; }
  const cd = $('cd');
  if (race.time < 0) { cd.style.display = 'flex'; cd.textContent = Math.min(3, Math.ceil(-race.time)); }
  else if (race.time < 0.8) { cd.style.display = 'flex'; cd.textContent = 'GO!'; }
  else cd.style.display = 'none';
  drawMini();
}
function toast(msg, me) {
  const el = document.createElement('div'); el.className = 'toast' + (me ? ' me' : ''); el.textContent = msg; $('toasts').appendChild(el);
  setTimeout(() => el.remove(), 2600); if (me) AU.thump(8);
}
// rows, in finishing order: { me, name, falls, time (null if not finished) }
function fillResults(rows, overtakes, unfinished) {
  $('resT').replaceChildren(...rows.map((r, i) => {
    const row = document.createElement('tr'); if (r.me) row.className = 'me';
    const time = r.time === null ? unfinished : i === 0 ? fmt(r.time) : '+' + (r.time - rows[0].time).toFixed(2) + 's';
    for (const text of [i + 1, r.name, r.falls ? r.falls + (r.falls > 1 ? ' falls' : ' fall') : 'clean', time]) row.insertCell().textContent = text; // text only: names come from other players
    return row;
  }));
  $('resOT').textContent = `Overtakes: ${overtakes}`;
  $('res').style.display = 'flex';
}
function showResults() {
  const rows = standings(race).map((k) => ({ me: k === player, name: k === player ? 'You' : `Bot ${k.id + 1}`, falls: k.falls, time: k.finished ? k.finishTime : null }));
  fillResults(rows, player.overtakes, 'racing…');
}
function showOnlineResults() {
  const rows = online.results.map((r) => ({ me: r.id === online.myId, name: race.karts[r.id].name + (r.id === online.myId ? ' (you)' : ''), falls: r.falls, time: r.time }));
  fillResults(rows, online.results.find((r) => r.id === online.myId).overtakes, 'did not finish');
}

// ---------- camera ----------
let shake = 0, povT = 0;
function updCamera(dt, t) {
  if (state === 'menu' || !race) {
    sample(tr, 60, O); const a = t * 0.08;
    camera.position.set(O.x + Math.cos(a) * 45, O.y + 18, O.z + Math.sin(a) * 45); camera.up.set(0, 1, 0); camera.lookAt(O.x, O.y, O.z);
    if (camera.fov !== 60) { camera.fov = 60; camera.updateProjectionMatrix(); }
    return;
  }
  const p = player; kartFrame(p);
  const m = meshes[race.karts.indexOf(p)]; const pov = S.view === 'pov';
  const back = lookingBack();
  m.userData.upper.visible = !pov && !back;
  let want, look;
  if (back) { // hold B: look straight behind from the rider's seat
    want = vP.clone().addScaledVector(vN, 1.1).addScaledVector(vF, 0.1);
    look = want.clone().addScaledVector(vF, -12).addScaledVector(vN, -1.5);
    camPos.copy(want); camLook.copy(look); camUp.copy(vN);
  } else if (pov) {
    povT += ((p.tuck ? 1 : 0) - povT) * Math.min(1, dt * 6);
    want = vP.clone().addScaledVector(vN, 1.02 - povT * 0.14).addScaledVector(vF, -0.42 - povT * 0.06);
    look = want.clone().addScaledVector(vF, 10).addScaledVector(vN, -2.2);
    camPos.copy(want); camLook.copy(look); camUp.copy(vN);
  } else {
    const back = vT.clone().lerp(vF, 0.5).normalize();
    want = vP.clone().addScaledVector(back, -4.8).addScaledVector(UP, 1.9);
    look = vP.clone().addScaledVector(vF, 3).addScaledVector(UP, 0.6);
    const f = camInit ? 1 - Math.exp(-dt * 7) : 1;
    camPos.lerp(want, f); camLook.lerp(look, camInit ? 1 - Math.exp(-dt * 12) : 1);
    camUp.lerp(vN.clone().multiplyScalar(0.35).addScaledVector(UP, 0.65).normalize(), 1 - Math.exp(-dt * 4));
  }
  camInit = true;
  shake = Math.max(shake * Math.exp(-dt * 8), Math.max(0, p.v - 18) * 0.0035 + p.bump * 0.03 + p.wallHit * 0.012 + p.tip * 0.05 + boostFx * 0.02 + (p.fallen > 0 ? 0.12 : 0));
  camera.position.copy(camPos); camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake;
  camera.up.copy(camUp); camera.lookAt(camLook);
  const fov = (pov ? 78 : 70) + Math.min(22, p.v * 3.6 * 0.17) + p.slip * 6 + boostFx * 12;
  if (Math.abs(camera.fov - fov) > 0.2) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix(); }
  sun.position.set(vP.x + 60, vP.y + 120, vP.z + 40); sun.target.position.copy(vP);
}

// ---------- network overlay ----------
let netOn = false, netWorst = 0, netWorstO = 0, netT = 0;
function showNet() { $('net').style.display = netOn && online ? 'block' : 'none'; netT = 0; }
function updNet(dt) {
  if (!netOn || (netT -= dt) > 0) return;
  netT = 0.5;
  const n = online.stats(); netWorst = n.worst; online.own.worst = 0; netWorstO = n.oWorst; online.ex.worst = 0; // worst of the last half second
  const ahead = n.others === 'ahead';
  $('net').textContent = `ping ${n.ping.toFixed(0)} ms\nsnapshots ${n.rate}/s\nothers: ${ahead ? 'carried ahead' : 'drawn behind'} (O to switch)\n` + (ahead ? `others run ${n.horizon.toFixed(0)} ms past the newest snapshot\n` : `others drawn ${n.delay.toFixed(0)} ms behind newest\n`)
    + `your kart runs ${n.ahead.toFixed(0)} ms ahead\nothers are ${Math.max(0, n.gap).toFixed(0)} ms older than you\ncorrection ${(n.last * 100).toFixed(0)} cm (worst ${(netWorst * 100).toFixed(0)})\njumps ${n.jumps}\nothers: correction ${(n.oLast * 100).toFixed(0)} cm (worst ${(netWorstO * 100).toFixed(0)}), jumps ${n.oJumps}, falls ${n.oFlips}`;
}

// ---------- boost: exhaust smoke and flame ----------
const puffTex = tex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
const puffs = [], puffGroup = new THREE.Group(); scene.add(puffGroup);
for (let i = 0; i < 90; i++) { const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false })); sprite.visible = false; puffGroup.add(sprite); puffs.push({ sprite, life: 0, max: 1, vx: 0, vy: 0, vz: 0, size: 1, grow: 1, alpha: 1 }); }
let puffAt = 0, boostFx = 0; const vE = new THREE.Vector3();
function spawnPuff(pos, vel, life, size, grow, color, alpha, additive) {
  for (let n = 0; n < puffs.length; n++) {
    const q = puffs[(puffAt + n) % puffs.length]; if (q.life > 0) continue;
    puffAt = (puffAt + n + 1) % puffs.length;
    q.life = q.max = life; q.size = size; q.grow = grow; q.alpha = alpha; q.vx = vel.x; q.vy = vel.y; q.vz = vel.z;
    q.sprite.position.copy(pos); q.sprite.material.color.set(color); q.sprite.material.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending; q.sprite.visible = true; return;
  }
}
function emitBoost(k, dt) {
  kartFrame(k); vE.copy(vP).addScaledVector(vF, 0.95).addScaledVector(vN, 0.32); // the tail of the kart
  const rate = Math.max(1, Math.round(dt * 120)); // about 2 puffs a frame at 60 fps
  for (let i = 0; i < rate; i++) {
    const j = () => (Math.random() - 0.5) * 0.8;
    spawnPuff(vE, { x: j(), y: 0.5 + Math.random() * 0.6, z: j() }, 0.8, 0.5, 2.6, '#d4d4d4', 0.55, false); // grey smoke
    spawnPuff(vE, { x: j() * 0.3, y: 0.1, z: j() * 0.3 }, 0.14, 0.7, -3, '#ff8a1f', 0.95, true);       // short orange flame
  }
}
function stepPuffs(dt) {
  for (const q of puffs) {
    if (q.life <= 0) continue;
    q.life -= dt;
    if (q.life <= 0) { q.sprite.visible = false; continue; }
    const f = q.life / q.max, s = Math.max(0.05, q.size + q.grow * (1 - f) * q.size);
    q.sprite.position.x += q.vx * dt; q.sprite.position.y += q.vy * dt; q.sprite.position.z += q.vz * dt;
    q.sprite.scale.set(s, s, 1); q.sprite.material.opacity = q.alpha * f;
  }
}

// ---------- rear-view mirror ----------
const mirrorRT = new THREE.WebGLRenderTarget(384, 128), mirrorCam = new THREE.PerspectiveCamera(58, 3, 0.3, 500);
const ovScene = new THREE.Scene(), ovCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
{
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: mirrorRT.texture, depthTest: false }));
  const uv = quad.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); // a mirror flips left and right
  ovScene.add(quad);
}
let mirrorN = 0, mirrorShown = false;
function drawMirror() {
  const on = !!race && (state === 'online' || state === 'race') && S.quality !== 'low' && !lookingBack();
  if (on !== mirrorShown) { mirrorShown = on; $('mirror').style.display = on ? 'block' : 'none'; }
  if (!on) return;
  const idx = race.karts.indexOf(player), mesh = meshes[idx];
  if (mirrorN++ % 2 === 0) { // the picture is refreshed every second frame; the frame itself is drawn every time
    kartFrame(player);
    mirrorCam.position.copy(vP).addScaledVector(vN, 1.05).addScaledVector(vF, 0.1); mirrorCam.up.copy(vN);
    mirrorCam.lookAt(vE.copy(mirrorCam.position).addScaledVector(vF, -10).addScaledVector(vN, -0.5));
    const wasVisible = mesh.visible, auto = renderer.shadowMap.autoUpdate; mesh.visible = false; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(mirrorRT); renderer.render(scene, mirrorCam); renderer.setRenderTarget(null);
    mesh.visible = wasVisible; renderer.shadowMap.autoUpdate = auto;
  }
  const r = $('mirror').getBoundingClientRect(), x = r.left + 3, y = innerHeight - r.bottom + 3, w = r.width - 6, h = r.height - 6;
  renderer.setScissorTest(true); renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h);
  renderer.render(ovScene, ovCam);
  renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, innerHeight);
}
const lookingBack = () => !!(keys.KeyB || tb.tBk);

// ---------- water balloons ----------
const balloonMeshes = new Map(), balloonGeo = new THREE.SphereGeometry(0.2, 10, 8), vB = new THREE.Vector3();
function updBalloons() {
  const live = new Set();
  for (const b of online.balloons) {
    live.add(b.id);
    let m = balloonMeshes.get(b.id);
    if (!m) { m = new THREE.Mesh(balloonGeo, new THREE.MeshLambertMaterial({ color: kartColor(race.karts[b.owner], b.owner, false), emissive: '#1a4a8a' })); scene.add(m); balloonMeshes.set(b.id, m); }
    sample(tr, b.s, O); worldPos(O, b.d, vB); m.position.set(vB.x, vB.y + 0.9, vB.z);
  }
  for (const [id, m] of balloonMeshes) if (!live.has(id)) { scene.remove(m); m.material.dispose(); balloonMeshes.delete(id); }
  const who = (id) => (id === online.myId ? 'You' : race.karts[id].name || `Bot ${id + 1}`);
  for (const e of online.events.splice(0)) {
    if (e.type !== 'hit') continue;
    if (e.id === online.myId) { toast(`💦 ${who(e.by)} splashed you!`, true); shake = Math.max(shake, 0.3); }
    else if (e.by === online.myId) toast(`💦 You hit ${who(e.id)}!`, false);
    else toast(`${who(e.by)} hit ${who(e.id)}`, false);
  }
  const p = player, el = $('bln');
  el.classList.toggle('dazed', p.daze > 0);
  el.textContent = p.daze > 0 ? '💦 Splashed! Steering wobbly' : p.balloon ? '💦 Balloon ready (E / button)' : '💦 Reloading…';
}

// ---------- loop ----------
let hudT = 0, shownOT = -1;
function drawRace(dt, t) {
  race.karts.forEach((k, i) => { placeKart(k, meshes[i], t); if (k.boostT > 0 && meshes[i].visible) emitBoost(k, dt); });
  stepPuffs(dt);
  boostFx += ((player.boostT > 0 ? 1 : 0) - boostFx) * Math.min(1, dt * 8);
  const p = player; AU.update(p); AU.thump(Math.max(p.bump * 3, p.wallHit) > 2.5 && !p._th ? Math.max(p.bump * 3, p.wallHit) : 0);
  p._th = Math.max(p.bump * 3, p.wallHit) > 2.5;
  hudT += dt; if (hudT > 0.05) { updHud(); hudT = 0; }
}
function frame(now) {
  requestAnimationFrame(frame);
  const real = Math.max(0, Math.min(0.25, (now - last) / 1000)); // online must make 120 inputs a second even at low frame rates
  const dt = Math.min(0.05, real); last = now; const t = now / 1000;
  if (race && state === 'online') {
    readInput(); online.update(real, input); // our kart is predicted, the server has the final word
    drawRace(dt, t); updNet(dt);
    if (online.mode === 'balloon') updBalloons();
    if (online.results && $('res').style.display !== 'flex') showOnlineResults();
  } else if (race && state === 'race') {
    readInput(); acc += dt; const h = 1 / 120;
    inputs.clear(); inputs.set(player.id, input);
    while (acc >= h) { stepRace(race, tr, S.tune, h, inputs); acc -= h; }
    drawRace(dt, t);
    const p = player;
    if (p.finished) { resTimer += dt; if (resTimer > 1.2 && $('res').style.display !== 'flex') showResults(); else if (resTimer > 1.2 && Math.floor(resTimer * 2) !== Math.floor((resTimer - dt) * 2)) showResults(); }
  } else AU.update(null);
  updCamera(dt, t);
  renderer.render(scene, camera);
  drawMirror();
}
syncSeg(); buildTune(); applyQuality();
$('load').style.display = 'none';
lobby.openFromLink();
requestAnimationFrame(frame);
