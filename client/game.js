import * as THREE from 'three';
import { CRASH_AUTO, CRASH_MIS, BOT_LEVELS, levelToSkill, skillToLevel, wrapAngle, LAND_TOL, HALF_W, FINISH_PAD, FALL_TIME, OFF_TIME, TUNE_DEFAULT, LANE_W, LAND_W, RAMP_L, RAMP_H, RAMP_AT, rampAt, RAMP_R, RAMP_WALL, wallAt, moveOn as moveOnCore, finishS, laneStarts, trackFor, sample, worldPos, createRace, stepRace, standings, dragForce, draftTarget, DRAFT, TUCK_CUT, wallTopAt, WALL_TOP } from '../shared/core.js';
import { createMusic, pickSection } from './music.js';
import { initFullscreen } from './fullscreen.js';
import { createSfx } from './sfx.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { COLORS, AIM_MAX, EMOTES, EMOTE_GAP, cleanChar } from '../shared/protocol.js';
import { BALLOON_SPEED } from '../shared/balloons.js';
import { createCaller, stepCaller } from '../shared/caller.js';
import { POWERS, makePads, ZAP_ARM, ZAP_R } from '../shared/powers.js';
import { createSumo, floorTex } from './sumo.js';
import { computeAwards } from '../shared/awards.js';
import { TRACKS, lengthsOf } from '../shared/tracks.js';
import { initLobby } from './lobby.js';
import { loadModels, modelsReady, buildKartModel, buildBumperModel, CHAR_NAMES, loadKart, kartLoaded } from './models.js';
import { KARTS, botKart } from '../shared/garage.js'; // v1.67: the Garage
import { ROSTER, pickRivals, watchRace, preRaceTalk, line as rivalLine, tally, liveGrudge, remember, cleanMemory, emptyMemory, aggroFor } from '../shared/rivals.js';
import { createTilt } from './tilt.js';
import { initPhone } from './phone.js';
import { padLink, PAD_URL } from './padlink.js';
import { unpackPad, PAD_STALE_MS } from '../shared/protocol.js';
import qrcode from 'qrcode-generator';
import { createPreview } from './preview-scene.js';
import * as SC from './scenery.js';
import { createOrbit } from './mouselook.js';
import { drawEmote } from './emotes.js';
import { buildMisty } from './misty.js';
import { loadBuddy, makeBuddy, buddyReady, loadProps, propsReady, disposeBuddy, loadAllChars, charLoaded } from './bridge-models.js';
import { createHomeScene, HOME_VIEW } from './home-scene.js';
import * as AR from './arena-art.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { drawPreview, trackFacts } from './preview.js';
import { byLength, statLine, MAP_GROUPS, groupOf, groupMaps } from '../shared/trackstats.js';
import { MISSIONS, TIERS, tierOpen, tierDone, inTier, titleFor, missionProgress, watchRun, tickRun, summarize } from '../shared/missions.js';
import { getProgress, settleRace, noteAgain, doubleCoins, buyItem, equipItem, myKart } from './progress.js';
import { GAME, GAME_NAME, CG, ADS } from './which-game.js';
import { applyCG } from './cg.js'; // v1.79.0: the CrazyGames build's texts and small-window race screen
import { skiBrief, skiBriefWanted } from './ski-brief.js'; // v1.70.3: the Ski Flying briefing
import { setupIntro, playLesson, fillLessons, introOpen } from './intro.js'; // v1.65.2: Gravity Karts lessons (videos)
import { FIRST, nextLevel, nextKart, rescue } from '../shared/first.js'; // v1.80.0: a new player's first race
import { isNewPlayer, markFirst, startFirst } from './first.js';
import { initCrazy, crazy } from './crazy.js';

try { await Promise.race([Promise.all([document.fonts.load('400 56px Bungee'), document.fonts.load('700 36px Barlow')]), new Promise((r) => setTimeout(r, 2500))]); } catch (e) {}
const $ = (id) => document.getElementById(id);
await initCrazy(); crazy.loadingStart(); // CrazyGames builds only (does nothing elsewhere). v1.79.0: first, because their SDK says which device this is
const isTouch = CG ? (crazy.device ? crazy.device !== 'desktop' : matchMedia('(pointer: coarse)').matches) : matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window; // CrazyGames forbids guessing from touch support: laptops have touch screens too
const DEF = { track: 0, road: 'normal', ghost: 'off', length: '1', view: 'chase', mirror: 'on', slipBg: 'glass', quality: isTouch ? 'low' : 'high', scene: 'jungle', fps: '30', assist: isTouch ? 'on' : 'off', tilt: 'off', tiltRange: 40, tiltDead: 2, tiltSm: 'normal', tiltInv: 'off', mouseInv: 'off', mouseSpd: 'normal', char: '3', rivals: 'on', bSize: 'medium', bShrink: 'on', bRounds: '2', bFloor: 'normal', bDiff: 'normal', bBots: 5, music: 60, sfx: 100, others: 'ahead', tune: { ...TUNE_DEFAULT } };
let S = DEF;
try { const j = JSON.parse(localStorage.getItem('gk-settings') || 'null'); if (j) S = { ...DEF, ...j, tune: { ...TUNE_DEFAULT, ...(j.tune || {}) } }; } catch (e) {}
const save = () => { try { localStorage.setItem('gk-settings', JSON.stringify(S)); } catch (e) {} };
const lowQ = () => S.quality === 'low' || S.quality === 'lite'; // Lite and Low both keep the cheap materials and effects

let tr = trackFor(Number(S.track) || 0);
const SCN = () => (tr.snow ? 'snow' : S.scene); // v1.70.2: the Ski Flying map is always the snow scene
const UP = new THREE.Vector3(0, 1, 0);
const O = {};

// ---------- renderer & scene ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance' });
renderer.info.autoReset = false; // __gkInfo() reports a whole frame (main view, mirror, overlay); frame() resets it
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25; // filmic: richer colour, highlights that roll off instead of clipping
const scene = new THREE.Scene();
const SKY = new THREE.Color('#cfdde4'); // the haze colour at the horizon
scene.background = SKY;
scene.fog = new THREE.Fog(SKY, 70, 420);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 1200);
const hemi = new THREE.HemisphereLight('#d6e8ff', '#7d6c4a', 1.15); scene.add(hemi); // sky above, bounce from the ground (colours set per scene in scenery.js)
const sun = new THREE.DirectionalLight('#ffd9a8', 2.3); // warm late-afternoon sun
sun.position.set(70, 95, 45);
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera; sc.left = -60; sc.right = 60; sc.top = 60; sc.bottom = -60; sc.near = 1; sc.far = 320; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06; // wider box, so its edge is out in the fog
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
// ---------- sky, clouds and distant hills: one group that follows the camera, so it never gets closer ----------
let drone = null, groundInfo = null; // v1.77.1: the menu's drone flight, and what it needs to continue the ground past its edge
const skyGroup = new THREE.Group(); scene.add(skyGroup);
{
  const g = new THREE.SphereGeometry(850, 24, 14), pos = g.attributes.position, cols = new Float32Array(pos.count * 3), top = new THREE.Color('#3f86c9'), mid = new THREE.Color('#9fcbe9'), hor = new THREE.Color('#f1e4c8'), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) { const h = Math.max(0, pos.getY(i) / 850); if (h < 0.25) c.copy(hor).lerp(mid, h / 0.25); else c.copy(mid).lerp(top, Math.min(1, (h - 0.25) / 0.6)); cols.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const dome = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); dome.renderOrder = -3; skyGroup.add(dome);
  const hillM = new THREE.MeshBasicMaterial({ color: '#8aa3b8', fog: false }), hillM2 = new THREE.MeshBasicMaterial({ color: '#a6bccb', fog: false });
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * 6.283 + Math.random() * 0.1, d = 560 + Math.random() * 120, h = 60 + Math.random() * 130, r = 110 + Math.random() * 120;
    const hill = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6 + (i % 3)), i % 2 ? hillM : hillM2); hill.position.set(Math.cos(a) * d, -60 + h / 2, Math.sin(a) * d); hill.rotation.y = Math.random() * 3; skyGroup.add(hill);
  }
  const floor = new THREE.Mesh(new THREE.CircleGeometry(900, 24), new THREE.MeshBasicMaterial({ color: '#8fa88a', fog: true })); floor.rotation.x = -Math.PI / 2; floor.position.y = -62; skyGroup.add(floor);
}
const cloudTex = tex(256, 128, (g, w, h) => { for (let i = 0; i < 16; i++) { const x = 50 + Math.random() * 156, y = 46 + Math.random() * 30, r = 22 + Math.random() * 26, gr = g.createRadialGradient(x, y, 2, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); } });
const clouds = []; for (let i = 0; i < 14; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, depthWrite: false, fog: false, opacity: 0.9 })); const a = Math.random() * 6.283, d = 250 + Math.random() * 450; sp.position.set(Math.cos(a) * d, 120 + Math.random() * 140, Math.sin(a) * d); const w = 160 + Math.random() * 200; sp.scale.set(w, w * 0.45, 1); skyGroup.add(sp); clouds.push(sp); }
const skyFloor = skyGroup.children.find((c) => c.geometry?.type === 'CircleGeometry'); SC.initSky(skyGroup, camera); // the cone hills go; two bands of painted jungle come
function updSky(dt) { skyGroup.position.copy(camera.position); for (const c of clouds) { c.position.x += dt * 3; if (c.position.x > 700) c.position.x = -700; } } // the whole sky follows the camera; clouds drift
// Reflections for the glossy kart materials (Medium and High): a small environment map made once from the sky itself
let envTex = null;
function setEnv() {
  const on = !lowQ();
  if (on && !envTex) {
    const es = new THREE.Scene(), dome = skyGroup.children[0];
    es.add(new THREE.Mesh(dome.geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const sunM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff0cc').multiplyScalar(14) }), sd = new THREE.Mesh(new THREE.SphereGeometry(60, 12, 8), sunM); sd.position.copy(sun.position).normalize().multiplyScalar(780); es.add(sd);
    const gnd = new THREE.Mesh(new THREE.CircleGeometry(900, 16), new THREE.MeshBasicMaterial({ color: '#7d775f' })); gnd.rotation.x = -Math.PI / 2; gnd.position.y = -30; es.add(gnd);
    const pm = new THREE.PMREMGenerator(renderer); envTex = pm.fromScene(es, 0.04).texture; pm.dispose(); sunM.dispose(); gnd.material.dispose(); sd.geometry.dispose();
  }
  scene.environment = on ? envTex : null;
  for (const m of [glossHi, metalHi, visorHi]) m.needsUpdate = true;
}
// A warm glow round the sun
{ const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 2, 64, 64, 62); gr.addColorStop(0, 'rgba(255,244,214,1)'); gr.addColorStop(0.18, 'rgba(255,226,170,.7)'); gr.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, opacity: 0.85 })); glow.position.copy(sun.position).normalize().multiplyScalar(800); glow.scale.set(420, 420, 1); glow.renderOrder = -2; skyGroup.add(glow); }
// Concrete: 1024 px across the road and 18 m along it (four 4.5 m slabs, the same joints the wheels clack over).
// Fine aggregate, a little colour variation per slab, worn tyre lines, the odd crack and patch. Doubles as a bump map.
const ROAD_TILE = 18;
const roadTex = tex(1024, 1024, (g, w, h) => {
  g.fillStyle = '#bcb8ae'; g.fillRect(0, 0, w, h);
  const slab = h / 4;
  for (let i = 0; i < 4; i++) { const v = (Math.random() - 0.5) * 14; g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 250 : 0},${v > 0 ? 240 : 0},${Math.abs(v) / 100})`; g.fillRect(0, i * slab, w, slab); }
  const img = g.getImageData(0, 0, w, h), d = img.data; // aggregate: per-pixel speckle, softer than big dots
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 22 + (Math.random() < 0.02 ? -30 : 0); d[i] += n; d[i + 1] += n; d[i + 2] += n * 0.9; }
  g.putImageData(img, 0, 0);
  for (const x of [0.3, 0.7]) { const gr = g.createLinearGradient((x - 0.09) * w, 0, (x + 0.09) * w, 0); gr.addColorStop(0, 'rgba(50,46,42,0)'); gr.addColorStop(0.5, 'rgba(50,46,42,.13)'); gr.addColorStop(1, 'rgba(50,46,42,0)'); g.fillStyle = gr; g.fillRect((x - 0.09) * w, 0, 0.18 * w, h); } // worn lines
  for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(55,50,46,.55)'; g.fillRect(0, i * slab, w, 4); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, i * slab + 4, w, 2); } // slab joints
  g.fillStyle = 'rgba(55,50,46,.35)'; g.fillRect(w / 2 - 2, 0, 3, h); // centre joint
  g.strokeStyle = 'rgba(60,55,50,.4)'; g.lineWidth = 2; // a few hairline cracks
  for (let c = 0; c < 6; c++) { let x = Math.random() * w, y = Math.random() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (Math.random() - 0.5) * 60; y += 18 + Math.random() * 30; g.lineTo(x, y); } g.stroke(); }
  for (let pch = 0; pch < 2; pch++) { const x = Math.random() * (w - 220), y = Math.random() * (h - 160); g.fillStyle = 'rgba(120,116,110,.35)'; g.fillRect(x, y, 140 + Math.random() * 80, 90 + Math.random() * 70); } // repair patches
}, true);
roadTex.generateMipmaps = true; roadTex.minFilter = THREE.LinearMipmapLinearFilter;
// v1.70.2: the Ski Flying road: packed snow, 1024 px across and 18 m along. Soft drifts, sparkle, a few long ski grooves (they run along the road, so they tile).
const snowRoadTex = tex(1024, 1024, (g, w, h) => {
  g.fillStyle = '#eef3f8'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 160; i++) { const x = Math.random() * w, y = Math.random() * h, rr = 30 + Math.random() * 90, gr = g.createRadialGradient(x, y, 2, x, y, rr), v = Math.random() < 0.5 ? '205,222,240' : '255,255,255'; gr.addColorStop(0, `rgba(${v},.38)`); gr.addColorStop(1, `rgba(${v},0)`); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); } // drifts
  for (let i = 0; i < 9; i++) { const x = (0.12 + 0.76 * Math.random()) * w, wd = 3 + Math.random() * 5; g.fillStyle = 'rgba(150,175,205,.22)'; g.fillRect(x, 0, wd, h); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x + wd, 0, 2, h); } // old ski grooves
  const img = g.getImageData(0, 0, w, h), d = img.data; for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 14 + (Math.random() < 0.004 ? 40 : 0); d[i] += n; d[i + 1] += n; d[i + 2] += n; } g.putImageData(img, 0, 0); // fine grain and sparkle
}, true);
snowRoadTex.generateMipmaps = true; snowRoadTex.minFilter = THREE.LinearMipmapLinearFilter;
const snowWallTex = tex(256, 256, (g, w, h) => { // a bank of piled snow with a blue shadow at the foot and a bright crest
  const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, '#b9cfe6'); gr.addColorStop(0.6, '#eaf1f8'); gr.addColorStop(1, '#ffffff'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '190,210,232'},${0.15 + Math.random() * 0.3})`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 2 + Math.random() * 9, 0, 7); g.fill(); }
}, true);
const brickWallTex = tex(512, 256, (g, w, h) => { // v1.70.3: the ski map's low brick wall: only the top 25% of this picture is above the snow (the rest is buried): a snow cap, then four courses of red brick
  g.fillStyle = '#dfe9f2'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, 7);
  const rows = 4, bh = (64 - 8) / rows;
  for (let r = 0; r < rows; r++) for (let c = -1; c < 20; c++) { const x = c * 26 + (r % 2 ? 13 : 0), y = 8 + r * bh, v = 150 + Math.random() * 40; g.fillStyle = `rgb(${v},${v * 0.38 | 0},${v * 0.28 | 0})`; g.fillRect(x + 1, y + 1, 24, bh - 2); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x + 1, y + 1, 24, 2); }
  g.fillStyle = 'rgba(255,255,255,.65)'; for (let i = 0; i < 26; i++) { g.beginPath(); g.ellipse(Math.random() * w, 8 + Math.random() * 4, 8 + Math.random() * 10, 3, 0, 0, 7); g.fill(); } // snow lying on the top row
}, true);
const grimeTex = tex(128, 128, (g, w, h) => { // darker at the kerb, fading towards the middle, a little blotchy
  const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(70,62,50,.55)'); gr.addColorStop(1, 'rgba(70,62,50,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(60,52,42,${Math.random() * 0.25})`; g.beginPath(); g.arc(Math.random() * w * 0.6, Math.random() * h, 2 + Math.random() * 7, 0, 7); g.fill(); }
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
const tier = (r, h, y) => new THREE.ConeGeometry(r, h, 8).translate(0, y, 0);
const crowns = new THREE.InstancedMesh(mergeGeometries([tier(2.0, 3.4, -1.4), tier(1.55, 3.0, 0.15), tier(1.05, 2.6, 1.6)]), lam({ color: '#ffffff' }), TREE_MAX); // a pine in three tiers; each tree gets its own shade
const ROCK_MAX = 150, rockGeo = new THREE.IcosahedronGeometry(1, 1);
{ const p = rockGeo.attributes.position; for (let i = 0; i < p.count; i++) { const f = 0.78 + 0.34 * Math.abs(Math.sin(p.getX(i) * 5.1 + p.getY(i) * 3.7 + p.getZ(i) * 4.3)); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * 0.7, p.getZ(i) * f); } rockGeo.computeVertexNormals(); }
const rocks = new THREE.InstancedMesh(rockGeo, lam({ color: '#ffffff' }), ROCK_MAX); rocks.count = 0;
const TREE_COL = ['#2b6433', '#2f6a35', '#376f38', '#2a5a35', '#40763a', '#4f7a34'].map((c) => new THREE.Color(c)), ROCK_COL = ['#8d8a82', '#7b7870', '#9a958a', '#6f6c66'].map((c) => new THREE.Color(c));
trunks.count = crowns.count = 0; // the old procedural pines and boulders are gone: scenery.js draws the jungle
let builtQ = null, builtKind = null, builtTr = null; // what the world was last built for (v1.76.1: and which map)
function clearWorld() {
  SC.clear();
  for (const c of [...world.children]) { world.remove(c); c.traverse((o) => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); }); } // v1.78.0: parts inside groups too, or every map pick left some behind
  for (const m of worldMats) { m.dispose(); const i = mats.indexOf(m); if (i >= 0) mats.splice(i, 1); }
  for (const t of worldTex) t.dispose();
  worldMats = []; worldTex = [];
}
const DSTEP = 1; // track sample spacing (core DS)
// a low concrete divider between two lanes, from the start to s1
function divider(d, s1, mat) {
  const pos = [], idx = []; const p = new THREE.Vector3(); let row = 0;
  for (let s = 0; ; s += 2) {
    const ss = Math.min(s, s1); sample(tr, ss, O); worldPos(O, d, p); pos.push(p.x, p.y - 0.05, p.z, p.x, p.y + 0.4, p.z);
    if (row > 0) { const a = (row - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } row++; if (ss >= s1) break;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, wlam({ color: mat.color, side: THREE.DoubleSide })); m.castShadow = true; world.add(m);
}
// v1.67.6: the finish ramp: one curved plough across the road (the GTA ramp truck), the same surface the physics rides (rampAt):
// curving up along the road, a ridge down the middle, the faces sloping off to the sides; yellow with black chevrons, dark steel back
function ramp(r) {
  const RAMP_L = r.s1 - r.s0; // the finish ramp, or the lower one at a jump
  const NU = 28, NX = 28, pos = [], col = [], idx = [], p = new THREE.Vector3(), RS = {}, Y = new THREE.Color('#f2c200'), K = new THREE.Color('#1d1d1d'), M = new THREE.Color('#3a3f45');
  const put = (s, d, h, c) => { sample(tr, s, O); worldPos(O, d, p); pos.push(p.x, p.y + h + 0.01, p.z); col.push(c.r, c.g, c.b); return pos.length / 3 - 1; };
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NX; j++) { // the riding surface
    const u = i / NU, x = j / NX * 2 - 1, s = r.s0 + u * RAMP_L, d = x * r.w; rampAt(r, s, d, RS);
    put(s, d, RS.h, (u * 2.2 + Math.abs(x) * 1.4) % 1 < 0.3 && u > 0.08 ? K : Y); // chevrons pointing up the ramp
    if (i && j) { const a = (i - 1) * (NX + 1) + j - 1, b2 = a + NX + 1; idx.push(a, b2, a + 1, a + 1, b2, b2 + 1); }
  }
  const back = pos.length / 3; // the steel back of the lip, down to the road
  for (let j = 0; j <= NX; j++) { const x = j / NX * 2 - 1; rampAt(r, r.s1 - 1e-6, x * r.w, RS); put(r.s1, x * r.w, RS.h, M); put(r.s1, x * r.w, -0.01, M); if (j) { const a = back + (j - 1) * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }
  for (const x of [-1, 1]) { const sd = pos.length / 3; // the two side skirts
    for (let i = 0; i <= NU; i++) { const s = r.s0 + i / NU * RAMP_L; rampAt(r, s, x * r.w * 0.9999, RS); put(s, x * r.w, RS.h, M); put(s, x * r.w, -0.01, M); if (i) { const a = sd + (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, wlam({ vertexColors: true, side: THREE.DoubleSide })); m.castShadow = true; m.receiveShadow = true; world.add(m);
}
function buildWorld() {
  clearWorld();
  L = tr.len; FIN = finishS(tr); const OPEN = tr.ramps.length ? FIN + 3 : L; // past the line the barriers stop over the landing area
  const snowy = !!tr.snow, rd = snowy ? snowRoadTex : roadTex, kerbM = snowy ? wlam({ color: '#a9c8e8' }) : wlam({ map: kerbTex }); // v1.70.2: snow: packed-snow road, pale blue edge line, no kerb stripes
  strip(0, L, -tr.halfW, tr.halfW, 0, 1 / ROAD_TILE, wlam({ map: rd, bumpMap: rd, bumpScale: snowy ? 1.4 : 0.6 }), 1); // 1 m steps: smooth slopes and banking
  strip(0, OPEN, -tr.halfW, -tr.halfW + (snowy ? 0.25 : 0.6), 0.015, 1 / 1.2, kerbM, 1);
  strip(0, OPEN, tr.halfW - (snowy ? 0.25 : 0.6), tr.halfW, 0.015, 1 / 1.2, kerbM, 1);
  const grime = wlam({ map: grimeTex, transparent: true, opacity: snowy ? 0 : 1, depthWrite: false, side: THREE.DoubleSide }); // dust and rubber gather at the edges
  strip(0, OPEN, -tr.halfW + 0.6, -tr.halfW + 1.8, 0.008, 1 / 6, grime, 2); strip(0, OPEN, tr.halfW - 0.6, tr.halfW - 1.8, 0.008, 1 / 6, grime, 2);
  if (tr.lanes) { // lanes: a start mark in every lane (staggered), and a low divider between lanes up to the finish
    const lineM = wlam({ color: '#ffffff' }), divM = wlam({ color: '#d8d4cc' });
    for (const l of laneStarts(tr, tr.lanes)) strip(l.s + 1.2, l.s + 2.2, l.c - LANE_W / 2 + 0.1, l.c + LANE_W / 2 - 0.1, 0.02, 1, lineM, 1);
    const capM = wlam({ map: kerbTex });
    for (let i = 1; i < tr.lanes; i++) { const d = -tr.halfW + LANE_W * i; divider(d - 0.12, FIN, divM); divider(d + 0.12, FIN, divM); strip(0, FIN, d - 0.12, d + 0.12, 0.4, 1 / 1.2, capM, 2); } // striped top, easy to see
  } else strip(36, 37.2, -tr.halfW, tr.halfW, 0.02, 1, wlam({ color: '#ffffff' }), 1);
  if (tr.ramps.length) { // the landing area, level with the run-off, and the finish ramps
    strip(OPEN, L, -LAND_W - 2, -tr.halfW, -0.02, 1 / 8, wlam({ color: '#9a8a62' }), 3); strip(OPEN, L, tr.halfW, LAND_W + 2, -0.02, 1 / 8, wlam({ color: '#9a8a62' }), 3);
    for (const r of [...tr.ramps, ...tr.kickers]) ramp(r);
  }
  const finM = wlam({ map: checkTex }); checkTex.repeat.set(1, 1);
  strip(FIN, FIN + 2, -tr.halfW, tr.halfW, 0.02, 0.5, finM, 2);
  if (!tr.kickers.length) for (const j of tr.jumps) strip(j - 0.6, j + 0.6, -tr.halfW, tr.halfW, 0.02, 1 / 1.2, wlam({ map: kerbTex }), 0.6); // a painted stripe on the crest of each jump (flat paint: the road itself is smooth)
  
  function wall(side) {
    const pos = [], uv = [], idx = []; const p = new THREE.Vector3(); let row = 0;
    let prevFree = false;
    for (let s = 0; s <= OPEN; s += 2) {
      sample(tr, s, O); worldPos(O, side * (tr.halfW + 0.05), p);
      const u = -side * s / 10, free = !(tr.edge && tr.edge[Math.min(tr.n - 1, Math.round(s / DSTEP))] === side) && !(tr.bridge && tr.bridge.some(([b0, b1]) => s >= b0 && s <= b1)); // no board on the bridge: the steel railing stands there (v1.50) // launch maps: no barrier where the curved ramp is
      const ext = Math.max(0, wallTopAt(tr, s) - WALL_TOP); // v1.48: taller along the landing of each jump (same height the physics uses); the extra is plain concrete
      const topY = tr.snow ? WALL_TOP : 0.9; // the ski map: a brick-height wall, not the tall board
      pos.push(p.x, p.y - 1.5, p.z, p.x, p.y + topY, p.z, p.x, p.y + topY, p.z, p.x, p.y + topY + ext, p.z); uv.push(u, 0, u, 1, u, 0.3, u, 0.3); // v1.49.1: the extra height sits ON TOP of the sign as its own plain-concrete strip (v1.48 ran the texture backwards over it: mirrored letters)
      if (row > 0 && free && prevFree) { const a = (row - 1) * 4; idx.push(a, a + 4, a + 1, a + 1, a + 4, a + 5, a + 2, a + 6, a + 3, a + 3, a + 6, a + 7); }
      row++; prevFree = free;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, wlam({ map: tr.snow ? brickWallTex : wallTex, side: THREE.DoubleSide })); m.receiveShadow = true; world.add(m);
  }
  wall(-1); wall(1);
  if (tr.edge) { // launch maps: the bobsleigh wall on the outside of every corner (the road curves up into a quarter circle, then goes straight up)
    const R = RAMP_R, N = 11, rampM = wlam({ map: kerbTex, side: THREE.DoubleSide });
    for (const side of [-1, 1]) {
      for (let i = 0; i < tr.n;) {
        if (tr.edge[i] !== side) { i++; continue; }
        let j = i; while (j < tr.n && tr.edge[j] === side) j++;
        const s0 = i * DSTEP, s1 = Math.min(OPEN, (j - 1) * DSTEP), pos = [], uv = [], idx = []; const p = new THREE.Vector3(); let row = 0;
        for (let s = s0; s <= s1 + 1e-6 || row < 2; s += 1) {
          const ss = Math.min(s, s1), k = tr.edgeK[Math.min(tr.n - 1, Math.round(ss / DSTEP))]; sample(tr, ss, O); // the same ramp height the physics uses
          for (let q = 0; q < N; q++) { // N - 1 points round the quarter circle, then the top of the straight-up part
            const th = (Math.min(q, N - 2) / (N - 2)) * Math.PI / 2, dProf = tr.halfW - R + R * Math.sin(th), yProf = q === N - 1 ? R + RAMP_WALL : R * (1 - Math.cos(th)); // flush with the road at the start
            const d = tr.halfW - (tr.halfW - dProf) * k; worldPos(O, side * d, p); pos.push(p.x, p.y + yProf * k + 0.02, p.z); uv.push(yProf / (R + RAMP_WALL), ss / 1.2);
          }
          if (row > 0) for (let q = 0; q < N - 1; q++) { const a = (row - 1) * N + q, b = row * N + q; idx.push(a, a + 1, b, a + 1, b + 1, b); }
          row++; if (ss >= s1) break;
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
        const m = new THREE.Mesh(g, rampM); m.receiveShadow = true; world.add(m);
        i = j;
      }
    }
  }
  
  function banner(s, text, color) {
    sample(tr, s, O); const a = new THREE.Vector3(), b = new THREE.Vector3();
    worldPos(O, -tr.halfW - 0.4, a); worldPos(O, tr.halfW + 0.4, b);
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
  function gateAt(s, text, color, finish) { sample(tr, s, O); const a = new THREE.Vector3(), b = new THREE.Vector3(); worldPos(O, -tr.halfW - 0.4, a); worldPos(O, tr.halfW + 0.4, b); const r = SC.gate(world, finish, a, b, tr.halfW, text, color); if (r) worldTex.push(r.tex); return r; }
  if (!gateAt(36.6, 'START', '#0f6b45', false)) banner(36.6, 'START', '#0f6b45'); // the old flat banner is the fallback if the models fail to load
  if (!gateAt(FIN + 1, 'FINISH', '#c0261a', true)) banner(FIN + 1, 'FINISH', '#c0261a');
  strip(0, OPEN, -tr.halfW, tr.halfW, 0.012, 1 / 30, wlam({ map: SC.shadeTexture(), transparent: true, opacity: SCN() === 'snow' ? 0.5 : SCN() === 'coast' ? 0.3 : 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 2); // sun through the leaves
  
  // terrain
  minX = 1e9; maxX = -1e9; minZ = 1e9; maxZ = -1e9;
  for (let i = 0; i < tr.n; i++) { minX = Math.min(minX, tr.px[i]); maxX = Math.max(maxX, tr.px[i]); minZ = Math.min(minZ, tr.pz[i]); maxZ = Math.max(maxZ, tr.pz[i]); }
  minX -= 140; maxX += 140; minZ -= 140; maxZ += 140;
  // nearest track point, through a coarse grid of track samples (fast enough for 30 km tracks)
  const GC = 40, gridT = new Map(), gk = (cx, cz) => cx * 100003 + cz;
  for (let i = 0; i < tr.n; i += 3) { const k = gk(Math.floor(tr.px[i] / GC), Math.floor(tr.pz[i] / GC)); let a = gridT.get(k); if (!a) gridT.set(k, a = []); a.push(i); }
  function nearest(x, z) {
    const cx = Math.floor(x / GC), cz = Math.floor(z / GC); let bd = Infinity, bi = -1;
    for (let ring = 0; ring <= 8; ring++) {
      for (let dx = -ring; dx <= ring; dx++) for (let dz = -ring; dz <= ring; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
        const a = gridT.get(gk(cx + dx, cz + dz)); if (!a) continue;
        for (const i of a) { const ex = tr.px[i] - x, ez = tr.pz[i] - z, d = ex * ex + ez * ez; if (d < bd) { bd = d; bi = i; } }
      }
      if (bi >= 0 && Math.sqrt(bd) < ring * GC) break; // nothing closer can be further out
    }
    if (bi < 0) { for (let i = 0; i < tr.n; i += 9) { const ex = tr.px[i] - x, ez = tr.pz[i] - z, d = ex * ex + ez * ez; if (d < bd) { bd = d; bi = i; } } }
    return { d: Math.sqrt(bd), i: bi };
  }
  // v1.58 Coast: the sea lies to one side of the start-to-finish line (fixed in the world, so hairpins do not swap it) and beyond the
  // finish; that side falls away to the sea, the other side climbs into mountains. Sea level is just under the finish line.
  const coast = SCN() === 'coast', iF = Math.min(tr.n - 1, Math.round(FIN / DSTEP)), seaY = tr.py[iF] - 1.3;
  const fdx = tr.px[iF] - tr.px[0], fdz = tr.pz[iF] - tr.pz[0], fl = Math.hypot(fdx, fdz) || 1, seaW = [-fdz / fl, fdx / fl]; // left of the overall run
  const iF2 = Math.max(0, iF - 10), tfx = tr.px[iF] - tr.px[iF2], tfz = tr.pz[iF] - tr.pz[iF2], tfl = Math.hypot(tfx, tfz) || 1; // direction of travel at the finish
  function groundAt(x, z) {
    const { d, i: bi } = nearest(x, z), by = tr.py[bi];
    if (tr.ramps.length && bi * DSTEP > FIN && d < LAND_W + 4) return { d: 0, y: by - 0.4 }; // under the landing area
    const rise = Math.max(0, d - tr.halfW - 4) * 0.22;
    if (coast) {
      const e = Math.max(0, d - tr.halfW - 4), base = by - 1, bump = Math.sin(x * 0.05) * Math.cos(z * 0.04) * Math.min(1, e / 4);
      const seaward = (x - tr.px[bi]) * seaW[0] + (z - tr.pz[bi]) * seaW[1] > 0, past = bi >= iF - 2 && ((x - tr.px[iF]) * tfx + (z - tr.pz[iF]) * tfz) / tfl > 4;
      if (seaward || past) { // down to the sea: a gentle beach near sea level, a steep cliff higher up; never more than 50 m below the road
        const above = base - seaY, drop = e * (0.05 + 0.55 * Math.min(1, Math.max(0, (above - 2) / 18))) + (past ? e * 0.08 : 0);
        return { d, y: Math.max(seaY - 4, base - Math.min(drop, 50, above + 4)) + bump * 0.6, coast: 'sea', by };
      }
      return { d, y: base + Math.min(e * 0.42, 170) + bump * 4 + Math.sin(x * 0.011 + z * 0.017) * Math.min(1, e / 30) * 12, coast: 'land', by };
    }
    return { d, y: by - 1 + Math.min(rise, 30) + Math.sin(x * 0.05) * Math.cos(z * 0.04) * Math.min(1, rise / 4) * 3 };
  }
  // terrain: 400 m tiles, only where the track passes (a long track gets more tiles, not coarser ones)
  {
    const TILE = 400, SEG = 50, tiles = new Set();
    for (let i = 0; i < tr.n; i += 20) for (const ox of [-180, 0, 180]) for (const oz of [-180, 0, 180]) tiles.add(`${Math.floor((tr.px[i] + ox) / TILE)},${Math.floor((tr.pz[i] + oz) / TILE)}`);
    const [c1, c2, c3] = SC.groundColors(SCN()), soil = SC.soilColor(SCN()), c = new THREE.Color(); // the scene's ground colours; soil by the road
    const cSand = new THREE.Color(SC.LOOK.coast.sand), cWet = new THREE.Color('#c9b07a'), cRock = new THREE.Color(SC.LOOK.coast.rock), cRockHi = new THREE.Color(SC.LOOK.coast.rockHi);
    const mat = wlam({ vertexColors: true, map: SC.groundTexture(SCN()) });
    const tint = (x, z, r) => { // the ground's colour at a point
        const patch = Math.sin(x * 0.013 + z * 0.007) * Math.cos(z * 0.011 - x * 0.004); // big soft patches, so the hills are not one flat colour
        c.copy(c1).lerp(c2, Math.min(1, Math.max(0, (r.d - 8) / 40)) * 0.45 + Math.max(0, patch) * 0.35 + Math.random() * 0.1).lerp(c3, Math.max(0, -patch) * 0.5); c.lerp(soil, Math.max(0, 1 - Math.max(0, r.d - tr.halfW) / 5) * 0.8);
        if (coast) { // sand by the sea, bare rock high on the mountains
          const high = r.y - (r.by - 1);
          if (r.y < seaY + 2.2) c.copy(cSand).lerp(cWet, Math.max(0, Math.min(1, (seaY + 0.6 - r.y) / 1.2)) * 0.6);
          else if (r.y < seaY + 4) c.lerp(cSand, (seaY + 4 - r.y) / 1.8);
          if (r.coast === 'land' && high > 18) c.lerp(cRock, Math.min(0.85, (high - 18) / 30)).lerp(cRockHi, Math.max(0, Math.min(0.6, (high - 60) / 60)));
        }
    };
    groundInfo = { groundAt, tiles, TILE, mat, meshes: [], c, tint, c1, c2, coast: coast && { seaY, seaW, fx: tr.px[iF], fz: tr.pz[iF], tx: tfx / tfl, tz: tfz / tfl } }; // v1.77.1: for the menu's drone flight
    for (const t of tiles) {
      const [tx, tz] = t.split(',').map(Number), g = new THREE.PlaneGeometry(TILE, TILE, SEG, SEG); g.rotateX(-Math.PI / 2);
      const pa = g.attributes.position; const cols = new Float32Array(pa.count * 3);
      for (let i = 0; i < pa.count; i++) {
        const x = pa.getX(i) + (tx + 0.5) * TILE, z = pa.getZ(i) + (tz + 0.5) * TILE; const r = groundAt(x, z);
        pa.setXYZ(i, x, r.y, z); tint(x, z, r);
        cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3)); g.computeVertexNormals(); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; world.add(m); groundInfo.meshes.push(m); // each tile is culled on its own when out of view
    }
  }
  if (tr.scenery || tr.bridge) buildMisty({ tr, world, sample, worldPos, strip, wlam, groundAt, SC, kerbTex, roadTex, worldTex, quality: S.quality }); // v1.50: Misty Pass dressing
  if (coast) { // the sea, the road turning to sand for the beach finish, and the backdrop's sea arc turned to face the sea
    SC.sea(world, tr.px[iF], tr.pz[iF], seaY, 7000); SC.orientCoast(seaW);
    const sandM = (o) => wlam({ map: SC.sandTex(), transparent: true, opacity: o, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
    strip(Math.max(0, FIN - 70), Math.max(0, FIN - 35), -tr.halfW - 0.2, tr.halfW + 0.2, 0.02, 1 / 6, sandM(0.45), 1);
    strip(Math.max(0, FIN - 35), L, -tr.halfW - 0.2, tr.halfW + 0.2, 0.022, 1 / 6, sandM(0.97), 1);
  }
  SC.build({ tr, groundAt, world, kind: SCN(), quality: S.quality, seaY: coast ? seaY : undefined }); builtQ = S.quality; builtKind = SCN(); builtTr = tr; // jungle plants, in chunks along the track
  buildTrackside(groundAt);
}

// ---------- trackside: crash padding, warning signs, huts, rocks, spectators (art pass 2) ----------
const SIDE = { bag: new THREE.BoxGeometry(0.4, 0.8, 1.7), rock: new THREE.DodecahedronGeometry(1, 0), body: new THREE.CapsuleGeometry(0.17, 0.5, 3, 6), head: new THREE.SphereGeometry(0.13, 8, 6) };
function instanced(geom, color, count) { const m = new THREE.InstancedMesh(geom, wlam({ color }), Math.max(1, count)); m.count = 0; m.castShadow = true; m.receiveShadow = true; world.add(m); return m; }
function chevronTex(dir) { return tex(128, 128, (g) => { g.fillStyle = '#f5c400'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#111'; g.lineWidth = 8; g.strokeRect(5, 5, 118, 118); g.fillStyle = '#111'; g.beginPath(); if (dir > 0) { g.moveTo(26, 52); g.lineTo(70, 52); g.lineTo(70, 30); g.lineTo(106, 64); g.lineTo(70, 98); g.lineTo(70, 76); g.lineTo(26, 76); } else { g.moveTo(102, 52); g.lineTo(58, 52); g.lineTo(58, 30); g.lineTo(22, 64); g.lineTo(58, 98); g.lineTo(58, 76); g.lineTo(102, 76); } g.fill(); }); }
function buildTrackside(groundAt) {
  const o = {}, p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), m = new THREE.Matrix4(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  const yaw = (tx, tz) => q.setFromAxisAngle(up, Math.atan2(-tz, tx)); // a box's x axis is along the track
  const quality = S.quality === 'lite' ? 0.25 : S.quality === 'low' ? 0.4 : S.quality === 'medium' ? 0.7 : 1;
  // 2. a yellow arrow board before each run of corners, on the outside of the bend
  let lastWarn = -999, inCorner = false;
  for (let s = 80; s < FIN - 30; s += 3) {
    sample(tr, s, o); const hard = Math.abs(o.kap) > 0.04;
    if (hard && !inCorner && s - lastWarn > 90) {
      const at = Math.max(50, s - 38); sample(tr, at, o); worldPos(o, -Math.sign(trackKapAt(s)) * (tr.halfW + 0.9), p);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), wlam({ color: '#333' })); post.position.set(p.x, p.y - 0.2, p.z); world.add(post);
      const board = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), wlam({ map: chevronTex(Math.sign(trackKapAt(s))), side: THREE.DoubleSide })); worldTex.push(board.material.map);
      board.position.set(p.x, p.y + 1.0, p.z); board.rotation.y = Math.atan2(o.tx, o.tz) + Math.PI; world.add(board); lastWarn = s;
    }
    inCorner = hard;
  }
  // 3. start hut and finish tower
  const hutM = wlam({ color: '#e6e1d3' }), roofM = wlam({ color: '#9b2d2d' }), glassM = wlam({ color: '#223645' });
  const hut = (s, side, w, h, d) => {
    sample(tr, s, o); worldPos(o, side * (tr.halfW + 7.5), p); const g = groundAt(p.x, p.z).y; const ry = Math.atan2(o.tx, o.tz) + Math.PI / 2;
    const mk = (geom, mat, x, y, z) => { const b = new THREE.Mesh(geom, mat); b.position.set(p.x, g + y, p.z); b.rotation.y = ry; b.translateX(x); b.translateZ(z); b.castShadow = b.receiveShadow = true; world.add(b); return b; };
    mk(new THREE.BoxGeometry(w, h, d), hutM, 0, h / 2, 0); mk(new THREE.BoxGeometry(w + 0.6, 0.25, d + 0.6), roofM, 0, h + 0.12, 0);
    const win = mk(new THREE.BoxGeometry(w * 0.6, h * 0.35, 0.05), glassM, 0, h * 0.62, side > 0 ? -d / 2 - 0.03 : d / 2 + 0.03); void win;
  };
  const placeHut = (s, side) => { sample(tr, s, o); worldPos(o, side * (tr.halfW + 7.5), p); const gy = groundAt(p.x, p.z).y; worldPos(o, 0, m3); SC.prop(world, 'Hut', p.x, gy, p.z, Math.atan2(-(m3.x - p.x), -(m3.z - p.z))); }; // the window faces the road
  const m3 = new THREE.Vector3();
  if (!SC.ready()) { hut(30, -1, 5, 3, 4); hut(FIN - 16, 1, 4, 5.5, 4); } else {
    placeHut(30, -1); placeHut(FIN - 16, 1);
    let lastT = -999, nT = 0; // tyre walls on the outside of the sharpest bends
    for (let s = 70; s < FIN - 40 && nT < 4; s += 3) { sample(tr, s, o); if (Math.abs(o.kap) > 0.045 && s - lastT > 80) { worldPos(o, -Math.sign(o.kap) * (tr.halfW + 2.6), p); SC.prop(world, 'TyreWall', p.x, groundAt(p.x, p.z).y, p.z, Math.atan2(-o.tz, o.tx)); lastT = s; nT++; } }
  }
  // 5. spectators at the start, the finish and behind the padding of the sharpest corners
  const maxP = Math.round(90 * quality), bodies = instanced(SIDE.body, '#ffffff', maxP), heads = instanced(SIDE.head, '#c99a78', maxP); let np = 0;
  const crowd = (s0, s1, n, dMin, dMax) => {
    for (let i = 0; i < n && np < maxP; i++) {
      const s = s0 + Math.random() * (s1 - s0), side = Math.random() < 0.5 ? -1 : 1; sample(tr, s, o); worldPos(o, side * (tr.halfW + dMin + Math.random() * (dMax - dMin)), p);
      const g = groundAt(p.x, p.z).y + 0.55; sc.set(1, 1, 1); q.identity();
      m.compose(p.set(p.x, g, p.z), q, sc); bodies.setMatrixAt(np, m); bodies.setColorAt(np, col.setHSL(Math.random(), 0.65, 0.5));
      m.compose(p.set(p.x, g + 0.62, p.z), q, sc); heads.setMatrixAt(np, m); np++;
    }
  };
  crowd(10, 70, Math.round(14 * quality), 2.5, 9); crowd(FIN - 45, FIN - 3, Math.round(26 * quality), 2.5, 9);
  for (let s = 100, left = 6; s < FIN - 50 && left; s += 6) { sample(tr, s, o); if (Math.abs(o.kap) > 0.05 && Math.random() < 0.3) { crowd(s - 4, s + 4, Math.round(4 * quality), 3, 8); left--; } }
  bodies.count = heads.count = np; for (const mesh of [bodies, heads]) { mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
}
function trackKapAt(s) { const o = {}; sample(tr, s, o); return o.kap; }

// ---------- karts ----------
const KCOL = ['#2bb3c0', '#e8384f', '#ffb000', '#4a7bd8', '#8a5cf0', '#3fbf5a', '#f25fae', '#ff6a1a'];
const HCOL = ['#ffd23f', '#ffffff', '#c7f464', '#ff4d6d', '#9b8cff', '#4dd0e1', '#ff9f1c', '#9be35a'];

// ---- karts (art pass 2): moulded plastic sled, jacketed rider, helmet with visor ----
function roundRect(w, h, r) { const s = new THREE.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; }
function soft(shape, depth, bevel, segs = 2) { return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: segs, curveSegments: 10 }); }
function sledShape() { // seen from above, nose towards +y (it is turned to face -z below)
  const s = new THREE.Shape(); s.moveTo(0, 0.98);
  s.bezierCurveTo(0.26, 0.98, 0.46, 0.72, 0.5, 0.35); s.lineTo(0.5, -0.5); s.bezierCurveTo(0.5, -0.78, 0.3, -0.88, 0, -0.88);
  s.bezierCurveTo(-0.3, -0.88, -0.5, -0.78, -0.5, -0.5); s.lineTo(-0.5, 0.35); s.bezierCurveTo(-0.46, 0.72, -0.26, 0.98, 0, 0.98); return s;
}
const flat = (g) => { g.rotateX(-Math.PI / 2); return g; }; // extruded shapes stand up: depth becomes height, +y becomes -z (forward)
const geo = {
  hull: flat(soft(sledShape(), 0.1, 0.05)), lip: flat(soft(roundRect(0.7, 1.15, 0.18), 0.05, 0.03)),
  back: soft(roundRect(0.62, 0.4, 0.12), 0.05, 0.04), seat: flat(soft(roundRect(0.56, 0.5, 0.14), 0.05, 0.04)),
  wheel: new THREE.LatheGeometry([[0.1, -0.078], [0.15, -0.08], [0.17, -0.058], [0.176, -0.025], [0.176, 0.025], [0.17, 0.058], [0.15, 0.08], [0.1, 0.078]].map(([r, y]) => new THREE.Vector2(r, y)), 22), // rounded tyre
  hub: mergeGeometries([new THREE.LatheGeometry([[0, 0.084], [0.07, 0.084], [0.11, 0.07], [0.11, -0.07], [0.07, -0.084], [0, -0.084]].map(([r, y]) => new THREE.Vector2(r, y)), 16), new THREE.CylinderGeometry(0.03, 0.03, 0.2, 6)]),
  axle: new THREE.CylinderGeometry(0.022, 0.022, 1.0, 8), wing: new THREE.BoxGeometry(0.74, 0.025, 0.2), wingEnd: new THREE.BoxGeometry(0.025, 0.14, 0.22), wingLeg: new THREE.BoxGeometry(0.03, 0.26, 0.03), shoulder: new THREE.SphereGeometry(0.1, 10, 8), band: new THREE.CapsuleGeometry(0.172, 0.05, 4, 12), ring: new THREE.TorusGeometry(0.2, 0.022, 6, 20, Math.PI),
  bumper: new THREE.CapsuleGeometry(0.06, 0.62, 4, 8), plate: new THREE.PlaneGeometry(0.34, 0.2),
  torso: new THREE.CapsuleGeometry(0.17, 0.26, 4, 10), pelvis: new THREE.BoxGeometry(0.4, 0.16, 0.3), neck: new THREE.CylinderGeometry(0.06, 0.07, 0.08, 8),
  helmet: new THREE.SphereGeometry(0.2, 18, 14), visor: new THREE.CylinderGeometry(0.205, 0.205, 0.11, 14, 1, true, -0.95, 1.9), chin: new THREE.BoxGeometry(0.17, 0.07, 0.08), stripe: new THREE.BoxGeometry(0.05, 0.02, 0.4),
  limb: new THREE.CylinderGeometry(0.058, 0.05, 1, 8), thigh: new THREE.CylinderGeometry(0.085, 0.07, 1, 8), shoe: soft(roundRect(0.14, 0.3, 0.05), 0.1, 0.02, 1), glove: new THREE.SphereGeometry(0.065, 8, 6),
  tbar: new THREE.CylinderGeometry(0.018, 0.018, 0.62, 8), stem: new THREE.CylinderGeometry(0.022, 0.022, 0.26, 8), grip: new THREE.CylinderGeometry(0.032, 0.032, 0.13, 8), lever: new THREE.BoxGeometry(0.16, 0.015, 0.03), blob: new THREE.PlaneGeometry(1.8, 2.4),
};
geo.shoe.rotateX(-Math.PI / 2);
// Cartoon riders (art pass 4): big heads, open-face helmets with goggles pushed up, round eyes, mitten gloves, chunky boots
const SPH = (r, w = 12, h = 9) => new THREE.SphereGeometry(r, w, h);
Object.assign(geo, {
  head: SPH(0.27, 18, 14), shell: new THREE.SphereGeometry(0.305, 20, 10, 0, Math.PI * 2, 0, 1.2), rim: new THREE.TorusGeometry(0.288, 0.024, 6, 22).rotateX(Math.PI / 2),
  cup: new THREE.CylinderGeometry(0.085, 0.085, 0.07, 12).rotateZ(Math.PI / 2), lens: new THREE.CylinderGeometry(0.085, 0.085, 0.045, 14).rotateX(Math.PI / 2), strap: new THREE.TorusGeometry(0.268, 0.014, 5, 22).rotateX(Math.PI / 2),
  eye: SPH(0.078, 10, 8), pupil: SPH(0.043, 8, 6), brow: new THREE.BoxGeometry(0.1, 0.026, 0.026), nose: SPH(0.04, 8, 6), cheek: SPH(0.05, 8, 6), mouth: new THREE.TorusGeometry(0.062, 0.013, 5, 10, Math.PI).rotateZ(Math.PI),
  mitt: SPH(0.1, 10, 8), limb2: new THREE.CylinderGeometry(0.078, 0.068, 1, 8), thigh2: new THREE.CylinderGeometry(0.108, 0.088, 1, 8), boot: soft(roundRect(0.16, 0.3, 0.06), 0.11, 0.03, 1),
  spike: new THREE.ConeGeometry(0.06, 0.2, 5), tall: new THREE.ConeGeometry(0.075, 0.26, 5), ear: new THREE.ConeGeometry(0.085, 0.2, 4), fin: new THREE.ConeGeometry(0.13, 0.32, 3), pole: new THREE.CylinderGeometry(0.012, 0.012, 0.32, 5), pom: SPH(0.095, 10, 8), tail: new THREE.CapsuleGeometry(0.06, 0.2, 4, 8),
  arch: new THREE.TorusGeometry(0.215, 0.03, 6, 14, Math.PI), kstripe: new THREE.BoxGeometry(0.11, 0.012, 1.0),
});
geo.boot.rotateX(-Math.PI / 2);
// Eight original characters: skin, hair and a helmet extra. A racer's character follows its colour, so it is the same on every screen.
const CHARS = [
  { skin: '#e8b48a', hair: '#3a2418', extra: 'crest' }, { skin: '#c68a5e', hair: '#1f1a17', extra: 'ears' }, { skin: '#f2c9a5', hair: '#d9822b', extra: 'antenna' }, { skin: '#8d5a3b', hair: '#1b1b1b', extra: 'knot' },
  { skin: '#e0a77d', hair: '#6b3b1f', extra: 'spikes' }, { skin: '#f6d3b3', hair: '#e6c24a', extra: 'tail' }, { skin: '#a3694a', hair: '#2a1a12', extra: 'fin' }, { skin: '#d79d78', hair: '#b02f2f', extra: 'pom' },
];
const pupilM = lam({ color: '#14161a' });
// What the helmet carries, as baked parts in the upper body's frame (x, y, z of the head's top is about y 0.98)
function helmetExtra(kind, hair, col) {
  const T = 0.98, B = -0.05;
  switch (kind) {
    case 'crest': return [-0.14, 0, 0.14].map((z, i) => [geo.tall, hair, 0, T + 0.02 - i * 0.01, B + z - 0.02, 0.18 - i * 0.1, 0, 0]);
    case 'ears': return [-1, 1].map((sx) => [geo.ear, hair, sx * 0.16, T - 0.04, B, 0, 0, -sx * 0.35]);
    case 'antenna': return [[geo.pole, '#444', 0, T + 0.1, B], [geo.pom, hair, 0, T + 0.27, B]];
    case 'knot': return [[geo.pom, hair, 0, T + 0.07, B + 0.1], [geo.rim, hair, 0, T - 0.02, B + 0.1, 0, 0, 0, 0.25, 0.4, 0.25]];
    case 'spikes': return [0, 1, 2, 3, 4].map((i) => { const a = i * 1.2566; return [geo.spike, hair, Math.sin(a) * 0.12, T - 0.02, B + Math.cos(a) * 0.12, Math.cos(a) * 0.45, 0, -Math.sin(a) * 0.45]; });
    case 'tail': return [[geo.tail, hair, 0, 0.76, B + 0.37, 0.5, 0, 0], [geo.pom, col, 0, 0.86, B + 0.3, 0, 0, 0, 0.55, 0.55, 0.55]];
    case 'fin': return [[geo.fin, col, 0, T + 0.02, B + 0.08, 0.1, 0, 0, 0.3, 1, 1]];
    default: return [[geo.pom, col, 0, T + 0.06, B]]; // 'pom'
  }
}
const darkM = lam({ color: '#1b1b1b' }), rimM = lam({ color: '#d9d9d9' }), shoeM = lam({ color: '#f2f2f2' }), pantsM = lam({ color: '#23272c' }), skinM = lam({ color: '#c99a78' }), seatM = lam({ color: '#202428' });
const visorM = lam({ color: '#0e1a24' }), helmetM = lam({ color: '#f4f4f4' }), glovM = lam({ color: '#15181b' }), whiteM = lam({ color: '#ffffff' });
const blobM = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false });
// Which of the eight riders a racer is: online it comes from the server, solo you pick yours and the bots get a spread of the others.
const charOf = (k, i, me) => { const mine = cleanChar(+S.char || 0); if (k.char !== undefined) return k.char; if (me) return mine; const c = (i * 3 + 1) % 8; return c === mine ? (c + 1) % 8 : c; };
const modelsIn = loadModels(); modelsIn.then(() => { if (GAME === 'gravity') { loadKart(myKart()); loadKart('ski'); setTimeout(() => KARTS.forEach((K) => loadKart(K.id)), 1500); } }); // yours first // Blender kart and riders; until they arrive (or if they fail) the built-in kart is used. v1.67: then the Garage karts, in the background (bots drive them too)
const kartIdOf = (k, i, me) => (GAME !== 'gravity' ? 'toy' : tr.snow && kartLoaded('ski') ? 'ski' : k.kart || (me ? myKart() : botKart(k.name || 'Bot ' + i))); // v1.67: online karts bring theirs; bots pick from their name
const kartColor = (k, i, me) => (k.color !== undefined ? COLORS[k.color] : me ? '#ff6a1a' : KCOL[i % KCOL.length]); // online karts bring their colour

const _Y = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();
function setLimb(m, a, b) { _d.subVectors(b, a); const len = _d.length() || 1e-3; m.position.addVectors(a, b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(_Y, _d.divideScalar(len)); m.scale.set(1, len, 1); }
function numberPlate(n) { const t = tex(64, 40, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 40); g.fillStyle = '#111'; g.font = '700 30px Barlow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 32, 22); }); return new THREE.MeshLambertMaterial({ map: t }); }
// Static pieces are baked into one geometry per part group (colours stored per vertex), so a kart costs about 8 draw calls instead of 37.
// Graphics build 3: clear-coated plastic for the sled body and helmet, metal rims, a glossy dark visor.
// Low quality keeps the cheap matte material (phones).
const glossHi = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 0.75 }), metalHi = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.9, roughness: 0.22, envMapIntensity: 1.1 });
const visorHi = new THREE.MeshPhysicalMaterial({ color: '#0e1620', metalness: 0.6, roughness: 0.05, clearcoat: 1, envMapIntensity: 1.6 });
const shiny = () => !lowQ();
const kartMat = lam({ vertexColors: true }), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
function bake(parts) {
  const list = parts.map(([geom, color, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1]) => {
    let g = geom.index ? geom.toNonIndexed() : geom.clone();
    g.applyMatrix4(_m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz)));
    g.deleteAttribute('uv'); const n = g.attributes.position.count, c = new THREE.Color(color), arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3)); return g;
  });
  const out = mergeGeometries(list); list.forEach((g) => g.dispose()); return out;
}
// The rider (v1.42.0; v1.57: the Chaos Club mascot wearing the racer's chosen head item): in the racer's colour, sitting in the seat with its legs forward under the hood.
// It sits inside `upper`, so the spring, lean and tuck animation below moves it like the old rider; its own arms are hidden and the kart's arms reach the bar.
const RIDE = { scale: 0.8, y: -0.36, z: 0.02, leg: Math.PI / 2 };
function buddyRider(col, hat = 3) {
  const b = makeBuddy(col, hat, !shiny(), !lowQ());
  for (const l of b.legs) l.rotation.x += RIDE.leg;
  for (const a of b.arms) a.visible = false;
  b.root.scale.setScalar(RIDE.scale); b.root.position.set(0, RIDE.y, RIDE.z);
  b.eyes.forEach((e) => { e.userData.bx = e.position.x; e.userData.k = 0.25; }); // the eyes look the way you steer
  const upper = new THREE.Group(); upper.add(b.root);
  return { upper, pupils: b.eyes, buddy: b };
}
const dropKart = (m) => { scene.remove(m); if (m.userData.buddy) disposeBuddy(m.userData.buddy); }; // the Buddy's meshes are its own
// The same kart built from the Blender models. Pieces keep the names and positions the animation below relies on (upper, bar, lever, pupils).
function glbKart(k, i, player, col) {
  const ch = charOf(k, i, player), g = new THREE.Group(), m = buildKartModel(ch, col, !shiny(), kartIdOf(k, i, player)), r = buddyRider(col, ch);
  m.parts.forEach((p) => g.add(p)); g.add(r.upper); g.userData.buddy = r.buddy;
  const plate = new THREE.Mesh(geo.plate, numberPlate(i + 1)); plate.position.set(0, 0.36, -0.94); plate.rotation.set(-0.5, Math.PI, 0); g.add(plate);
  const armGeo = bake([[geo.limb2, col, 0, 0, 0]]);
  const arms = [-1, 1].map((sx) => { const a = new THREE.Mesh(armGeo, kartMat); a.castShadow = true; g.add(a); return { arm: a, shoulder: new THREE.Vector3(sx * 0.21, 0.4, -0.05), glove: { position: new THREE.Vector3(sx * 0.36, 0.03, 0.02) } }; });
  arms.forEach((a, n) => { const gp = m.bar?.getObjectByName(n ? 'GripR' : 'GripL'); if (gp) a.glove = { position: gp.position.clone() }; }); // v1.67.2: Garage karts have a steering wheel; the hands go where the model says
  g.userData.bar = m.bar; g.userData.lever = m.lever; g.userData.upper = r.upper; g.userData.arms = arms; g.userData.pupils = r.pupils; g.userData.wheels = m.wheels || []; g.userData.steers = m.steers || []; g.userData.tilts = m.tilts || []; g.userData.wheelR = m.wheelR || 0.24; g.userData.spin = 0; // v1.67.5
  const blob = new THREE.Mesh(geo.blob, blobM); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03; g.add(blob); g.userData.blob = blob;
  if (k.name && !player) g.userData.label = nameLabel(k.name, col, g);
  scene.add(g); return g;
}
function kartMesh(k, i, player) {
  const col = kartColor(k, i, player);
  if (modelsReady() && buddyReady()) return glbKart(k, i, player, col);
  const g = new THREE.Group(), mesh = (geom, mat = kartMat, parent = g) => { const m = new THREE.Mesh(geom, mat); m.castShadow = true; parent.add(m); return m; };
  const R = Math.PI / 2;
  const legs = [-1, 1].flatMap((sx) => {
    const hip = new THREE.Vector3(sx * 0.13, 0.42, 0.42), knee = new THREE.Vector3(sx * 0.14, 0.64, -0.08), foot = new THREE.Vector3(sx * 0.13, 0.5, -0.58), t = new THREE.Mesh(), u = new THREE.Mesh();
    setLimb(t, hip, knee); setLimb(u, knee, foot); const eul = (m) => new THREE.Euler().setFromQuaternion(m.quaternion);
    return [[geo.thigh2, '#23272c', t.position.x, t.position.y, t.position.z, eul(t).x, eul(t).y, eul(t).z, 1, t.scale.y, 1], [geo.limb2, '#23272c', u.position.x, u.position.y, u.position.z, eul(u).x, eul(u).y, eul(u).z, 1, u.scale.y, 1], [geo.boot, '#f6f6f6', sx * 0.13, 0.4, -0.66]];
  });
  const WP = [[-0.56, -0.62], [0.56, -0.62], [-0.56, 0.64], [0.56, 0.64]], hi = shiny();
  const tyres = WP.map(([x, z]) => [geo.wheel, '#191919', x, 0.17, z, 0, 0, R, 1.1, 1.15, 1.1]), hubs0 = WP.map(([x, z]) => [geo.hub, '#cfd3d8', x, 0.17, z, 0, 0, R, 1.1, 1.15, 1.1]);
  const hubs = [...hubs0, [geo.bumper, '#d5d9de', 0, 0.24, -0.97, 0, 0, R]]; // chrome front bumper with the rims
  const arches = WP.map(([x, z]) => [geo.arch, col, x, 0.17, z, 0, R, 0]); // wheel arches in the body colour
  const bodyParts = [[geo.hull, col, 0, 0.12, 0], [geo.back, col, 0, 0.55, 0.78, 0.28], [geo.kstripe, '#ffffff', 0, 0.272, -0.4], ...arches];
  const wing = [[geo.wing, '#1b1b1b', 0, 0.86, 0.95, -0.12], [geo.wingEnd, col, -0.38, 0.84, 0.95], [geo.wingEnd, col, 0.38, 0.84, 0.95], [geo.wingLeg, '#1b1b1b', -0.2, 0.73, 0.9], [geo.wingLeg, '#1b1b1b', 0.2, 0.73, 0.9]]; // rear wing
  const axles = [[geo.axle, '#4a4d52', 0, 0.16, -0.62, 0, 0, R], [geo.axle, '#4a4d52', 0, 0.16, 0.64, 0, 0, R]];
  bodyParts.push(...wing);
  const matteParts = [...axles, [geo.lip, '#1b1b1b', 0, 0.2, 0.1], [geo.seat, '#202428', 0, 0.27, 0.4], [geo.pelvis, '#23272c', 0, 0.4, 0.42], ...tyres, ...legs];
  if (hi) { mesh(bake(bodyParts), glossHi); mesh(bake(matteParts)); mesh(bake(hubs), metalHi); } // glossy body, matte rubber and seat, metal rims
  else mesh(bake([...bodyParts, ...matteParts, ...hubs]));
  const plate = new THREE.Mesh(geo.plate, numberPlate(i + 1)); plate.position.set(0, 0.36, -0.94); plate.rotation.set(-0.5, Math.PI, 0); g.add(plate);
  // rider: hip is the pivot of `upper`, so the body leans and tucks as one
  const upper = new THREE.Group(); upper.position.set(0, 0.46, 0.44); g.add(upper);
  const ch = CHARS[charOf(k, i, player) % CHARS.length], HY = 0.68, HZ = -0.05;
  const suit = [[geo.shoulder, col, -0.21, 0.4, -0.04, 0, 0, 0, 1.15, 1, 1.1], [geo.shoulder, col, 0.21, 0.4, -0.04, 0, 0, 0, 1.15, 1, 1.1], [geo.torso, col, 0, 0.27, 0.02, -0.25, 0, 0, 1.3, 1, 0.95], [geo.band, '#ffffff', 0, 0.3, 0.0, -0.25, 0, 0, 1.32, 1, 0.97]];
  const face = [[geo.head, ch.skin, 0, HY, HZ], [geo.nose, ch.skin, 0, HY - 0.04, HZ - 0.265, 0, 0, 0, 1, 1, 1], [geo.cheek, '#f08c7c', -0.17, HY - 0.06, HZ - 0.19, 0, 0, 0, 1, 0.7, 0.5], [geo.cheek, '#f08c7c', 0.17, HY - 0.06, HZ - 0.19, 0, 0, 0, 1, 0.7, 0.5],
    [geo.eye, '#ffffff', -0.095, HY + 0.02, HZ - 0.245, 0, 0, 0, 1, 1.15, 0.6], [geo.eye, '#ffffff', 0.095, HY + 0.02, HZ - 0.245, 0, 0, 0, 1, 1.15, 0.6],
    [geo.brow, ch.hair, -0.1, HY + 0.115, HZ - 0.235, 0, 0, 0.28], [geo.brow, ch.hair, 0.1, HY + 0.115, HZ - 0.235, 0, 0, -0.28], [geo.mouth, '#7a2b2b', 0, HY - 0.105, HZ - 0.245, 0.15, 0, 0],
    ...helmetExtra(ch.extra, ch.hair, col)];
  const lid = [[geo.shell, col, 0, HY, HZ], [geo.rim, '#f4f4f4', 0, HY + 0.1105, HZ], [geo.cup, col, -0.285, HY - 0.01, HZ], [geo.cup, col, 0.285, HY - 0.01, HZ], [geo.strap, '#262a30', 0, HY + 0.15, HZ],
    [geo.lens, '#ffb21e', -0.11, HY + 0.17, HZ - 0.255, -0.5, 0, 0], [geo.lens, '#ffb21e', 0.11, HY + 0.17, HZ - 0.255, -0.5, 0, 0]]; // helmet in the kart colour, goggles pushed up on the forehead
  if (hi) { mesh(bake(suit), kartMat, upper); mesh(bake(face), kartMat, upper); mesh(bake(lid), glossHi, upper); }
  else { mesh(bake([...suit, ...face, ...lid]), kartMat, upper); }
  const pupils = [-1, 1].map((sx) => { const m = new THREE.Mesh(geo.pupil, pupilM); m.position.set(sx * 0.095, HY + 0.02, HZ - 0.292); m.userData.bx = sx * 0.095; upper.add(m); return m; }); // they look the way you steer
  // steering bar and arms: the arms stretch between the shoulders and the gloves every frame
  const bar = new THREE.Group(); bar.position.set(0, 0.62, -0.08); g.add(bar);
  mesh(bake([[geo.tbar, '#c9ccd1', 0, 0, 0, 0, 0, R], [geo.stem, '#c9ccd1', 0, -0.13, 0], ...[-1, 1].flatMap((sx) => [[geo.grip, '#1b1b1b', sx * 0.36, 0, 0, 0, 0, R], [geo.mitt, '#ffffff', sx * 0.36, 0.03, 0.02]])]), kartMat, bar);
  const armGeo = bake([[geo.limb2, col, 0, 0, 0]]);
  const arms = [-1, 1].map((sx) => ({ arm: mesh(armGeo), shoulder: new THREE.Vector3(sx * 0.21, 0.4, -0.05), glove: { position: new THREE.Vector3(sx * 0.36, 0.03, 0.02) } }));
  const lever = new THREE.Mesh(geo.lever, lam({ color: '#888' })); lever.position.set(0.3, 0.02, -0.07); lever.rotation.y = 0.25; bar.add(lever);
  g.userData.bar = bar; g.userData.lever = lever; g.userData.upper = upper; g.userData.arms = arms; g.userData.pupils = pupils;
  const blob = new THREE.Mesh(geo.blob, blobM); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03; g.add(blob); g.userData.blob = blob;
  if (k.name && !player) g.userData.label = nameLabel(k.name, col, g);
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
const WAc = {};
const tyEls = [1, 0, 3, 2].map((i) => $('ty' + i)); $('tyBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); rspLatch = true; });
const TY_WHEEL = [1, 0, 3, 2]; // tyre index (front +d, front -d, rear +d, rear -d) -> wheel mesh (FL, FR, RL, RR); +d is the kart's right
function kartFrame(k) {
  sample(tr, k.s, O); worldPos(O, k.d, vP);
  const fly = (k.h || 0) > 0.05; if (k.h > 0) vP.y += k.h; // airborne: above the road, nose following the flight path
  vT.set(O.tx, fly ? -O.grade + (k.vy / Math.max(Math.abs(k.v), 1) + O.grade) * 0.45 : -O.grade, O.tz).normalize(); // in the air: mostly the flight path, nose leaning toward the slope it will land on
  const cb = Math.cos(O.bank), sb = Math.sin(O.bank);
  vR.set(-O.tz * cb, -sb, O.tx * cb).normalize();
  vN.crossVectors(vR, vT).normalize();
  if (tr.edge) { // on a bobsleigh wall: lean with the surface (looks only; the sim does the riding)
    wallAt(tr, k.s, k.d, WAc);
    if (WAc.side && WAc.side === Math.sign(k.d) && WAc.sin > 0) {
      const w = k.wall ? 1 : Math.max(0, Math.min(1, 1 - ((k.h || 0) - WAc.fh) / 1.5));
      if (w > 0) { vN.multiplyScalar(1 - w * (1 - WAc.cos)).addScaledVector(vR, -WAc.side * WAc.sin * w).normalize(); vR.crossVectors(vT, vN).normalize(); }
    }
  }
  vF.copy(vT).multiplyScalar(Math.cos(k.psi)).addScaledVector(vR, Math.sin(k.psi)).normalize();
  vX.crossVectors(vF, vN).normalize();
}
const vArmA = new THREE.Vector3(), vArmB = new THREE.Vector3();
// Four-wheel fit (looks only; the sim is still one point): find the road under each wheel, banking included, and sit the kart
// on those four points. It pitches up a kicker and down a drop, rolls with a camber change, and no wheel floats or sinks.
const WHEELS = [[-0.56, -0.62], [0.56, -0.62], [-0.56, 0.64], [0.56, 0.64]]; // x right, z back (the kart faces -z)
const wO = {}, wP = [0, 1, 2, 3].map(() => new THREE.Vector3()), wF = new THREE.Vector3(), wB = new THREE.Vector3(), wL = new THREE.Vector3(), wR = new THREE.Vector3(), wC = new THREE.Vector3(), qT = new THREE.Quaternion();
function wheelFit(k) {
  const c = Math.cos(k.psi), s = Math.sin(k.psi);
  WHEELS.forEach(([x, z], n) => { const f = -z; sample(tr, k.s + f * c - x * s, wO); worldPos(wO, k.d + f * s + x * c, wP[n]); });
  wF.addVectors(wP[0], wP[1]).multiplyScalar(0.5); wB.addVectors(wP[2], wP[3]).multiplyScalar(0.5);
  wL.addVectors(wP[0], wP[2]).multiplyScalar(0.5); wR.addVectors(wP[1], wP[3]).multiplyScalar(0.5);
  vF.subVectors(wF, wB).normalize(); vX.subVectors(wR, wL).normalize();
  vN.crossVectors(vX, vF).normalize(); vF.crossVectors(vN, vX).normalize(); // square the frame up
  wC.copy(wP[0]).add(wP[1]).add(wP[2]).add(wP[3]).multiplyScalar(0.25);
  const lift = Math.max(0, _d.subVectors(vP, wC).dot(vN)); // on a crest the middle of the kart must not sink into the road
  vP.copy(wC).addScaledVector(vN, lift);
}
const UPV = new THREE.Vector3(0, 1, 0), hF = new THREE.Vector3();
function placeKart(k, mesh, t) {
  kartFrame(k);
  const air = (k.h || 0) > 0.05 || k.fallen > 0 || k.wall, flying = (k.h || 0) > 0.05 && !(k.fallen > 0) && !k.wall; // on a bobsleigh wall it leans with the wall instead
  const ud = mesh.userData, dt = ud.lastT ? Math.min(0.1, Math.max(0, t - ud.lastT)) : 1; ud.lastT = t;
  if (!air) wheelFit(k);
  // Pitch has inertia (looks only). On the road the kart pitches with the road, turning at the rate the road's bend and its speed give.
  // In the air nothing can twist it, so it keeps the pitch and the pitch rate it had as it left the crest: it noses over at that rate
  // until it lands, and the springs settle it onto the road.
  if (!flying) {
    const i = Math.max(1, Math.min(tr.n - 2, Math.round(k.s / DSTEP))), g = tr.grade[i], dg = (tr.grade[i + 1] - tr.grade[i - 1]) / (2 * DSTEP);
    ud.pitch = -Math.atan(g); ud.pRate = -dg / (1 + g * g) * k.v * Math.cos(k.psi);
  } else if (k.fly && k.att != null) { // v1.66: the physics now owns the pitch in the air (tuck noses down, upright lifts the nose)
    ud.pitch = k.att;
    hF.set(vF.x, 0, vF.z).normalize(); vF.copy(hF).multiplyScalar(Math.cos(ud.pitch)).addScaledVector(UPV, Math.sin(ud.pitch)).normalize();
    vX.crossVectors(vF, UPV).normalize(); vN.crossVectors(vX, vF).normalize();
  } else if (ud.pitch != null && dt < 1) {
    ud.pitch = Math.max(-0.9, Math.min(0.6, ud.pitch + ud.pRate * dt));
    hF.set(vF.x, 0, vF.z).normalize(); vF.copy(hF).multiplyScalar(Math.cos(ud.pitch)).addScaledVector(UPV, Math.sin(ud.pitch)).normalize();
    vX.crossVectors(vF, UPV).normalize(); vN.crossVectors(vX, vF).normalize();
  }
  mB.makeBasis(vX, vN, vF.clone().negate()); qT.setFromRotationMatrix(mB);
  if (!ud.q || dt >= 1 || dt === 0 && !ud.q) ud.q = qT.clone(); else ud.q.slerp(qT, 1 - Math.exp(-dt * (air ? 14 : 22))); // eased, so a landing settles instead of snapping
  mesh.quaternion.copy(ud.q);
  mesh.position.copy(vP);
  // body roll: leans outward as balance load builds; tips onto its side when the rider falls
  const fallAge = (k.out ? OFF_TIME : FALL_TIME) - k.fallen; // seconds since the kart went over (a fall off the road lasts longer)
  if (k.crash) { if (ud.crashAt == null) ud.crashAt = t; } else ud.crashAt = null; // v1.70.3: a ski crash: the kart barrel-rolls twice, hops, and ends on its side while the rider is thrown clear
  const cAge = ud.crashAt == null ? 0 : t - ud.crashAt, cu = Math.min(1, cAge / 1.4), cE = 1 - (1 - cu) * (1 - cu);
  const roll = k.crash ? (k.fallSide || 1) * (cE * (4 * Math.PI) + Math.min(1, cAge * 3) * 1.45) : k.fallen > 0 ? k.fallSide * Math.min(1.45, fallAge * 5) : -Math.sign(k.yaw) * Math.min(1, k.tip) * 0.22;
  if (k.crash) { mesh.rotateZ(-roll); mesh.position.addScaledVector(vN, 0.35 * Math.min(1, cAge * 3) + Math.sin(cu * Math.PI) * 1.1); }
  else if (roll) { mesh.rotateZ(-roll); if (k.fallen > 0) mesh.position.addScaledVector(vN, 0.35 * Math.min(1, fallAge * 3)); else mesh.position.addScaledVector(vN, Math.abs(Math.sin(roll)) * 0.67); } // v1.62.1: lean on the outer wheel, so the inner side never dips into the road
  mesh.visible = !(k.ghost > 0 && Math.floor(t * 10) % 2 === 0 && !(k === player && S.view === 'pov'));
  const lean = -k.steer * 0.12 * Math.min(1, Math.abs(k.v) / 10);
  const up = mesh.userData.upper, w = ud.wob || (ud.wob = { p: 0, vp: 0, r: 0, vr: 0, sq: 0, vs: 0, lv: k.v, lh: 0, tuck: 0 });
  if (dt > 0 && dt < 1) { // cartoon physics: the rider sits on a spring; braking pitches them forward, speeding up tips them back, bumps and landings squash
    const acc = (k.v - w.lv) / dt; w.lv = k.v;
    w.vp += (-80 * (w.p - Math.max(-0.35, Math.min(0.25, acc * 0.03))) - 7 * w.vp) * dt; w.p += w.vp * dt;
    w.vr += (-70 * (w.r - Math.max(-0.3, Math.min(0.3, -(k.yaw || 0) * k.v * 0.012))) - 6 * w.vr) * dt; w.r += w.vr * dt;
    if (k.bump > 0.3) w.vr += (Math.random() - 0.5) * k.bump * 3; if (w.lh > 0.3 && !((k.h || 0) > 0.05)) w.vs -= Math.min(8, w.lh * 6); w.lh = k.h || 0;
    w.vs += (-150 * w.sq - 10 * w.vs) * dt; w.sq += w.vs * dt;
  }
  w.tuck += ((k.tuck && !(k.fallen > 0) ? -0.85 : 0) - w.tuck) * 0.15;
  up.rotation.z = lean + w.r; up.rotation.x = w.tuck + w.p; up.scale.set(1 - w.sq * 0.4, 1 + w.sq, 1 - w.sq * 0.4); up.position.set(0, 0.46 + up.rotation.x * 0.06, 0.44 + up.rotation.x * 0.06); // tuck: negative x leans the rider FORWARD (the kart faces -z): chest down over the knees, head low over the bar
  if (k.crash) { // the rider flies off sideways, then lies in the snow and slides on behind the kart
    const side = k.fallSide || 1, ru = Math.min(1, cAge / 0.7), re = 1 - (1 - ru) * (1 - ru);
    vS.set(0, 0, 0).addScaledVector(vX, side * 1.3 * re).addScaledVector(vN, -0.1 * re + Math.sin(ru * Math.PI) * 1.3).addScaledVector(vF, -0.9 * re).applyQuaternion(mesh.quaternion.clone().invert()); // out to the side, a hop, a little behind (track frame, turned into the kart's own)
    up.position.add(vS); up.rotation.z += side * 1.4 * re; up.rotation.x = -1.1 * re;
  }
  for (const pu of mesh.userData.pupils) pu.position.x = pu.userData.bx + Math.max(-1, Math.min(1, k.steer)) * 0.03 * (pu.userData.k ?? 1);
  mesh.userData.bar.rotation.y = -k.steer * 0.45; mesh.userData.lever.position.z = -0.07 + k.brake * 0.05;
  if (mesh.userData.wheels?.length) { // v1.67.5: wheels roll with the kart's speed (freewheeling in the air too), front wheels turn with the steering
    const U = mesh.userData; if (dt > 0 && dt < 1) U.spin = (U.spin - k.v * dt / U.wheelR) % (Math.PI * 2);
    for (const wh of U.wheels) wh.rotation.x = U.spin;
    if (U.wheels.length === 4) for (let i = 0; i < 4; i++) { const b = ((k.burst | 0) >> i) & 1, wh = U.wheels[TY_WHEEL[i]]; wh.scale.set(1, b ? 0.78 : 1, b ? 0.78 : 1); } // a burst tyre is a bare, smaller rim
    for (const sn of U.steers) sn.rotation.y = -Math.max(-1, Math.min(1, k.steer)) * 0.38;
  }
  else if (mesh.userData.tilts?.length) { // v1.70.2: skis: the front pair turn with the steering and roll onto their inner edge, like real skis (the rear sliders are fixed)
    const U = mesh.userData, st = Math.max(-1, Math.min(1, k.steer));
    for (const sn of U.steers) sn.rotation.y = -st * 0.34;
    for (const ti of U.tilts) ti.rotation.z = -st * 0.55;
  }
  const bar = mesh.userData.bar; bar.updateMatrix(); up.updateMatrix(); // arms follow the shoulders and the steering gloves
  for (const a of mesh.userData.arms) { a.arm.visible = !k.crash; vArmA.copy(a.shoulder).applyMatrix4(up.matrix); vArmB.copy(a.glove.position).applyMatrix4(bar.matrix); setLimb(a.arm, vArmA, vArmB); }
  mesh.position.addScaledVector(vN, Math.sin(t * 40 + k.id) * 0.006 * Math.min(1, Math.abs(k.v) / 15));
  const blob = mesh.userData.blob; if (blob) { const h = k.h || 0; blob.position.y = 0.03 - h; blob.scale.setScalar(1 / (1 + h * 0.4)); } // shadow stays on the ground in a jump
  const label = mesh.userData.label; if (label) { const dl = mesh.position.distanceTo(camera.position); label.visible = dl < 70; const lw = Math.max(0.6, Math.min(2.2, dl * 0.09)); label.scale.set(lw, lw * 0.25, 1); } // far names are only clutter; up close they shrink so they never cover the screen
}

// ---------- state ----------
let race = null, player = null, online = null, meshes = [], state = 'menu', acc = 0, last = performance.now(), camInit = false, backWas = false, resTimer = 0, fellWas = false, camEase = 0;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), camUp = new THREE.Vector3(0, 1, 0);
// Common setup for a single-player or online race, once race and player are set
function showRace(mode) {
  homeScene(false); partyScene(false); // v1.42.2: the menu's kart and Buddy must not stay on the track
  callerReset();
  stopSpec(); specOff = false;
  $('bChat').hidden = mode !== 'online'; closeChat();
  for (const m of meshes) dropKart(m);
  meshes = race.karts.map((k, i) => kartMesh(k, i, k === player));
  if (race.ghost) meshes.forEach((m, i) => { if (race.karts[i] !== player) ghostLook(m); }); // ghost mode: the others are see-through
  if (tr.snow && !kartLoaded('ski')) { const r0 = race; loadKart('ski').then((ok) => { if (!ok || race !== r0 || !tr.snow) return; for (const m of meshes) dropKart(m); meshes = race.karts.map((k, i) => kartMesh(k, i, k === player)); if (race.ghost) meshes.forEach((m, i) => { if (race.karts[i] !== player) ghostLook(m); }); }); } // v1.70.3: a slow connection started the ski race before the ski kart arrived: swap it in when it does
  state = mode; camInit = false; resTimer = 0; shownOT = -1; finSeq = null; cdLast = null; recStart(); $('rpOpen').hidden = true;
  $('replay').style.display = 'none'; $('mirror').style.visibility = ''; $('rpTags').replaceChildren(); controls.enabled = false; if (finishPlane) finishPlane.visible = false;
  for (const m of balloonMeshes.values()) { scene.remove(m); m.material.dispose(); } balloonMeshes.clear();
  for (const m of slickMeshes.values()) scene.remove(m); slickMeshes.clear();
  setupPowers(mode === 'online' && online.mode === 'powers');
  const balloons = mode === 'online' && online.mode !== 'basic'; // balloon, oil and power-ups modes share the throw button and HUD box
  $('tH').textContent = mode === 'online' && online.mode === 'oil' ? '🛢' : mode === 'online' && online.mode === 'powers' ? '🎁' : '💦';
  const boosts = mode === 'online' && online.boostMax > 0;
  $('tH').style.display = balloons ? 'flex' : 'none'; $('bln').style.display = balloons ? 'block' : 'none';
  $('tBo').style.display = boosts ? 'flex' : 'none'; $('bst').style.display = boosts ? 'block' : 'none';
  for (const q of puffs) q.sprite.visible = false;
  showNet();
  const solo = mode === 'race';
  for (const id of ['bRestart', 'bTune', 'hot']) $(id).style.display = solo ? '' : 'none'; // live overtakes come with chunk 5
  $('again').textContent = solo ? 'Race again' : 'Rematch'; $('resPals').hidden = !solo || GAME !== 'gravity';
  $('toasts').replaceChildren();
  $('res').style.display = 'none'; $('menu').style.display = 'none'; $('tune').style.display = 'none';
  $('hud').style.display = 'block'; $('tools').style.display = 'flex';
  $('touch').style.display = isTouch ? 'block' : 'none';
  AU.init(); callerSpawn(); phone.applyLayout('gravity');
}
// see-through copy of a kart's materials, for ghost mode
function ghostLook(g) {
  const seen = new Map();
  g.traverse((o) => { if (!o.isMesh || o === g.userData.blob) return; let m = seen.get(o.material); if (!m) { m = o.material.clone(); m.transparent = true; m.opacity = 0.42; m.depthWrite = false; seen.set(o.material, m); } o.material = m; o.castShadow = false; });
}
let first = null; // v1.80.0: a new player's first race while it runs (client/first.js)
function newRace() {
  online = null; setTrack(Number(S.track) || 0); splits = new Map();
  race = createRace(tr, first ? { ...S.tune, skill: levelToSkill(FIRST.level) } : S.tune, first ? FIRST.bots : S.tune.bots, { shuffle: true, lanes: S.road === 'lanes' && !(TRACKS[tr.id]?.launch || TRACKS[tr.id]?.snow), ghost: S.ghost === 'on' });
  player = race.karts[race.karts.length - 1]; // the human is the last kart; its grid slot is random
  setupRivals(); startRun();
  showRace('race');
}
function firstRace() { // straight onto Hillside behind one card: no menu, no video
  S.track = FIRST.track; S.assist = 'on'; save(); syncSeg(); // steering assist stays on until they switch it off in Settings
  first = startFirst({ isTouch, $, onGo: () => { AU.init(); race.time = -3; cdLast = null; last = performance.now(); } });
  newRace();
}
function endFirst(place) { // finished (place) or left (0): from now on the normal game, with bots at a level that fits how it went
  if (!first) return; first.end(); first = null; markFirst(); setBotLevel(nextLevel(place));
}
function onlineRace(o) {
  rv = null; clearSays(); // rival bots are a solo thing
  online = o; splits = new Map(); setTrack(o.trackId || 0, { narrow: o.narrow, lanes: o.lanes, length: o.length }); race = o.race; player = race.karts[o.myId]; o.others = S.others === 'behind' ? 'behind' : 'ahead';
  for (const k in keys) keys[k] = false; startRun();
  showRace('online');
  if (tr.snow && skiBriefWanted()) skiBrief(); // online the countdown does not wait: the briefing sits on top until it is skipped or read
}
// Behind the Play with Friends panel: the live scene of the menu it was opened from (a room link: the Chaos Club home scene)
function lobbyScene(src) {
  if (src === 'bump') { homeScene(false); if (!sumo.demoing()) sumo.startDemo(); }
  else if (src === 'home') { homeScene(false); partyScene(true); }
}
const lobbyBg = () => lobby.isOpen() && state === 'menu';
function toMenu() {
  endFirst(0); stopSpec();
  $('bChat').hidden = true; closeChat();
  if (sumo.demoing()) { sumo.stop(); $('bump').classList.remove('live'); }
  homeScene(false); partyScene(false); callerReset();
  state = 'menu'; online = null; showNet(); $('menu').style.display = 'flex'; $('home').style.display = 'none'; $('bump').style.display = 'none'; $('hud').style.display = 'none'; $('tools').style.display = 'none';
  $('touch').style.display = 'none'; $('res').style.display = 'none'; $('cd').style.display = 'none'; $('tune').style.display = 'none';
  homeScene(true); // the Gravity Karts menu shows the start-gate scene
}

// ---------- input ----------
const keys = {};
const lobby = initLobby({ getTune: () => S.tune, onOpen: (src) => { leaveSumoView(); toMenu(); lobbyScene(src); }, onBack: (src) => showSection(src), onRace: (o) => (o.game === 'bumpy' ? startSumoOnline(o) : onlineRace(o)), getBumpy, getChar: () => cleanChar(+S.char || 0), setChar: (c) => { S.char = String(c); save(); syncSeg(); }, onChat: (m) => roomChat(m), getTrack: () => Number(S.track) || 0, onRoom: () => syncGroups(), setBotLevel });
const typing = (e) => e.target instanceof HTMLElement && e.target.matches('input, textarea'); // typing a name or a chat message is not driving
addEventListener('keydown', (e) => {
  if (lobby.isOpen() || typing(e)) return; // the lobby has text boxes: no game shortcuts there
  if (e.code === 'Enter' && state === 'online' && !e.repeat) { e.preventDefault(); openChat(); return; }
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (state === 'sumo') { if (e.code === 'Escape') exitSumo(); return; } // bumper sumo reads its own keys
  if (e.repeat) return;
  if (e.code === 'KeyC') toggleView();
  if (e.code === 'KeyV' && !e.repeat) { S.mirror = S.mirror === 'off' ? 'on' : 'off'; save(); syncSeg(); } // the rear-view mirror on / off
  if (/^Digit[1-6]$/.test(e.code) && (state === 'online' || state === 'race') && !e.repeat) sendEmote(+e.code.slice(5) - 1);
  if ((e.code === 'KeyE' || e.code === 'KeyF') && state === 'online') thrLatch = true; // throw a water balloon (balloon mode)
  const pwrMode = state === 'online' && online?.mode === 'powers';
  if (e.code === 'KeyQ' && pwrMode) thrLatch = true; // power-ups: Q uses the power you hold
  else if ((e.code === 'KeyQ' || e.code === 'KeyX') && state === 'online') bstLatch = true; // boost (X in power-ups mode)
  if (!CG && e.code === 'KeyP') { netOn = !netOn; showNet(); }
  if (e.code === 'KeyO' && netOn && online) { S.others = online.others = online.others === 'ahead' ? 'behind' : 'ahead'; save(); netT = 0; } // compare how other karts are drawn
  if (state === 'online') AU.init(); // a guest's first key press may be what unlocks sound
  if (!CG && e.code === 'KeyT' && state !== 'online') toggleTune();
  if (e.code === 'KeyM') AU.toggle();
  if (e.code === 'Enter' && state === 'menu' && $('menu').style.display !== 'none' && !lobby.isOpen()) startRace(); // not in a friends' room (v1.60.2: the room panel sits in the menu)
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden) { online?.release(); sumo.online()?.release(); } });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; for (const k in tb) tb[k] = false; });
const tb = { tL: false, tR: false, tB: false, tT: false, tH: false, tBo: false, tBk: false };
let thrLatch = false, bstLatch = false, rspLatch = false; // throw and boost presses, kept until the next frame reads them
for (const id of Object.keys(tb)) {
  const el = $(id);
  const on = (e) => { e.preventDefault(); tb[id] = true; el.classList.add('on'); AU.init(); if (id === 'tH') thrLatch = true; if (id === 'tBo') bstLatch = true; };
  const off = (e) => { e.preventDefault(); tb[id] = false; el.classList.remove('on'); };
  el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off);
}
// Mouse aim (balloon mode, PC): the pointer's left-right position aims the throw, a left click throws.
let aimX = 0, mouseAim = false;
addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; aimX = Math.max(-1, Math.min(1, (e.clientX / innerWidth - 0.5) * 2.2)); mouseAim = true; });
addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'mouse' || e.button !== 0 || state !== 'online' || online.mode === 'basic') return;
  if (e.target.closest('button, input, a, .panel, #tools, #touch')) return;
  thrLatch = true;
});
// Tilt steering (this phone) and a paired phone controller (see padlink.js)
const tilt = createTilt();
let padCalAt = 0, padIn = null, padAt = 0, padPrevThrow = 0, padPrevBoost = 0, pad = null;
const input = { steer: 0, brake: 0, tuck: 0, assist: false, throw: 0, boost: 0, aim: 0 };
// v1.47: smooth drawing. The physics moves in steps of 1/120 s, but the screen draws at its own rate, so a frame can land up to a
// step after the newest one, and from frame to frame the karts would move by uneven amounts (a fine stutter, worst at 30 fps).
// Each kart is drawn moved on by the time since its newest step, on its own speed and heading (looks only; the physics is untouched).
const AO = {}, ahead = new Map(); // ahead: solo karts moved for drawing -> their true values, put back before the next physics step
const moveOn = (k, t) => moveOnCore(k, tr, t, AO);
function drawAhead(karts, t) { for (const k of karts) { ahead.set(k, [k.s, k.d, k.psi, k.h]); moveOn(k, t); } }
function undoAhead() { for (const [k, a] of ahead) { k.s = a[0]; k.d = a[1]; k.psi = a[2]; k.h = a[3]; } ahead.clear(); }
const inputs = new Map(); // kart id -> input, as stepRace expects
function readInput() {
  let st = 0, br = 0, tk = 0, bo = 0;
  if (keys.KeyA || keys.ArrowLeft || tb.tL) st -= 1;
  if (keys.KeyD || keys.ArrowRight || tb.tR) st += 1;
  if (keys.KeyS || keys.ArrowDown || keys.Space || tb.tB) br = 1;
  if (keys.ShiftLeft || keys.ShiftRight || tb.tT) tk = 1; // v1.65: Shift only (W/Up read as an engine throttle; there is no engine)
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const gp of pads) {
    if (!gp) continue;
    const ax = gp.axes[0] || 0; if (Math.abs(ax) > 0.12) st = Math.max(-1, Math.min(1, st + ax));
    const lt = gp.buttons[6] ? gp.buttons[6].value : 0; if (lt > 0.1) br = Math.max(br, lt);
    if (gp.buttons[1] && gp.buttons[1].pressed) br = 1;
    if (gp.buttons[2] && gp.buttons[2].pressed) bo = 1; // X: boost
    if ((gp.buttons[7] && gp.buttons[7].value > 0.3) || (gp.buttons[0] && gp.buttons[0].pressed)) tk = 1;
  }
  if (tilt.on && S.tilt === 'on') st = Math.max(-1, Math.min(1, st + tilt.steer));
  const pd = padIn; // a paired phone: steering, brake and tuck; a quiet phone lets go of everything
  if (pd && performance.now() - padAt < PAD_STALE_MS) {
    st = Math.max(-1, Math.min(1, st + pd.steer)); br = Math.max(br, pd.brake); if (pd.tuck) tk = 1; if (pd.boost) bo = 1;
    if (pd.throw && !padPrevThrow) thrLatch = true; if (pd.boost && !padPrevBoost) bstLatch = true; padPrevThrow = pd.throw; padPrevBoost = pd.boost;
  } else { padPrevThrow = padPrevBoost = 0; }
  input.steer = st; input.brake = br; input.tuck = tk; const padLive = !!(pd && performance.now() - padAt < PAD_STALE_MS);
  input.assist = S.assist === 'on' && !padLive; input.analog = padLive || (tilt.on && S.tilt === 'on');
  const pwrQ = online?.mode === 'powers'; // in power-ups mode Q is the power key, not boost
  input.throw = keys.KeyE || keys.KeyF || (pwrQ && keys.KeyQ) || thrLatch ? 1 : 0; thrLatch = false;
  input.aim = online && online.mode === 'balloon' && mouseAim ? aimX * AIM_MAX : 0; // touch and keyboard-only: straight ahead
  input.boost = (keys.KeyQ && !pwrQ) || keys.KeyX || bstLatch || bo ? 1 : 0; bstLatch = false;
  input.respawn = keys.KeyR || rspLatch ? 1 : 0; rspLatch = false; // v1.69.0: R (or the button) = fresh kart after a burst tyre
}

// ---------- audio ----------
const AU = {
  ctx: null, muted: false,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      const C = new (window.AudioContext || window.webkitAudioContext)(); this.ctx = C;
      const buf = C.createBuffer(1, C.sampleRate * 2, C.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.master = C.createGain(); this.master.connect(C.destination);
      const chain = (type, f, q) => { const s = C.createBufferSource(); s.buffer = buf; s.loop = true; const fl = C.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = C.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(this.master); s.start(); return { fl, g }; };
      this.wind = chain('bandpass', 400, 0.6); this.skid = chain('bandpass', 2400, 4);
      // Rolling: hard plastic wheels on concrete. A low rumble with a grainy texture, a hiss that rises with speed,
      // and a clack-clack as the front and back wheels cross each joint between the concrete slabs.
      this.roll = chain('lowpass', 220, 0.9); this.hiss = chain('bandpass', 1400, 1.4);
      this.tex = C.createGain(); this.tex.gain.value = 1; this.roll.g.disconnect(); this.roll.g.connect(this.tex); this.tex.connect(this.master);
      this.lfo = C.createOscillator(); this.lfo.type = 'triangle'; this.lfo.frequency.value = 8; this.lfoG = C.createGain(); this.lfoG.gain.value = 0;
      this.lfo.connect(this.lfoG); this.lfoG.connect(this.tex.gain); this.lfo.start();
      this.buf = buf; this.lastS = null; // the home page plays the Chaos Club Anthem (tracks.home)
      this.music = createMusic(C, C.destination, buf, { tracks: { home: `${import.meta.env.BASE_URL || '/'}music/chaos-club-anthem.mp3` } }); this.music.start(); this.fx = createSfx(C, this.master, buf); this.levels();
    } catch (e) { this.ctx = null; }
  },
  toggle() { this.muted = !this.muted; this.levels(); },
  levels() { // the Music and Sound sliders, and M to mute both
    if (!this.ctx) return; const m = this.muted || document.hidden || this.adMute || crazy.muteAudio ? 0 : 1; // and silence while the tab is hidden, during an ad, or when CrazyGames says mute
    this.master.gain.setTargetAtTime(0.7 * m * (S.sfx ?? 100) / 100, this.ctx.currentTime, 0.05); this.music.setVolume(m * (S.music ?? 60) / 100);
  },
  score() { // which music fits the screen: menus have music, races and matches have only game sounds
    const racing = (state === 'race' || state === 'online') && race && player, vis = (id) => $(id).style.display === 'flex';
    const screen = lobby.isOpen() ? 'lobby' : vis('home') ? 'home' : vis('bump') ? 'bump' : 'menu';
    const theme = state === 'sumo' ? 'bk' : state !== 'menu' ? 'gk' : screen === 'lobby' ? (lobby.game() === 'bumpy' ? 'bk' : 'gk') : { home: 'home', bump: 'bk', menu: 'gk' }[screen];
    if (document.body.dataset.theme !== theme) document.body.dataset.theme = theme; // each game wears its card's colours
    if (!this.music) return; this.music.pump();
    this.music.want(pickSection({ state, screen, results: !!racing && $('res').style.display === 'flex', sumoDone: state === 'sumo' && !$('suEnd').hidden }));
  },
  play(name, ...a) { if (this.fx) this.fx[name](...a); },
  update(k) {
    if (!this.ctx) return; const t = this.ctx.currentTime, v = k ? Math.abs(k.v) : 0;
    this.wind.g.gain.setTargetAtTime(Math.min(0.35, v * v * 0.00045), t, 0.1); this.wind.fl.frequency.setTargetAtTime(300 + v * 45, t, 0.1);
    const ground = k && !(k.h > 0.05) && !(k.fallen > 0); // silent wheels in the air
    this.roll.g.gain.setTargetAtTime(ground ? Math.min(0.55, v * 0.028) : 0, t, ground ? 0.08 : 0.03); this.roll.fl.frequency.setTargetAtTime(140 + v * 9, t, 0.1);
    this.hiss.g.gain.setTargetAtTime(ground ? Math.min(0.16, v * v * 0.00018) : 0, t, 0.1); this.hiss.fl.frequency.setTargetAtTime(900 + v * 38, t, 0.1);
    this.lfo.frequency.setTargetAtTime(4 + v * 0.9, t, 0.2); this.lfoG.gain.setTargetAtTime(ground ? Math.min(0.45, v * 0.02) : 0, t, 0.1); // the grain of the surface
    if (ground && this.lastS !== null && v > 2) { // slab joints every 4.5 m
      const J = 4.5; if (Math.floor(k.s / J) !== Math.floor(this.lastS / J)) { this.clack(0.35 + Math.min(0.4, v * 0.012), 0); this.clack(0.28 + Math.min(0.35, v * 0.01), Math.min(0.12, 1.05 / v)); }
    }
    this.lastS = k ? k.s : null;
    this.skid.g.gain.setTargetAtTime(k && (k.sliding > 0.15 || k.brake > 0.5) && v > 3 ? 0.18 + k.sliding * 0.2 : 0, t, 0.05);
  },
  clack(vol, delay) { // one wheel over a joint: a short knock
    const C = this.ctx, t = C.currentTime + delay;
    const s = C.createBufferSource(); s.buffer = this.buf; const f = C.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 320 + Math.random() * 80; f.Q.value = 2.5; const g = C.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random() * 1.5); s.stop(t + 0.07);
  },
  thump(mag) {
    if (!this.ctx || mag < 0.5) return; const C = this.ctx, t = C.currentTime;
    const s = C.createBufferSource(); s.buffer = this.buf; const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500; const g = C.createGain();
    g.gain.setValueAtTime(Math.min(1, mag * 0.15), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + 0.3);
  }
};

// ---------- UI wiring ----------
// the map buttons come from the track list (v1.50), shortest map first, each with its length, turns and drop
function buildTrackButtons() {
  const seg = document.querySelector('.seg[data-k="track"]'); if (!seg || seg.children.length) return;
  for (const id of byLength()) {
    const b = document.createElement('button'), c = document.createElement('canvas'), n = document.createElement('b'), st = document.createElement('small');
    b.dataset.v = id; b.className = 'ktrk'; b.title = TRACKS[id].blurb; c.width = 240; c.height = 130; c.dataset.tp = id; n.textContent = TRACKS[id].name; st.textContent = statLine(id); // v1.64.1: smaller canvas, route-only drawing
    b.append(c, n, st); seg.append(b);
  }
}
buildTrackButtons();
// v1.60: four big map-group cards (Quick Runs, Big Air, Long Rides, Extreme). Tapping a group picks its map (the last one you chose there,
// else its shortest) and opens that group's map list above the cards; picking a map closes the list again so the mascot shows.
const groupPick = {}; let pickOpen = null;
const roomOn = () => { try { return lobby.isOpen() && lobby.inRoom(); } catch { return false; } }; // v1.60.2: in a friends' room the cards show and pick the room's map
function syncGroups() {
  const room = roomOn(), cur = room ? lobby.roomTrack() : Number(S.track) || 0, g = groupOf(cur); groupPick[g] = cur;
  if (room) { document.querySelectorAll('#menu .ktrk').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.v === cur))); $('menuTrack').textContent = TRACKS[cur].name; $('menuTrackSub').textContent = `Racing with friends · ${statLine(cur)}`; }
  else if ($('menuTrackSub').textContent.startsWith('Racing')) trackText(); // left the room: back to the solo map
  document.querySelectorAll('#mapGroups .kmode').forEach((b) => {
    const on = b.dataset.g === g, n = groupMaps(b.dataset.g).length;
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    b.querySelector('small').textContent = on ? TRACKS[cur].name : `${n} ${n === 1 ? 'map' : 'maps'}`;
    b.title = MAP_GROUPS.find((x) => x.id === b.dataset.g).sub;
  });
}
function openPick(g) {
  pickOpen = g; const p = $('mapPick'); if (!p) return; p.hidden = !g; $('menu').classList.toggle('picking', !!g); if (!g) return; p.dataset.g = g;
  const G = MAP_GROUPS.find((x) => x.id === g); $('mapPickT').textContent = `${G.name} · ${G.sub}`;
  p.querySelectorAll('.ktrk').forEach((b) => { b.hidden = groupOf(+b.dataset.v) !== g; });
}
$('mapGroups')?.addEventListener('click', (e) => {
  const b = e.target.closest('.kmode'); if (!b) return; const g = b.dataset.g;
  if (roomOn()) { // the host picks the room's map; everyone else just sees it
    if (!lobby.isHost()) { toast('Only the host picks the map', true); return; }
    if (groupOf(lobby.roomTrack()) !== g) lobby.setTrack(groupPick[g] ?? groupMaps(g)[0]);
    openPick(pickOpen === g && groupOf(lobby.roomTrack()) === g ? null : g); return;
  }
  if (groupOf(Number(S.track) || 0) !== g) { S.track = groupPick[g] ?? groupMaps(g)[0]; save(); setTrack(S.track); trackText(); syncSeg(); openPick(g); }
  else openPick(pickOpen === g ? null : g);
});
$('mapPickX')?.addEventListener('click', () => openPick(null));
$('mMore')?.addEventListener('click', () => $('gSet').click());
// v1.62: Race options slide out as a drawer; the menu itself shows only the ribbons and hexagon pads
const optDrawer = (on) => { document.querySelector('#menu .kset:not(#lobby)')?.classList.toggle('open', on); $('menu').classList.toggle('opts', on); };
$('optTab')?.addEventListener('click', () => optDrawer(true)); $('optX')?.addEventListener('click', () => optDrawer(false));
function syncSeg() {
  document.body.classList.toggle('slipSolid', S.slipBg === 'solid'); // v1.70.4
  if (S.length !== '1') { S.length = '1'; save(); } // the 3x / 5x length buttons are gone: every map is its own fixed length now
  const launch = !!(TRACKS[Number(S.track) || 0]?.launch || TRACKS[Number(S.track) || 0]?.snow);
  const rr = document.querySelector('.seg[data-k="road"]')?.closest('.krow'); if (rr) rr.style.display = launch ? 'none' : '';
  document.querySelectorAll('.seg[data-k]').forEach((seg) => {
    const k = seg.dataset.k;
    seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(String(S[k]) === b.dataset.v)));
  });
  $('botR').value = S.tune.bots; $('botN').textContent = S.tune.bots; showLevel();
  syncGroups();
}
document.querySelectorAll('.seg[data-k]').forEach((seg) => seg.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (seg.dataset.k === 'track' && roomOn()) { if (lobby.isHost()) lobby.setTrack(+b.dataset.v); else toast('Only the host picks the map', true); openPick(null); return; }
  S[seg.dataset.k] = seg.dataset.k === 'track' ? +b.dataset.v : b.dataset.v; save(); if (['track', 'road', 'length'].includes(seg.dataset.k)) { setTrack(S.track); trackText(); } if (seg.dataset.k === 'track') openPick(null); syncSeg(); if (seg.dataset.k === 'quality') applyQuality(); if (seg.dataset.k === 'scene') { buildWorld(); applyScene(); } if (seg.dataset.k === 'tilt') applyTilt(); if (seg.dataset.k === 'tiltSm' || seg.dataset.k === 'tiltInv') configTilt();
}));
// ---- tilt steering and the phone controller panel ----
function syncTilt() { $('touch').classList.toggle('tilt', tilt.on && S.tilt === 'on'); }
async function applyTilt() { // runs straight from a tap: iPhones only ask for permission inside one
  const msgEl = $('tiltMsg');
  if (S.tilt === 'on') {
    const ok = await tilt.enable();
    if (!ok) { S.tilt = 'off'; save(); syncSeg(); msgEl.textContent = tilt.error; }
    else msgEl.textContent = 'Hold the phone like a wheel. "Straight" is set during the countdown, or tap ⟲ any time.';
  } else { tilt.disable(); msgEl.textContent = ''; }
  syncTilt();
}
if (isTouch) { $('tiltRow').style.display = ''; if (S.tilt === 'on') addEventListener('pointerdown', () => applyTilt(), { once: true }); }
// v1.43.0: the tilt settings (sensitivity, dead zone, smoothing, invert) and the phone screen (landscape, ☰, emote fan, Customize controls)
function configTilt() { tilt.configure({ rangeDeg: +S.tiltRange || 40, deadDeg: +S.tiltDead, smooth: { fast: 1, normal: 0.8, steady: 0.4 }[S.tiltSm] || 0.8, invert: S.tiltInv === 'on' }); $('tiltRangeN').textContent = S.tiltRange; $('tiltDeadN').textContent = S.tiltDead; }
for (const k of ['tiltRange', 'tiltDead']) { $(k).value = S[k]; $(k).addEventListener('input', () => { S[k] = +$(k).value; save(); configTilt(); }); }
configTilt();
if (!CG) initFullscreen();
const phone = initPhone({ isTouch, $, getState: () => state, steerMode: () => (S.tilt === 'on' && tilt.on ? 'tilt' : 'buttons'),
  onSteer: async () => { S.tilt = S.tilt === 'on' ? 'off' : 'on'; save(); syncSeg(); await applyTilt(); } });
$('tLv').addEventListener('pointerdown', (e) => { e.preventDefault(); tilt.calibrate(); });
let padWas = '';
function drawPadQr(code) {
  if (!code) return;
  const url = PAD_URL(code), q = qrcode(0, 'M'); q.addData(url); q.make();
  $('padQr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 0 }); $('padCode').textContent = code; $('padUrl').textContent = url;
}
function padStatus(L) {
  $('padStat').textContent = L.status === 'paired' ? `📱 Phone connected · ${L.direct ? 'direct link' : 'via server'}` : L.status === 'connecting' ? 'Connecting…' : 'Waiting for the phone…';
  $('mPad').textContent = L.status === 'paired' ? '📱 Phone controller: connected' : 'Use a phone as controller';
  if (L.status !== padWas) { if (L.status === 'paired') toast('📱 Phone controller connected', true); else if (padWas === 'paired') { toast('📱 Phone controller disconnected', true); padIn = null; } padWas = L.status; }
}
function openPad() {
  $('padBox').style.display = 'flex';
  if (!pad) pad = padLink('host', { onCode: drawPadQr, onStatus: padStatus, onInput: (a) => { const p = unpackPad(a); if (p) { padIn = p; padAt = performance.now(); } } });
  else { drawPadQr(pad.code); padStatus(pad); }
}
if (!CG) $('mPad').addEventListener('click', openPad);
$('padClose').addEventListener('click', () => { $('padBox').style.display = 'none'; });
$('padCopy').addEventListener('click', () => { navigator.clipboard?.writeText($('padUrl').textContent).then(() => { $('padCopy').textContent = 'Copied'; setTimeout(() => { $('padCopy').textContent = 'Copy link'; }, 1500); }).catch(() => {}); });
$('botR').addEventListener('input', (e) => { S.tune.bots = +e.target.value; $('botN').textContent = S.tune.bots; save(); buildTune(); });
const startRace = () => { const id = Number(S.track) || 0; if (TRACKS[id]?.snow && skiBriefWanted()) skiBrief(() => { if (state === 'menu' && !online) newRace(); }); else newRace(); }; // v1.70.3: a friends' race that starts while the briefing is open is not replaced by a solo race when it closes // the snow map shows its briefing first (skippable)
$('start').addEventListener('click', startRace);
const leaveRace = () => (state === 'online' ? lobby.quit() : toMenu());
// v1.54: on CrazyGames a short ad may play between races (never during one); the SDK decides how often
const adPause = (on) => { AU.adMute = on; AU.levels(); };
const afterAd = (fn) => !ADS ? fn : async () => { await crazy.midgame(adPause); fn(); };
$('again').addEventListener('click', afterAd(() => { noteAgain(); if (state === 'online') lobby.rematch(); else newRace(); }));
$('toMenu').addEventListener('click', afterAd(leaveRace));
$('resPals').addEventListener('click', () => { leaveRace(); lobby.instant(); }); // v1.81.0: after a solo race: a friends' room on the same map
$('bMenu').addEventListener('click', leaveRace);
$('bRestart').addEventListener('click', newRace);
$('bView').addEventListener('click', toggleView);
$('bTune').addEventListener('click', toggleTune);
function toggleView() { S.view = S.view === 'chase' ? 'pov' : 'chase'; save(); syncSeg(); }
function toggleTune() { const t = $('tune'); t.style.display = t.style.display === 'flex' ? 'none' : 'flex'; }
const TUNE_ROWS = [
  ['slope', 'Gravity strength', 0.6, 2.2, 0.05], ['grip', 'Tyre grip', 0.5, 1.6, 0.05], ['drag', 'Air drag', 0.3, 2, 0.05],
  ['brake', 'Brake power', 0.4, 2, 0.05], ['skill', 'Bot skill', 0.4, 1.1, 0.01], ['rub', 'Kart rub (1 = real)', 0, 1, 0.05], ['tyre', 'Tyre heat (0 = off)', 0, 2, 0.05], ['skiSteer', 'Ski steer (snow map)', 0.5, 1.6, 0.05], ['bots', 'Bots (next race)', 0, 7, 1]
];
// v1.68.1: Bot level 1-10 in the menu and the room lobby; it sets the same Bot skill the Tuning panel has
function botsFollowSkill() { if (race) for (const kk of race.karts) if (kk.isBot) kk.skill = S.tune.skill * (0.92 + (kk.id % 3) * 0.04); }
function showLevel() { const n = $('lvN'); if (n) n.textContent = skillToLevel(S.tune.skill); }
function setBotLevel(n) { S.tune.skill = levelToSkill(n); botsFollowSkill(); save(); buildTune(); showLevel(); }
for (const [id, d] of [['lvM', -1], ['lvP', 1]]) $(id).addEventListener('click', () => setBotLevel(Math.max(1, Math.min(10, skillToLevel(S.tune.skill) + d))));
function buildTune() {
  $('tuneRows').innerHTML = TUNE_ROWS.map(([k, l, a, b, st]) => `<div class="row"><span class="lbl">${l}: <b data-o="${k}">${S.tune[k]}</b></span><input type="range" data-t="${k}" min="${a}" max="${b}" step="${st}" value="${S.tune[k]}"></div>`).join('');
}
$('tuneRows').addEventListener('input', (e) => {
  const k = e.target.dataset.t; if (!k) return; S.tune[k] = +e.target.value;
  $('tuneRows').querySelector(`[data-o="${k}"]`).textContent = S.tune[k];
  if (k === 'skill') { botsFollowSkill(); showLevel(); }
  if (k === 'bots') { $('botR').value = S.tune.bots; $('botN').textContent = S.tune.bots; }
  save();
});
$('tReset').addEventListener('click', () => { S.tune = { ...TUNE_DEFAULT }; save(); buildTune(); syncSeg(); });
// Adaptive resolution: if frames run slow the picture is drawn at fewer pixels, and it climbs back when there is room
let basePR = 1, resScale = 1, slowT = 0, fastT = 0, ftEma = 16, warm = 0;
function setPR() { renderer.setPixelRatio(basePR * resScale); renderer.setSize(innerWidth, innerHeight); }
function adapt(ms) {
  if (ms > 200 || state === 'menu') { warm = 0; return; } // tab switch or a loading hitch: ignore
  if (++warm < 45) return; ftEma += (ms - ftEma) * 0.08;
  if (ftEma > 24) { slowT += ms; fastT = 0; } else if (ftEma < 15) { fastT += ms; slowT = 0; } else { slowT = fastT = 0; }
  if (slowT > 1200 && resScale > 0.5) { resScale = Math.max(0.5, resScale - 0.12); slowT = 0; ftEma = 18; setPR(); }
  else if (fastT > 4000 && resScale < 1) { resScale = Math.min(1, resScale + 0.08); fastT = 0; setPR(); }
}
function applyScene() { droneStop(); // light, fog, sky and backdrop for the chosen scene and quality
  SC.applyLook({ scene, SKY, hemi, sun, floor: skyFloor, dome: skyGroup.children[0] }, SCN(), S.quality);
  envTex?.dispose(); envTex = null; setEnv(); // the glossy karts reflect this sky
  if (state === 'sumo') sumoLook(true); // a settings change while Bumpy Karts is on screen keeps the indoor look
}
// Bumpy Karts is played indoors: no sky, cool floodlight, dark navy room. `on` switches it; off puts the chosen outdoor scene back.
let stadiumEnv = null;
function sumoLook(on) {
  skyGroup.visible = !on;
  renderer.toneMappingExposure = on ? 1.42 : 1.25; // brighter, juicier colour in the stadium
  if (!on) { scene.background = SKY; applyScene(); return; }
  scene.background = new THREE.Color('#2c4fbf'); scene.fog = new THREE.Fog('#2c4fbf', 130, 320);
  hemi.color.set('#e2ecff'); hemi.groundColor.set('#8a9bc4'); hemi.intensity = 1.35;
  sun.color.set('#fff3dc'); sun.intensity = 1.5; sun.position.set(18, 70, 26); sun.target.position.set(0, 0, 0);
  if (!lowQ() && !stadiumEnv) { const pm = new THREE.PMREMGenerator(renderer); stadiumEnv = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); }
  scene.environment = lowQ() ? null : stadiumEnv;
}
function applyQuality() {
  const q = S.quality, dpr = window.devicePixelRatio || 1;
  basePR = Math.min(dpr, q === 'lite' ? 0.7 : q === 'low' ? 1 : q === 'medium' ? 1.5 : 2); resScale = 1; slowT = fastT = 0; ftEma = 16; warm = 0; renderer.setPixelRatio(basePR);
  const sh = q === 'medium' || q === 'high'; renderer.shadowMap.enabled = sh; sun.castShadow = sh; // medium too, at a smaller shadow map
  const ms = q === 'high' ? 2048 : 1024; if (sun.shadow.mapSize.x !== ms) { sun.shadow.mapSize.set(ms, ms); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  if (builtQ !== null && (builtQ !== q || builtKind !== SCN())) buildWorld(); // plant density depends on the tier
  setEnv();
  applyScene();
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
const roadOpt = () => ({ ...(S.road === 'lanes' ? { lanes: S.tune.bots + 1 } : { narrow: S.road === 'narrow' }), length: +S.length || 1 }); // solo: one lane per racer
function setTrack(id, opt = roadOpt()) {
  const t = trackFor(id, opt); if (t === tr) return;
  droneStop(); const was = SCN(); tr = t; buildWorld(); if (was !== SCN()) applyScene(); buildMini(); if (homeOn()) droneFly(); // v1.70.2: snow and the other maps have different skies; v1.76.1: always rebuild the road and ground (the old else skipped it when the scene changed, so Ski Flying drew the last map's road under the karts)
}
function trackText() { $('menuTrack').textContent = TRACKS[tr.id].name; $('menuTrackSub').textContent = statLine(tr.id); // v1.62: the map ribbon at the top
  $('menuBlurb').textContent = TRACKS[tr.id].name; $('pvMenuInfo').textContent = trackFacts(tr.id, tr.length); drawPreview($('pvMenu'), tr.id, tr.length); }
crazy.onSettings(() => { AU.levels(); lobby?.chatRule?.(); }); // CrazyGames builds only (does nothing elsewhere)
await Promise.race([Promise.all([SC.load(), GAME === 'bumpy' ? AR.load() : false, loadBuddy().catch(() => {}), loadProps().catch(() => {})]), new Promise((r) => setTimeout(r, 6000))]); // the jungle props (157 KB) and the stadium props (68 KB); without them the world and the arena draw bare
loadBuddy().then(() => loadAllChars(cleanChar(+S.char || 0))).catch(() => {}); // v1.68.0: the characters' files, in the background (yours first)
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
// the live positions table: place, colour, name, metres behind the leader (or the finish time), and in power-ups mode the power each holds
let boardT = 0;
function updBoard(st) {
  if ((boardT -= 1 / 60) > 0) return; boardT = 0.25;
  const lead = st[0], rows = st.map((k, i) => {
    const li = document.createElement('li'), me = k === player; if (me) li.className = 'me';
    const b = document.createElement('b'), dot = document.createElement('i'), nm = document.createElement('span'), gap = document.createElement('em');
    b.textContent = i + 1; dot.style.background = kartColor(k, k.id, me); nm.textContent = me ? 'You' : k.name || `Bot ${k.id + 1}`;
    gap.textContent = k.finished ? '✓ ' + fmt(k.finishTime) : i === 0 ? '' : `+${Math.max(0, Math.round(lead.s - k.s))} m`;
    const pw = online?.mode === 'powers' && POWERS[k.power] ? POWERS[k.power].icon + ' ' : '';
    if (pw) nm.textContent = pw + nm.textContent;
    li.append(b, dot, nm, gap); return li;
  });
  $('board').replaceChildren(...rows);
}
function updHud() {
  const p = player, st = standings(race), pos = st.indexOf(p) + 1;
  stampSplits(); updGaps(p, st, pos); updBoard(st);
  $('hpos').firstChild.textContent = `P${pos}/${st.length}`;
  $('htime').textContent = fmt(p.finished ? p.finishTime : race.time);
  if (p.overtakes !== shownOT) { shownOT = p.overtakes; const el = $('hot'); el.querySelector('b').textContent = shownOT; el.classList.remove('pop'); void el.offsetWidth; if (shownOT) el.classList.add('pop'); }
  const w = spec || player; // speed, drag and slipstream follow the racer you are watching
  const spd = (w.h || 0) > 0.05 ? Math.hypot(w.v, w.vy || 0) : w.v; // in the air the fall counts too, so the needle does not dip over a jump
  $('hv').textContent = Math.round(spd * 3.6);
  $('hArc').setAttribute('stroke-dashoffset', String(100 - Math.min(100, spd * 3.6 / 1.3))); // dial: full at 130 km/h
  $('momF').style.width = Math.min(100, w.v / 30 * 100) + '%';
  updatePhys(w);
  airHud(p);
  $('slip').style.opacity = w.slip > 0.05 ? 1 : 0;
  { const ty = w.tyT, tw = w.tyW, bu = w.burst | 0, anyT = ty && (ty[0] + ty[1] + ty[2] + ty[3] + tw[0] + tw[1] + tw[2] + tw[3] > 0.04 || bu), box = $('tyres'); // v1.69.0: tyre widget
    const down = w.crash ? 1 : 0, snow = !!tr.snow; box.querySelector('.tg').style.display = snow ? 'none' : ''; // v1.70.0: on snow there are no tyres; a crash still gets the R button
    box.style.opacity = anyT && !snow || down ? 1 : 0; box.style.pointerEvents = (bu || down) && w === player ? 'auto' : 'none';
    if (down && w === player) $('tyBtn').style.display = 'block';
    else if (anyT) { for (let i = 0; i < 4; i++) { const el = tyEls[i], b = (bu >> i) & 1; el.style.background = b ? '#222' : `hsl(${Math.round(120 - 120 * Math.min(1, ty[i]))},75%,${48 - tw[i] * 14}%)`; el.textContent = b ? '✕' : ''; el.style.opacity = b ? 1 : 0.55 + 0.45 * Math.min(1, ty[i] * 2 + tw[i]); el.style.borderColor = !b && tw[i] > 0.6 ? '#fff' : 'transparent'; } $('tyBtn').style.display = bu && w === player ? 'block' : 'none'; }
    else $('tyBtn').style.display = 'none';
  }
  { const rl = (w.rubShow || 0) * 3.6, rt = $('rubT'); rt.style.opacity = rl > 0.05 ? 1 : 0; if (rl > 0.05) rt.textContent = `Rub −${rl.toFixed(1)} km/h`; } // v1.68.2: why you slowed when karts touched side by side
  const bal = $('bal'); const showBal = p.tip > 0.02 || Math.abs(p.steer) > 1.02;
  bal.style.opacity = showBal ? 1 : 0; $('balF').style.width = Math.min(100, p.tip * 100) + '%';
  $('balT').textContent = p.tip > 0.6 ? 'Easing off or you fall!' : Math.abs(p.steer) > 1.02 ? 'Hand-brake drift: losing speed' : 'Balance';
  race.karts.forEach((k) => { if (k.falls > (k._shownFalls || 0)) { k._shownFalls = k.falls; toast(k === player ? 'You fell! Respawning…' : `${k.name || 'Bot ' + (k.id + 1)} fell`, k === player); } });
  $('rush').style.opacity = Math.max(0, Math.min(0.9, (w.v - 14) / 16), boostFx * 0.6);
  if (online && online.boostMax > 0) { const el = $('bst'); el.classList.toggle('on', p.boostT > 0); el.textContent = p.boostT > 0 ? '🔥 BOOST!' : `🔥 Boosts: ${p.boosts} (${online.mode === 'powers' ? 'X' : 'Q'} / button)`; }
  const cd = $('cd'); startSounds();
  if (race.time < 0) { cd.style.display = 'flex'; $('cdN').textContent = Math.ceil(-race.time); cd.classList.toggle('talk', race.time < -3); if (tilt.on) tilt.calibrate(); if (pad && pad.status === 'paired' && performance.now() - padCalAt > 200) { padCalAt = performance.now(); pad.send({ cal: 1 }); } } // hold the phone how you like during the countdown: that is straight
  else if (race.time < 0.8) { cd.style.display = 'flex'; $('cdN').textContent = 'GO!'; }
  else cd.style.display = 'none';
  drawMini();
}
// ---- v1.66: in the air a small level shows your kart's nose against the slope you will land on; each landing says how it went ----
const PO = {}; let shownLand = null, flyFrom = 0, wasFly = false;
// v1.70.3: ski map: how far each jump went, and a banner while the kart is down
let jumpPopEl = null, crashEl = null, crashFrom = null;
const hudEl = (id, css) => { const e = document.createElement('div'); e.id = id; e.style.cssText = css; document.body.appendChild(e); return e; };
function skiHud(p) {
  if (race.time < 0.5) myBestJump = 0;
  if (!tr.snow) { if (crashEl) crashEl.style.display = 'none'; return; }
  crashEl = crashEl || hudEl('crashBar', 'position:fixed;left:50%;top:26%;transform:translateX(-50%);z-index:30;text-align:center;font:400 30px Bungee,sans-serif;color:#fff;text-shadow:0 3px 0 #b3261e,0 0 14px #000;pointer-events:none;display:none');
  if (p.crash) {
    if (crashFrom == null) crashFrom = race.time;
    const left = Math.max(0, Math.ceil(CRASH_AUTO - (race.time - crashFrom)));
    crashEl.style.display = 'block'; crashEl.innerHTML = `CRASH!<div style="font:800 17px system-ui;margin-top:6px;text-shadow:0 2px 6px #000">${isTouch ? 'Tap <b style="color:#ffd60a">New kart</b>' : 'Press <b style="color:#ffd60a">R</b>'} for a fresh kart · auto reset in ${left}s</div>`; // v1.76.1: phones have the New kart button, not an R key
  } else { crashFrom = null; crashEl.style.display = 'none'; }
}
function jumpPop(dist, air, best) {
  jumpPopEl = jumpPopEl || hudEl('jumpPop', 'position:fixed;left:50%;top:30%;transform:translateX(-50%);z-index:30;text-align:center;font:400 54px Bungee,sans-serif;color:#fff;text-shadow:0 4px 0 #0b5cad,0 0 18px #000;pointer-events:none;opacity:0;transition:opacity .25s,transform .25s');
  jumpPopEl.innerHTML = `${dist.toFixed(1)} m<div style="font:800 16px system-ui;margin-top:2px;text-shadow:0 2px 6px #000">${air.toFixed(1)} s in the air${best ? ' · <b style="color:#ffd60a">your longest!</b>' : ''}</div>`;
  jumpPopEl.style.opacity = 1; jumpPopEl.style.transform = 'translateX(-50%) scale(1.08)'; setTimeout(() => { jumpPopEl.style.transform = 'translateX(-50%) scale(1)'; }, 120);
  clearTimeout(jumpPopEl._t); jumpPopEl._t = setTimeout(() => { jumpPopEl.style.opacity = 0; }, 2600);
}
let myBestJump = 0;
let slipEl = null;
function airHud(p) {
  if (tr.snow) skiHud(p);
  slipEl = slipEl || document.querySelector('#phys .slip'); { const air = p.fly && !(p.fallen > 0); for (const id of ['gapA', 'gapB']) { const g = $(id); if (g) g.style.visibility = air ? 'hidden' : ''; } } if (slipEl) slipEl.style.visibility = p.fallen > 0 || p.crash || (p.fly && !(p.fallen > 0)) ? 'hidden' : ''; // and in the air: the level meter (#pitchInd) sits in the same place // v1.70.3: the fall / crash banners sit where the slipstream readout is
  const pi = $('pitchInd'), fl = !!p.fly && !(p.fallen > 0); // v1.67.7: also over the finish ramp (you can still balance there)
  if (fl && !wasFly) flyFrom = race.time; wasFly = fl;
  if (pi) {
    pi.classList.toggle('on', fl);
    if (fl) {
      sample(tr, p.s + Math.max(8, p.v * 0.6), PO); const tgt = -Math.atan(PO.grade), off = p.att - tgt, ok = Math.abs(off) < LAND_TOL;
      $('piKart').style.transform = `rotate(${(-p.att * 57.3).toFixed(1)}deg)`; $('piRoad').style.transform = `rotate(${(-tgt * 57.3).toFixed(1)}deg)`;
      pi.classList.toggle('ok', ok); $('piTxt').textContent = ok ? 'LEVEL: hold it' : off > 0 ? 'Nose up: tuck (Shift)' : 'Nose down: sit up';
    }
  }
  if (p.landN !== shownLand) {
    if (shownLand != null && p.landN > shownLand && race.time - flyFrom > 0.45) {
      const L = p.landLoss || 0, crashed = p.crash || (tr.snow && Math.abs(p.landMis || 0) > CRASH_MIS); // v1.70.6: online the crash arrives with the next snapshot, so judge it from the landing angle too
      if (tr.snow && !crashed && (p.landDist || 0) > 15) { const best = p.landDist > myBestJump; if (best) myBestJump = p.landDist; jumpPop(p.landDist, race.time - flyFrom, best && myBestJump > 0); }
      if (crashed) { /* the CRASH banner says it */ }
      else if (L > 0.03) { toast(`${p.landMis < 0 ? 'Nose-down' : 'Nose-up'} landing: -${Math.round(L * 100)}% speed`, true); shake = Math.max(shake, 0.2 + L); }
      else toast('Clean landing! No speed lost', false);
    }
    shownLand = p.landN;
  }
}
// ---- air drag and slipstream readouts ----
const physOn = () => !$('phys').classList.contains('off');
const nf = (x) => (x < 10 ? x.toFixed(1) : String(Math.round(x)));
function updatePhys(p) {
  if (!physOn()) return;
  const tune = (online && online.tune) || S.tune, v = Math.abs(p.v); // rolling backwards still shows its speed
  const top = dragForce(32, tune, 0, 0);                              // a full bar is upright drag at 115 km/h
  const fN = dragForce(v, tune, p.tuck ? 1 : 0, p.slip); // the live force on the rider now: speed, tuck and draft
  const st = $('dSt'); st.textContent = p.tuck ? 'Tucked' : 'Upright'; st.classList.toggle('tuck', !!p.tuck);
  $('dN').style.width = Math.min(100, fN / top * 100) + '%'; $('dNn').textContent = nf(fN) + ' N';
  const parts = [];
  if (p.tuck) parts.push(`tucked −${Math.round(TUCK_CUT * 100)}%`); else if (v > 4) parts.push('tuck (Shift) to cut drag');
  if (p.slip > 0.01) parts.push(`draft −${Math.round(p.slip * 100)}%`);
  if ((p.rubShow || 0) > 0.02) parts.push('rubbing a kart');
  $('dNote').textContent = parts.join(' · ') || ' ';
  const lanes = race.lanes, d = lanes ? null : draftTarget(race, p);
  $('sPct').textContent = lanes ? 'off' : Math.round(p.slip * 100) + '%';
  $('sBar').style.width = Math.min(100, p.slip / DRAFT.MAXSLIP * 100) + '%';
  const kEl = $('sKart'), n = $('sNote');
  if (!d) { kEl.style.opacity = 0; n.textContent = lanes ? 'No slipstream in lane mode' : 'No kart ahead in range'; return; }
  kEl.style.left = (50 + Math.max(-1, Math.min(1, d.dd / 4)) * 50) + '%'; // the kart ahead, left or right of yours
  kEl.style.opacity = d.inZone ? 1 : Math.max(0.35, 1 - d.gap / 40);
  kEl.style.background = d.inZone ? '#3cdc6e' : '#ff6a1a';
  const side = Math.abs(d.dd) >= DRAFT.SIDE ? (d.dd > 0 ? 'steer right' : 'steer left') : '';
  n.textContent = `${d.gap.toFixed(1)} m ahead · ` + (d.inZone ? 'in the draft' : d.gap <= DRAFT.MIN ? 'too close' : [d.gap >= DRAFT.MAX ? 'close in' : '', side].filter(Boolean).join(', '));
}
addEventListener('keydown', (e) => { if (e.code === 'KeyG' && !e.repeat && !lobby.isOpen() && !typing(e)) $('phys').classList.toggle('off'); });
$('bPhys').addEventListener('click', () => $('phys').classList.toggle('off'));
function toast(msg, me) {
  const el = document.createElement('div'); el.className = 'toast' + (me ? ' me' : ''); el.textContent = msg; $('toasts').appendChild(el);
  setTimeout(() => el.remove(), 2600); if (me) AU.thump(8);
}
// rows, in finishing order: { me, name, falls, time (null if not finished) }
function fillResults(rows, overtakes, unfinished, awards = [], league = null) {
  $('resT').replaceChildren(...rows.map((r, i) => {
    const row = document.createElement('tr'); if (r.me) row.className = 'me';
    const time = r.time === null ? unfinished : i === 0 ? fmt(r.time) : '+' + (r.time - rows[0].time).toFixed(2) + 's';
    for (const text of [i + 1, r.name, r.falls ? r.falls + (r.falls > 1 ? ' falls' : ' fall') : 'clean', time]) row.insertCell().textContent = text; // text only: names come from other players
    return row;
  }));
  $('resOT').textContent = `Overtakes: ${overtakes}`;
  podium(rows);
  const who = (id) => rows.find((r) => r.id === id)?.name ?? '';
  const TEXT = { jump: (v) => `Longest jump: ${v.toFixed(1)} m`, air: (v) => `Biggest air: ${v.toFixed(1)} m`, overtakes: (v) => `Most overtakes: ${v}`, clean: () => 'Cleanest race', photo: (v) => `Photo finish: ${v.toFixed(2)} s`, hang: (v) => `Hang time: ${v.toFixed(1)} s` };
  $('awards').replaceChildren(...awards.map((a) => { const el = document.createElement('span'); const b = document.createElement('b'); b.textContent = who(a.id); el.append('🏅 ', b, ' ' + (TEXT[a.key]?.(a.v) ?? '')); return el; })); // text only
  const lg = $('league'); lg.replaceChildren();
  if (league?.length) {
    lg.createCaption().textContent = 'Night league';
    league.forEach((e, i) => { const row = lg.insertRow(); for (const t of [i + 1, e.name, e.points + ' pts', e.wins + (e.wins === 1 ? ' win' : ' wins')]) row.insertCell().textContent = t; });
  }
  $('res').style.display = 'flex';
}
// podium (2nd, 1st, 3rd), a photo-finish line when the top two are close, confetti for the winner
let podiumKey = '';
function podium(rows) {
  const done = rows.filter((r) => r.time !== null), el = $('podium'), pf = $('photo');
  const key = done.slice(0, 3).map((r) => r.name + r.time).join('|'); if (key === podiumKey) return; podiumKey = key; // the solo screen refreshes twice a second
  el.replaceChildren(); pf.textContent = '';
  if (!done.length) { el.style.display = 'none'; return; }
  el.style.display = 'flex';
  for (const i of [1, 0, 2]) {
    const r = done[i]; if (!r) continue;
    const b = document.createElement('div'); b.className = 'pod p' + (i + 1) + (r.me ? ' me' : '');
    const dot = document.createElement('i'); dot.style.background = r.col;
    const nm = document.createElement('span'); nm.textContent = r.name;
    const blk = document.createElement('b'); blk.textContent = i + 1;
    b.append(dot, nm, blk); el.appendChild(b);
  }
  if (done[1]) { const m = done[1].time - done[0].time; if (m < 0.3) pf.textContent = `PHOTO FINISH: won by ${m.toFixed(2)} s`; }
  if (done[0].me) confetti();
}
function confetti() {
  const box = $('confetti'); box.replaceChildren();
  for (let i = 0; i < 46; i++) {
    const c = document.createElement('i'); c.style.left = Math.random() * 100 + '%'; c.style.background = COLORS[i % COLORS.length];
    c.style.animationDelay = Math.random() * 0.8 + 's'; c.style.animationDuration = 1.8 + Math.random() * 1.4 + 's'; c.style.setProperty('--dx', (Math.random() * 120 - 60) + 'px'); box.appendChild(c);
  }
  setTimeout(() => box.replaceChildren(), 4200);
}
function showResults() {
  const rows = standings(race).map((k) => ({ id: k.id, me: k === player, name: k === player ? 'You' : k.name || `Bot ${k.id + 1}`, col: kartColor(k, k.id, k === player), falls: k.falls, time: k.finished ? k.finishTime : null,
    overtakes: k.overtakes, maxAir: k.maxAir, maxJump: k.maxJump, airTime: k.airTime, scrapeT: k.scrapeT, human: k === player }));
  const awards = computeAwards(rows);
  fillResults(rows, player.overtakes, 'racing…', awards);
  if (run && !run.settled) {
    const order = standings(race), fin = order.filter((k) => k.finished), place = fin.indexOf(player) + 1;
    run.settled = true; endFirst(place);
    if (place === 1 && race.karts.length > 1) crazy.happy(); // a win: confetti moment on CrazyGames
    if (player.finished && !race.lanes) {
      const winGap = place === 1 && fin[1] ? fin[1].finishTime - player.finishTime : Infinity;
      showCoins(settleRace(summarize(run, { finished: true, place, rivals: race.karts.length - 1, falls: player.falls, overtakes: player.overtakes, time: player.finishTime, winGap, track: tr.id, length: tr.length, km: finishS(tr) / 1000, online: false }), awards.filter((a) => a.id === player.id).length));
    }
  }
  $('resWatch').hidden = !specList().length;
}
function showOnlineResults() {
  const rows = online.results.map((r) => ({ id: r.id, me: r.id === online.myId, name: race.karts[r.id].name + (r.id === online.myId ? ' (you)' : ''), col: kartColor(race.karts[r.id], r.id, r.id === online.myId), falls: r.falls, time: r.time }));
  const mine = online.results.find((r) => r.id === online.myId);
  fillResults(rows, mine.overtakes, 'did not finish', online.awards, online.league);
  if (run && !run.settled) {
    run.settled = true;
    const fin = online.results.filter((r) => r.time !== null), place = fin.findIndex((r) => r.id === online.myId) + 1;
    if (mine.time !== null && !race.lanes) {
      const winGap = place === 1 && fin[1] ? fin[1].time - fin[0].time : Infinity;
      showCoins(settleRace(summarize(run, { finished: true, place, rivals: race.karts.length - 1, falls: mine.falls, overtakes: mine.overtakes, time: mine.time, winGap, track: tr.id, length: tr.length, km: finishS(tr) / 1000, online: true }, { maxAir: Math.max(mine.maxAir || 0, run.maxAir), scrapeT: mine.scrapeT ?? run.scrapeT }), (online.awards || []).filter((a) => a.id === online.myId).length));
    }
  }
}
// ---------- coins and missions (v1.49) ----------
let run = null;
function startRun() { run = race && player && !race.lanes ? watchRun(player, race) : null; $('resCoins').hidden = true; $('resNext').hidden = true; }
function showNext() { // v1.80.0: the next kart to earn, on the results card
  const box = $('resNext'), p = getProgress(), n = nextKart(KARTS, p.owned, p.coins); box.hidden = !n; if (!n) return;
  $('rnImg').src = `${import.meta.env.BASE_URL}karts/${n.id}.jpg`; $('rnName').textContent = n.name;
  $('rnTxt').textContent = n.left ? `${nIN(p.coins)} of ${nIN(n.price)} coins` : 'You can get it now'; $('rnBar').style.width = Math.round(n.share * 100) + '%'; $('rnGet').hidden = n.left > 0; $('rnImg').hidden = !n.left; // the Garage button takes the picture's place
}
$('rnGet').addEventListener('click', () => { leaveRace(); garSel = null; drawGarage(); modal('garBox'); });
function showCoins(r) {
  refreshCoins(); showNext();
  const box = $('resCoins'); if (!r.total) { box.hidden = true; return; }
  const lines = r.parts.map(([n, c]) => `${n} +${c}`).join(' · ');
  box.replaceChildren();
  const top = document.createElement('div'); const b = document.createElement('b'); b.textContent = `+${r.total} coins`; top.append(b, document.createTextNode(`  ${lines}`)); box.append(top);
  for (const id of r.missions) { const m = MISSIONS.find((x) => x.id === id), d = document.createElement('div'); d.className = 'mm'; d.textContent = `Mission done: ${m.name} +${m.reward}`; box.append(d); }
  if (ADS && crazy.on && r.coins > 0 && r.raceId) { // v1.54: optional rewarded ad (CrazyGames only): the race's coins again
    const b = document.createElement('button'); b.className = 'btn x2'; b.type = 'button'; b.textContent = `▶ Watch an ad: double your race coins (+${r.coins})`;
    b.onclick = async () => {
      b.disabled = true; b.textContent = 'Loading ad…';
      const ok = await crazy.rewarded(adPause);
      if (ok && doubleCoins(r.raceId, r.coins)) { b.textContent = `Doubled! +${r.coins} coins 🎉`; refreshCoins(); } else { b.textContent = 'No ad right now. Try again after the next race.'; }
    };
    box.append(b);
  }
  box.hidden = false;
}
function refreshCoins() { const p = getProgress(), n = nIN(p.coins); $('gCoins').textContent = p.coins; $('garCoins').textContent = n; $('misCoins').textContent = n; $('misTitle').textContent = p.title ? 'Title: ' + p.title : 'No title yet'; }
let misTier = null; // v1.77.0: the tier tab that is open
function drawMissions() {
  refreshCoins(); const p = getProgress(), box = $('misList'), tabs = $('misTiers');
  if (misTier == null || !TIERS.some((t) => t.tier === misTier)) { const cur = TIERS.find((t) => tierOpen(p.done, t.tier) && tierDone(p.done, t.tier) < 5); misTier = (cur || TIERS[TIERS.length - 1]).tier; } // opens on the tier you are working on
  tabs.replaceChildren(...TIERS.map(({ tier, title }) => {
    const b = document.createElement('button'), d = tierDone(p.done, tier), open = tierOpen(p.done, tier); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(tier === misTier)); if (!open) b.classList.add('lock');
    b.innerHTML = `<span class="tt"><span></span><span>${d}/5</span></span><span class="bar"><i style="width:${d * 20}%"></i></span>`; b.querySelector('.tt span').textContent = title;
    b.addEventListener('click', () => { misTier = tier; drawMissions(); }); return b;
  }));
  box.replaceChildren();
  const T = TIERS.find((t) => t.tier === misTier), open = tierOpen(p.done, misTier);
  if (!open) { const n = document.createElement('div'); n.className = 'mnote'; n.textContent = 'Finish 4 missions in the tier before to open this one.'; box.append(n); }
  for (const m of inTier(T.tier)) {
    const done = !!p.done[m.id], row = document.createElement('div'); row.className = 'mi' + (done ? ' done' : open ? '' : ' lock');
    const ic = document.createElement('span'); ic.className = done ? 'ok' : 'todo'; if (done) ic.innerHTML = '<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5l4 4 8-9" stroke="#0a301b" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const t = document.createElement('div'), n = document.createElement('b'); n.textContent = m.name; const pr = missionProgress(m, p.totals);
    t.append(n, document.createTextNode(m.text + (pr && !done ? ` (${pr[0]}/${pr[1]})` : '')));
    const c = document.createElement('em'); c.textContent = done ? 'Done' : `+${m.reward}`; if (done) c.className = 'dn';
    row.append(ic, t, c); box.append(row);
  }
}
$('gMis').addEventListener('click', () => { drawMissions(); modal('misBox'); }); $('misClose').addEventListener('click', () => modal(null));
// ---- v1.67: Garage: buy karts with coins (looks only; every kart drives the same) ----
let garSure = null, garSureT = 0; const GAR_SURE_MS = 8000; const nIN = (n) => n.toLocaleString('en-IN');
let garSel = null; // v1.77.0: the kart shown big in the showroom
function drawGarage() {
  const p = getProgress(), mine = myKart(), base = import.meta.env?.BASE_URL || '/'; $('garCoins').textContent = nIN(p.coins);
  if (!KARTS.some((K) => K.id === garSel)) garSel = mine;
  const owns = (K) => K.price === 0 || p.owned.includes('kart:' + K.id);
  $('garList').replaceChildren(...KARTS.map((K) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'gk'; b.setAttribute('aria-pressed', String(K.id === garSel));
    const own = owns(K), badge = mine === K.id ? ['Driving', 'g'] : own ? ['Owned', 'g'] : [nIN(K.price), p.coins >= K.price ? 'y' : ''];
    b.innerHTML = `<img alt="" loading="lazy" src="${base}karts/${K.id}.jpg"><span><b></b><em class="${badge[1]}">${badge[0]}</em></span>`; b.querySelector('b').textContent = K.name; b.setAttribute('aria-label', `${K.name}, ${badge[0]}`);
    b.addEventListener('click', () => { garSel = K.id; drawGarage(); }); return b;
  }));
  const K = KARTS.find((k) => k.id === garSel), show = $('garShow'), own = owns(K);
  show.innerHTML = `<div class="pic"><img alt="" src="${base}karts/${K.id}.jpg"><b><span></span></b></div><div class="tag"></div>`;
  show.querySelector('.pic span').textContent = K.name; show.querySelector('.tag').textContent = K.price ? K.tag : K.tag + '. Free for everyone.';
  const b = document.createElement('button'); b.type = 'button';
  if (mine === K.id) { b.textContent = 'Driving'; b.disabled = true; }
  else if (own) { b.textContent = 'Drive this'; b.className = 'own'; b.addEventListener('click', () => { equipItem('kart:' + K.id); garDone(); }); }
  else if (p.coins < K.price) { b.textContent = `Need ${nIN(K.price - p.coins)} more coins`; b.disabled = true; }
  else {
    const sure = garSure === K.id && performance.now() - garSureT < GAR_SURE_MS; // tap twice to buy, so a stray tap never spends coins
    b.textContent = sure ? `Tap again to buy for ${nIN(K.price)}` : `Buy for ${nIN(K.price)} coins`; if (sure) b.className = 'sure';
    b.addEventListener('click', () => {
      if (!(garSure === K.id && performance.now() - garSureT < GAR_SURE_MS)) { garSure = K.id; garSureT = performance.now(); drawGarage(); return; }
      garSure = null; const r = buyItem('kart:' + K.id, true);
      if (r.ok) { toast(`${K.name} is yours!`, true); loadKart(K.id); } else toast(r.why === 'coins' ? 'Not enough coins yet' : 'Could not buy that', true);
      garDone();
    });
  }
  show.append(b);
}
function garDone() { refreshCoins(); drawGarage(); lobby.resendLook?.(); loadKart(myKart()).then(() => { homeLook = ''; }); }
$('gGar').addEventListener('click', () => { garSel = null; drawGarage(); modal('garBox'); }); $('misGar').addEventListener('click', () => { garSel = null; drawGarage(); modal('garBox'); }); $('garClose').addEventListener('click', () => modal(null));
refreshCoins();

// ---------- watching the racers who are still going (after you finish) ----------
let spec = null, specOff = false; // the kart being watched; specOff: you chose to stop watching this race
const specList = () => (race ? standings(race).filter((k) => k !== player && !k.finished) : []);
function startSpec(k) {
  const list = specList(); if (!list.length) return false;
  spec = k && list.includes(k) ? k : list[0]; camInit = false; specOff = false;
  $('res').style.display = 'none'; $('spec').hidden = false; $('spBack').textContent = state === 'online' && !online?.results ? 'My kart' : 'Results';
  updSpec(true); return true;
}
function stopSpec(off = false) { if (spec) camInit = false; spec = null; specOff = off; $('spec').hidden = true; }
function specStep(d) { const list = specList(); if (!list.length) return; const i = Math.max(0, list.indexOf(spec)); spec = list[(i + d + list.length) % list.length]; camInit = false; updSpec(true); }
let specT = 0;
function updSpec(now = false) {
  if (!spec) return;
  const list = specList();
  if (!list.length) { stopSpec(); if (state === 'race') showResults(); return; } // everyone is home
  if (!list.includes(spec)) { spec = list[0]; camInit = false; now = true; } // the one you watched just finished: on to the next
  if (!now && (specT -= 1 / 60) > 0) return; specT = 0.25;
  const pos = standings(race).indexOf(spec) + 1, left = Math.max(0, Math.round(tr.fin - spec.s));
  const b = document.createElement('b'); b.textContent = spec.name || `Bot ${spec.id + 1}`; b.style.color = kartColor(spec, spec.id, false);
  $('spInfo').replaceChildren(b, document.createTextNode(`P${pos} · ${left} m to go · ${list.length} still racing`));
}
$('resWatch').addEventListener('click', () => startSpec());
$('spPrev').addEventListener('click', () => specStep(-1)); $('spNext').addEventListener('click', () => specStep(1));
$('spBack').addEventListener('click', () => { stopSpec(true); if (state === 'race') showResults(); else if (online?.results) showOnlineResults(); });
addEventListener('keydown', (e) => {
  if (!spec || typing(e) || e.repeat) return;
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') specStep(-1); else if (e.code === 'ArrowRight' || e.code === 'KeyD') specStep(1); else if (e.code === 'Escape') $('spBack').click();
});


// ---------- Gravity Karts menu backdrop: a live scene made only from the game's own models ----------
// The real jungle track just past the START gate, the real gravity kart and the Blob Buddy waving beside it. Because it is the game itself,
// it always matches what you play, and it gets better whenever the game's models and scenery do.
const HOME = { s: 43, kartD: -1.2, kartPsi: -0.9, buddyD: 0.9, dist: 6.0, camH: 0.9, side: -1.2, aim: 0.85, at: [0.52, 0.5], fov: 50 }; // v1.60: closer and lower, the centrepiece between the title and the map cards // at: where on screen the pair sits (fraction of width, height)
let homeG = null, homeBuddy = null, homeKart = null, homeLook = '', homeTr = null; // v1.76.2: homeTr = the map the pair was placed on
const homeOn = () => !!homeG && ($('menu').style.display !== 'none' || lobbyBg()) && state === 'menu';
function placeOnTrack(obj, s, d, psi) { const k = { s, d, psi, h: 0, vy: 0, v: 1 }; kartFrame(k); wheelFit(k); obj.position.copy(vP); const m = new THREE.Matrix4().makeBasis(vX, vN, vF.clone().negate()); obj.quaternion.setFromRotationMatrix(m); } // v1.62.1: sits on all four wheels, none sunk into a sloping road
const homeKey = (look) => `${look ? look.color + '|' + look.char : S.char}|${myKart()}|${kartLoaded(myKart())}|${charLoaded(cleanChar(look ? look.char : +S.char || 0))}`; // v1.68.0: + whether your character's file is in // v1.67.5: + your head item // v1.67: + your Garage kart, once it has loaded
function homeScene(on, look = null) { // look: { color, char } in a friends' room, so the mascot and kart are yours (v1.60.1)
  homeLook = homeKey(look);
  if (homeG) { scene.remove(homeG); homeG = null; homeBuddy = homeKart = null; if (camera.view?.enabled) camera.clearViewOffset(); }
  if (!on) return;
  homeG = new THREE.Group(); scene.add(homeG);
  if (modelsReady()) { const k = new THREE.Group(), m = buildKartModel(0, look?.color || '#ffb21a', !shiny(), myKart()); k.add(...m.parts); homeKart = k; homeG.add(k); } // an empty kart, waiting
  if (buddyReady()) { homeBuddy = makeBuddy(look?.color || '#ffc21a', cleanChar(look ? look.char : +S.char || 0), !shiny(), !lowQ()); homeG.add(homeBuddy.root); } // v1.67.5: your head item (was always the propeller)
  homePlace();
}
function homePlace() { homeTr = tr; if (homeKart) placeOnTrack(homeKart, HOME.s, HOME.kartD, HOME.kartPsi); if (homeBuddy) placeOnTrack(homeBuddy.root, HOME.s + 0.3, HOME.buddyD, 0); } // v1.78.0: a new map only moves the pair (it built both again each time and left the old ones in memory)
function homeTick(t) {
  const want = lobbyBg() ? lobby.look() : null; if (homeKey(want) !== homeLook) homeScene(true, want); else if (homeTr !== tr) homePlace(); // the lobby shows your own look; v1.76.2: and re-place the pair when the map changes (they kept the last map's height and sank into steep roads)
  kartFrame({ s: HOME.s, d: (HOME.kartD + HOME.buddyD) / 2, psi: 0, h: 0, vy: 0, v: 1 }); // between the Buddy and the kart; vF points downhill, toward the camera
  sun.position.set(vP.x + 70, vP.y + 95, vP.z + 45); sun.target.position.copy(vP);
  const C = vP.clone().addScaledVector(vN, HOME.aim), sway = Math.sin(t * 0.25) * 0.3;
  const far = innerWidth < 900 ? 1.9 : 1; // phones: further back so the pair fits between the title and the cards
  camera.position.copy(C).addScaledVector(vF, HOME.dist * far).addScaledVector(vN, HOME.camH).addScaledVector(vR, HOME.side + sway); camera.up.set(0, 1, 0); camera.lookAt(C);
  if (camera.fov !== HOME.fov) { camera.fov = HOME.fov; camera.updateProjectionMatrix(); }
  const W = innerWidth, H = innerHeight, narrow = W < 900; // the pair sits right of the title on wide screens, under it on phones
  const ax = $('menu').classList.contains('room') ? 0.44 : HOME.at[0]; // v1.62: in a friends' room the room panel takes the right side
  camera.setViewOffset(W, H, -(ax - 0.5) * W * (narrow ? 0 : 1), (0.5 - (narrow ? 0.54 : HOME.at[1])) * H, W, H);
  if (drone) droneCam(W, H);
  const b = homeBuddy; if (!b) return;
  b.body.position.y = b.rest.bodyY + Math.abs(Math.sin(t * 2.2)) * 0.05; b.body.rotation.z = Math.sin(t * 1.1) * 0.06; // a happy little bounce
  b.arms[1].rotation.copy(b.rest.arms[1]); b.arms[1].rotation.z += HOME_WAVE.up + Math.sin(t * 7) * HOME_WAVE.swing; // waving
  if (b.prop) b.prop.rotation.y += 0.25; // the propeller hat spins
}
const HOME_WAVE = { up: 2.3, swing: 0.35 };

// ---------- v1.76.2, rebuilt v1.77.1: drone flight over the map you pick in the menu ----------
// Fades to a satellite view of the whole layout while a line draws the route (green dot = start, red = finish), tilts down and circles it
// like a drone, then fades back to your kart. The camera distance is worked out every frame from the track's own shape, so the whole map
// always fits the free part of the screen. Tap the scene, pick another map or press Start to skip.
const DRONE = { sat: 2.4, orbit: 5, fade: 0.3, draw: 1.7, pitch: 50, turn: 110, long: 40, pad: 1.08 }; // seconds; degrees (pitch at the end, how far it circles, the same for long thin maps); room round the map
const dEase = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * x * (x * (6 * x - 15) + 10); };
const dDir = (a, e, v) => v.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); // from the map's middle to the camera
function droneSafe() { // the part of the screen no menu piece covers, as fractions
  const W = innerWidth, H = innerHeight, box = (q) => { const e = document.querySelector(q); return e?.offsetParent ? e.getBoundingClientRect() : null; };
  const top = box('#menu .ktrkinfo'), go = box('#menu .hzplay'), title = box('#menu .ktitle'), room = $('menu').classList.contains('room') ? box('#lobby') : null;
  const y0 = (top ? top.bottom : H * 0.15) + 10, y1 = Math.max(y0 + H * 0.3, (go ? go.top : H * 0.85) - 12), x0 = Math.min(W * 0.25, title ? title.right + 10 : W * 0.05), x1 = Math.max(x0 + W * 0.3, room ? room.left - 16 : W * 0.96);
  return { x: (x0 + x1) / 2 / W, y: (y0 + y1) / 2 / H, w: (x1 - x0) / W, h: (y1 - y0) / H };
}
function droneDist(d, a, e, S) { // how far back the camera must be for every point of the track to fit
  const ty = Math.tan(HOME.fov * Math.PI / 360), tx = ty * (innerWidth / innerHeight) * S.w; let D = 60;
  dDir(a, e, dD); dR.set(Math.cos(a), 0, -Math.sin(a)); dU.crossVectors(dD, dR);
  for (const q of d.pts) D = Math.max(D, Math.abs(q.dot(dR)) * DRONE.pad / tx + q.dot(dD), Math.abs(q.dot(dU)) * DRONE.pad / (ty * S.h) + q.dot(dD));
  return D;
}
const dD = new THREE.Vector3(), dR = new THREE.Vector3(), dU = new THREE.Vector3();
function droneRibbon(pts, w, color, order, lift) { // a flat line along the track, drawn over the trees
  const n = pts.length, pos = new Float32Array(n * 6), idx = [];
  for (let i = 0; i < n; i++) {
    const p = pts[Math.max(0, i - 1)], q = pts[Math.min(n - 1, i + 1)], l = Math.hypot(q.x - p.x, q.z - p.z) || 1, nx = -(q.z - p.z) / l * w / 2, nz = (q.x - p.x) / l * w / 2, c = pts[i];
    pos.set([c.x + nx, c.y + lift, c.z + nz, c.x - nx, c.y + lift, c.z - nz], i * 6); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, fog: false, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, toneMapped: false })); m.renderOrder = order; m.frustumCulled = false; return m;
}
function droneFar(pts) { // the ground past the race's own tiles: heights averaged over the whole track, so it rolls smoothly
  const { coast } = groundInfo, step = Math.max(1, Math.floor(pts.length / 60)), P = pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
  const sm = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  return (x, z) => {
    let w = 0, y = 0, d2 = 1e18; for (const p of P) { const q = (p.x - x) ** 2 + (p.z - z) ** 2, k = 1 / (q + 4e4) ** 2; w += k; y += k * p.y; if (q < d2) d2 = q; } const by = y / w, d = Math.sqrt(d2);
    if (!coast) return { d, y: by + 29, by };
    const seaward = sm(((x - coast.fx) * coast.seaW[0] + (z - coast.fz) * coast.seaW[1]) / 300 + 0.5), past = sm(((x - coast.fx) * coast.tx + (z - coast.fz) * coast.tz) / 300), k = Math.max(seaward, past), low = by - 50 + (coast.seaY - 6 - by + 50) * sm((d - 150) / 900);
    const y1 = by + 140 + (low - by - 140) * k; return { d, y: y1, by, coast: k > 0.5 ? 'sea' : 'land' };
  };
}
function droneGround(c, reach, far, paint) { // the ground stops about 200 m from the road: carry it on, ever more coarsely, as far as the flight can see
  const { tiles, TILE, c: col0, coast } = groundInfo, SEG = coast ? 24 : 8, /* finer by the sea, or the shoreline shows as saw teeth */ pos = [], col = [], uv = [], idx = [], T = [...tiles].map((t) => t.split(',').map(Number));
  const block = (x0, z0, n) => { // n tiles wide; split while it touches the real ground
    const hit = T.some(([a, b]) => a >= x0 && a < x0 + n && b >= z0 && b < z0 + n); if (hit) { if (n > 1) { const h = n / 2; for (const [i, j] of [[0, 0], [h, 0], [0, h], [h, h]]) block(x0 + i, z0 + j, h); } return; }
    const o = pos.length / 3, N = SEG + 3; // one extra ring: a lip that tucks 30 m under the neighbour, so no gap shows where two pieces meet
    for (let J = -1; J <= SEG + 1; J++) for (let I = -1; I <= SEG + 1; I++) {
      const i = Math.max(0, Math.min(SEG, I)), j = Math.max(0, Math.min(SEG, J)), lip = i !== I || j !== J, gx = x0 + n * i / SEG, gz = z0 + n * j / SEG, x = gx * TILE, z = gz * TILE, r = far(x, z);
      paint(x, z, r, col0); pos.push(x + (I - i) * 30, r.y - (lip ? 10 : 0), z + (J - j) * 30); col.push(col0.r, col0.g, col0.b); uv.push(i / SEG * n, 1 - j / SEG * n);
      if (I <= SEG && J <= SEG) { const v = o + (J + 1) * N + I + 1, w = v + N; idx.push(v, w, v + 1, w, w + 1, v + 1); }
    }
  };
  let n = 1; while (n * TILE < reach) n *= 2; const cx = Math.round(c.x / TILE), cz = Math.round(c.z / TILE); for (const [i, j] of [[-n, -n], [0, -n], [-n, 0], [0, 0]]) block(cx + i, cz + j, n);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g); m.frustumCulled = false; return m;
}
function droneFly() { try { droneStart(); } catch (e) { console.warn('map preview skipped', e); droneStop(); } } // it is only decoration: if it can't be built, the menu carries on
function droneStart() {
  droneStop(); if (!groundInfo || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const F = finishS(tr), n = Math.min(900, Math.max(120, Math.round(F / 6))), raw = [], lo = new THREE.Vector3(1e9, 1e9, 1e9), hi = lo.clone().negate();
  for (let i = 0; i <= n; i++) { kartFrame({ s: F * i / n, d: 0, psi: 0, h: 0, vy: 0, v: 1 }); raw.push(vP.clone()); lo.min(vP); hi.max(vP); }
  const c = lo.add(hi).multiplyScalar(0.5), d = { t0: performance.now(), c, pts: raw.filter((_, i) => i % 6 === 0 || i === n).map((q) => q.clone().sub(c)), a0: 0, group: new THREE.Group(), ground: groundInfo.meshes, lit: groundInfo.mat };
  Object.assign(d, { fog: [scene.fog.near, scene.fog.far], bg: scene.background, fogC: scene.fog.color, far: camera.far, near: camera.near, expo: renderer.toneMappingExposure }); drone = d; // kept first, so droneStop can undo a half-built flight too
  const S = droneSafe(), top = Math.PI / 2 - 0.02; let best = 1e9;
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, D = droneDist(d, a, top, S), s0 = d.pts[0], early = s0.dot(dU) - s0.dot(dR); if (D * (early > 0 ? 1 : 1.07) < best) { best = D * (early > 0 ? 1 : 1.07); d.a0 = a; } } // the way round that shows it biggest; the start toward the top left
  const D0 = droneDist(d, d.a0, top, S), px = 2 * Math.tan(HOME.fov * Math.PI / 360) * D0 / innerHeight, w = Math.max(2.4, px * Math.max(4, innerHeight * 0.006)); // at least 4 px wide on any screen
  let ex = 1, ey = 1; dDir(d.a0, top, dD); dR.set(Math.cos(d.a0), 0, -Math.sin(d.a0)); dU.crossVectors(dD, dR); for (const q of d.pts) { ex = Math.max(ex, Math.abs(q.dot(dR))); ey = Math.max(ey, Math.abs(q.dot(dU))); }
  d.turn = ex > ey * 2.5 ? DRONE.long : DRONE.turn; // a long thin map only swings a little, or you would look at it end-on
  d.lines = [droneRibbon(raw, w * 1.9, '#10131c', 6, 1.5), droneRibbon(raw, w, '#ffd84a', 7, 1.5)]; d.group.add(...d.lines);
  const dot = (p, color, show) => { const g = new THREE.Group(); [[2.5, '#10131c', 8], [1.9, color, 9]].forEach(([k, col, o]) => { const m = new THREE.Mesh(new THREE.CircleGeometry(w * k, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, fog: false, depthTest: false, depthWrite: false, transparent: true, toneMapped: false })); m.renderOrder = o; g.add(m); }); g.position.copy(p); g.position.y += 1.5; g.visible = show; d.group.add(g); return g; };
  dot(raw[0], '#3ddc5a', true); d.end = dot(raw[n], '#ff4040', false);
  const clear = raw.slice(); for (let q = F; q < tr.len; q += 12) { kartFrame({ s: q, d: 0, psi: 0, h: 0, vy: 0, v: 1 }); clear.push(vP.clone()); } // the track and the run-off after the finish: nothing is built there
  const far = droneFar(raw), { groundAt, tiles, TILE, coast } = groundInfo, height = (x, z, real) => { // true beside the road, easing into the smooth far ground from 70 to 180 m out, so the race terrain's steps and creases don't show from the air
    if (!real && !tiles.has(`${Math.floor(x / TILE)},${Math.floor(z / TILE)}`)) return far(x, z); const r = groundAt(x, z); if (r.d < 70) return r;
    const w = Math.min(1, (r.d - 70) / 110), e = w * w * (3 - 2 * w), f = far(x, z); return { d: r.d, y: r.y + (f.y - r.y) * e, by: f.by, coast: e > 0.5 ? f.coast : r.coast };
  };
  d.scene = createPreview({ kind: SCN(), seed: tr.id, low: lowQ() || isTouch, D0, c, right: dR.clone(), up: dU.clone(), clear, height, seaY: coast?.seaY, finish: raw[n] }); d.group.add(d.scene.group); // v1.78.0: a hill station, a snow resort or a coast round the track, only here
  const flat = new THREE.MeshBasicMaterial({ vertexColors: true }), apron = droneGround(c, D0 * 3.5, far, d.scene.ground); apron.material = flat; d.group.add(apron); scene.add(d.group); // from the air the ground is drawn without light and shadow, like a satellite picture: its small folds would show as dark stripes
  for (const m of groundInfo.meshes) { // the race's ground wears the preview's colours for the flight; its own are kept and put back
    const p = m.geometry.attributes.position, a = new Float32Array(p.count * 3), k = new THREE.Color(), b = new Float32Array(p.array); m.userData.col = m.geometry.attributes.color; m.userData.pos = p; m.frustumCulled = false;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = height(x, z, true); b[i * 3 + 1] = r.y; d.scene.ground(x, z, r, k); a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; } m.geometry.setAttribute('color', new THREE.BufferAttribute(a, 3)); m.geometry.setAttribute('position', new THREE.BufferAttribute(b, 3));
  }
  for (const m of d.ground) m.material = flat;
  skyGroup.visible = false; scene.background = scene.fog.color = new THREE.Color({ jungle: '#4f8f45', snow: '#d5e2ee', coast: '#5fb48a' }[SCN()]); renderer.toneMappingExposure = d.expo * { jungle: 1.35, snow: 1, coast: 1.12 }[SCN()]; // haze and backdrop in the ground's own colour, so tile seams and the far edge never show
  SC.setAerial(true); document.body.classList.add('drone');
}
function droneStop() {
  const d = drone; if (!d) return; drone = null;
  scene.fog.near = d.fog[0]; scene.fog.far = d.fog[1]; scene.background = d.bg; scene.fog.color = d.fogC; camera.far = d.far; camera.near = d.near; camera.up.set(0, 1, 0); camera.updateProjectionMatrix();
  for (const m of d.ground) { m.material = d.lit; if (!m.userData.col) continue; m.geometry.setAttribute('color', m.userData.col); m.geometry.setAttribute('position', m.userData.pos); m.frustumCulled = true; delete m.userData.col; delete m.userData.pos; }
  scene.remove(d.group); d.group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); if (o.isInstancedMesh) o.dispose(); } });
  skyGroup.visible = true; renderer.toneMappingExposure = d.expo; SC.setAerial(false); document.body.classList.remove('drone'); $('c').style.opacity = '';
}
function droneCam(W, H) {
  const d = drone, t = (performance.now() - d.t0) / 1000, end = DRONE.sat + DRONE.orbit; if (t >= end) { droneStop(); return false; }
  const k = dEase((t - DRONE.sat) / DRONE.orbit), top = Math.PI / 2 - 0.02, e = top + (DRONE.pitch * Math.PI / 180 - top) * dEase((t - DRONE.sat) / (DRONE.orbit * 0.6)), a = d.a0 + k * d.turn * Math.PI / 180;
  const S = droneSafe(), D = droneDist(d, a, e, S); // also leaves the view's axes in dD, dR, dU
  camera.position.copy(d.c).addScaledVector(dD, D); camera.up.copy(dU); camera.lookAt(d.c); camera.near = D * 0.08; camera.far = D * 6;
  scene.fog.near = D * 1.3; scene.fog.far = D * 2.8; // only the far distance turns to haze
  camera.setViewOffset(W, H, (0.5 - S.x) * W, (0.5 - S.y) * H, W, H);
  const n = d.lines[0].geometry.index.count, m = Math.floor(n / 6 * Math.min(1, t / DRONE.draw)) * 6; for (const l of d.lines) l.geometry.setDrawRange(0, m); d.end.visible = m >= n; d.scene.update(t);
  $('c').style.opacity = String(Math.max(0, Math.min(1, t / DRONE.fade, (end - t) / DRONE.fade)));
  return true;
}
addEventListener('pointerdown', (e) => { if (drone && !e.target.closest?.('button,a,input,label,.panel,.kpick')) droneStop(); }); // tap the scene to skip (the menu layer lies over the canvas, so listen on the page)

// ---------- Chaos Club home backdrop: all three games in one scene (client/home-scene.js), from the games' own models ----------
let party = null, homeFloor = null; // the rink floor texture is kept between visits
const partyOn = () => !!party && ($('home').style.display !== 'none' || lobbyBg()) && state === 'menu';
function partyScene(on) {
  if (party) { scene.remove(party.group); party.dispose(); party = null; world.visible = true; if (camera.view?.enabled) camera.clearViewOffset(); }
  $('home').classList.toggle('live', !!on && propsReady());
  if (!on || !propsReady()) return; // without the bridge props the home screen keeps its picture
  homeFloor ||= floorTex(false);
  party = createHomeScene({ low: !shiny(), seated: seatedBuddy, bumper: (c) => buildBumperModel(c, !shiny()), look: { road: roadTex, kerb: kerbTex, wall: wallTex, roadTile: ROAD_TILE, floor: homeFloor },
    kart: (c) => { if (!modelsReady()) return null; const k = new THREE.Group(); k.add(...buildKartModel(0, c, !shiny()).parts); return k; } });
  scene.add(party.group); world.visible = false; // the jungle track is hidden while the home scene is up
}
function partyTick(dt, t) {
  const W = innerWidth, H = innerHeight, narrow = W < 900, V = narrow ? { ...HOME_VIEW, ...HOME_VIEW.phone } : HOME_VIEW, sway = Math.sin(t * 0.2) * 1.2; // phones: further back and higher, so all three games fit the narrow screen
  camera.position.set(V.cam[0] + sway, V.cam[1], V.cam[2]); camera.up.set(0, 1, 0); camera.lookAt(V.look[0], V.look[1], V.look[2]);
  if (camera.fov !== V.fov) { camera.fov = V.fov; camera.updateProjectionMatrix(); }
  camera.setViewOffset(W, H, narrow ? 0 : -(V.at[0] - 0.5) * W, (0.5 - (narrow ? V.y : V.at[1])) * H, W, H);
  sun.position.set(70, 95, 45); sun.target.position.set(0, 0, -5);
  party.update(dt, t);
}

// ---------- camera ----------
let shake = 0, povT = 0;
const POV_CAM = { up: 0.9, back: -0.3, pitch: 2.0, roll: 0.8, fov: 90 }; // chin camera: height above the road, metres back of the kart's middle, look-down per 10 m, share of the helmet's lean it follows
// The arms in the rider's own view run from a point behind and below the camera to each glove on the bar. The shoulders of the normal
// animation lean and bob with the body, which pushed the cut end of the arm into view (v1.49 and before).
const vArmW = new THREE.Vector3(), vArmG = new THREE.Vector3();
function povArms(m) {
  camera.updateMatrixWorld(); m.updateMatrixWorld(true);
  for (const a of m.userData.arms) {
    const sx = a.shoulder.x < 0 ? -1 : 1;
    vArmW.set(sx * 0.34, -0.5, 0.45).applyMatrix4(camera.matrixWorld); m.worldToLocal(vArmW); // behind the lens, below it, level with the shoulder
    vArmG.copy(a.glove.position).applyMatrix4(m.userData.bar.matrix); // the bar is a child of the kart, so its matrix is already in kart space
    setLimb(a.arm, vArmW, vArmG);
  }
}
// v1.59: GTA-style mouse camera for both kart games (client/mouselook.js): click the game view to capture the mouse, move to look round.
const mouseCam = createOrbit(canvas, () => S, () => state === 'sumo' && !sumo.demoing() && !finSeq); // v1.67.5: Bumpy Karts only; in Gravity Karts the mouse no longer turns the camera (it made balloons hard to aim); B still looks back
// Browser checks only (URL has ?peek): __gkPeek(s, side, up, back, yawDeg) parks the camera at a point of the track. Off for players.
let peek = null;
if (/[?&]peek\b/.test(location.search)) { globalThis.__gkCrash = () => { if (player) { player.crash = 1; player.fallen = FALL_TIME; player.fallSide = 1; } }; globalThis.__gkPop = () => jumpPop(142.5, 5.3, true); }
if (/[?&]peek\b/.test(location.search)) globalThis.__gkTyres = (burst = 0, heat = 0) => { if (!player) return; player.burst = burst; player.tyT.fill(heat); player.tyW.fill(heat * 0.5); }; // look test only: set the player's burst mask and heat
let peekTurbo = 1; if (/[?&]peek\b/.test(location.search)) globalThis.__gkTurbo = (n = 1) => { peekTurbo = n; }; // browser checks only: run the race clock n times faster (headless Chrome draws about 10x slower than real time)
if (/[?&]peek\b/.test(location.search)) globalThis.__gkPeek = (s, side = 0, up = 6, back = 12, yaw = 0) => {
  if (!tr) return false; sample(tr, Math.max(0, Math.min(tr.len, s)), O); const at = new THREE.Vector3(); worldPos(O, side, at);
  const f = new THREE.Vector3(O.tx, 0, O.tz).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), (yaw * Math.PI) / 180);
  peek = { pos: at.clone().addScaledVector(f, -back).add(new THREE.Vector3(0, up, 0)), look: at.clone().addScaledVector(f, 30) }; return true;
};
function updCamera(dt, t) {
  if (peek) { camera.position.copy(peek.pos); camera.lookAt(peek.look); return; }
  if (state === 'sumo' || sumo.demoing()) return; // bumper sumo runs its own camera
  if (homeOn()) { homeTick(t); return; }
  if (partyOn()) { partyTick(dt, t); return; }
  if (state === 'menu' || !race) {
    sample(tr, 60, O); const a = t * 0.08;
    camera.position.set(O.x + Math.cos(a) * 45, O.y + 18, O.z + Math.sin(a) * 45); camera.up.set(0, 1, 0); camera.lookAt(O.x, O.y, O.z);
    if (camera.fov !== 60) { camera.fov = 60; camera.updateProjectionMatrix(); }
    return;
  }
  if (state === 'replay') { replayCam(dt); return; }
  const p = spec || player; kartFrame(p); // spectating: the camera follows the racer you are watching
  const m = meshes[race.karts.indexOf(p)]; const pov = S.view === 'pov' && !finSeq; // after the line the camera goes outside to watch the jump
  const back = lookingBack() && !spec;
  m.userData.upper.visible = !pov; // the rider is hidden only in the rider's own view
  if (backWas && !back) camInit = false; // letting go of B: jump straight back behind the kart
  let want, look;
  if (back && pov) { // hold B in the rider view: look straight behind from the rider's seat
    want = vP.clone().addScaledVector(vN, 1.1).addScaledVector(vF, 0.1);
    look = want.clone().addScaledVector(vF, -12).addScaledVector(vN, -1.5);
    camPos.copy(want); camLook.copy(look); camUp.copy(vN);
  } else if (back) { // hold B in the chase view: the camera swings round in front of the kart and looks back at it, so you see the whole kart and who is behind
    want = vP.clone().addScaledVector(vF, 5.2).addScaledVector(UP, 2.0);
    look = vP.clone().addScaledVector(vF, -4).addScaledVector(UP, 0.5);
    if (!backWas) { camPos.copy(want); camLook.copy(look); } // jump straight there (swinging round would pass through the kart)
    else { camPos.lerp(want, 1 - Math.exp(-dt * 7)); camLook.lerp(look, 1 - Math.exp(-dt * 12)); }
    camUp.lerp(UP, 1 - Math.exp(-dt * 4));
  } else if (pov) {
    // v1.50: a GoPro on the chin strap. It sits low and just ahead of the face, looks a little down the road, leans with the helmet,
    // and is wide (see the fov below). Your hands come in from the bottom corners, as in the real footage.
    povT += ((p.tuck ? 1 : 0) - povT) * Math.min(1, dt * 6);
    want = vP.clone().addScaledVector(vN, POV_CAM.up - povT * 0.12).addScaledVector(vF, POV_CAM.back - povT * 0.05);
    look = want.clone().addScaledVector(mouseCam.yaw ? vF.clone().applyAxisAngle(vN, -mouseCam.yaw) : vF, 10).addScaledVector(vN, -POV_CAM.pitch + mouseCam.pitch * 8); // v1.59: the mouse turns your head
    const roll = (m.userData.upper.rotation.z || 0) * POV_CAM.roll; // the helmet's lean, from the rider animation
    camPos.copy(want); camLook.copy(look); camUp.copy(vN).multiplyScalar(Math.cos(roll)).addScaledVector(vX, -Math.sin(roll)).normalize();
  } else if (finSeq && !spec) { // finish: a camera off to the side and behind, following the ramp jump and the landing
    const side = vR.clone().multiplyScalar(p.psi >= 0 ? -1 : 1);
    want = vP.clone().addScaledVector(vT, -7).addScaledVector(side, 4.5).addScaledVector(UP, 2.6 + Math.min(2, p.h || 0));
    look = vP.clone().addScaledVector(UP, 0.6);
    camPos.lerp(want, 1 - Math.exp(-dt * 3)); camLook.lerp(look, 1 - Math.exp(-dt * 8)); camUp.lerp(UP, 1 - Math.exp(-dt * 3));
  } else {
    const ap = Math.abs(p.psi), ca = p.psi * (ap < Math.PI / 2 ? 0.5 + 0.5 * (ap / (Math.PI / 2)) ** 2 : 1); // behind the kart: half its angle when it points downhill, all of it once it turns round
    const back = vT.clone().multiplyScalar(Math.cos(ca)).addScaledVector(vR, Math.sin(ca)).normalize();
    if (mouseCam.yaw) back.applyAxisAngle(UP, -mouseCam.yaw); // v1.59: the mouse swings the camera round the kart (GTA style)
    want = vP.clone().addScaledVector(back, -4.8).addScaledVector(UP, 1.9 - mouseCam.pitch * 2.4);
    if (tr.edge) { // riding a bobsleigh wall: keep the camera inside the run (behind the kart it would end up outside the wall), a little above it
      wallAt(tr, p.s, p.d, WAc);
      if (WAc.side && WAc.side === Math.sign(p.d)) {
        const e = WAc.side * p.d, pull = Math.max(0, e - (tr.halfW - RAMP_R * WAc.k)) + 0.7 * Math.max(0, p.h || 0);
        if (pull > 0) { sample(tr, p.s, O); want.x += WAc.side * O.tz * pull; want.z -= WAc.side * O.tx * pull; want.y += pull * 0.25; }
      }
    }
    look = vP.clone().addScaledVector(mouseCam.yaw ? vF.clone().applyAxisAngle(UP, -mouseCam.yaw) : vF, 3).addScaledVector(UP, 0.6 + mouseCam.pitch * 3);
    // v1.48: put back on the road after a fall: the kart is turned straight and moved, so the camera glides to its new place (about 0.9 s)
    // at a gentle pace that picks up again, instead of whipping round at the normal follow speed
    const fell = p.fallen > 0; if (fellWas && !fell) camEase = 0.9; fellWas = fell; camEase = Math.max(0, camEase - dt);
    const eased = camEase > 0 ? 1 - camEase / 0.9 : 1; // 0 right after the respawn, 1 when it has settled
    const f = camInit ? 1 - Math.exp(-dt * (mouseCam.moving() ? 12 : (2.5 + 4.5 * eased * eased) * (tr.snow ? 3 : 1))) : 1; // v1.70.3: the ski map is fast: follow three times tighter so the kart stays big enough to see it tilt // a moving mouse is followed tightly
    camPos.lerp(want, f); camLook.lerp(look, camInit ? 1 - Math.exp(-dt * (4 + 8 * eased * eased)) : 1);
    camUp.lerp(vN.clone().multiplyScalar(0.35).addScaledVector(UP, 0.65).normalize(), 1 - Math.exp(-dt * 4));
  }
  camInit = true; backWas = back;
  shake = Math.max(shake * Math.exp(-dt * 8), Math.max(0, p.v - 18) * 0.0035 + p.bump * 0.03 + p.wallHit * 0.012 + p.tip * 0.05 + boostFx * 0.02 + (p.fallen > 0 ? 0.12 : 0));
  camera.position.copy(camPos); camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake;
  camera.up.copy(camUp); camera.lookAt(camLook);
  const fov = (pov ? POV_CAM.fov : 70) + Math.min(pov ? 12 : 22, Math.abs(p.v) * 3.6 * 0.17) + p.slip * 6 + boostFx * 12;
  if (Math.abs(camera.fov - fov) > 0.2) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix(); }
  if (pov) povArms(m); // after the camera is placed: the arms start behind the lens, so they can never end in view
  const sx = Math.round(vP.x / 0.5) * 0.5, sy = Math.round(vP.y / 0.5) * 0.5, sz = Math.round(vP.z / 0.5) * 0.5; // snapped so shadows do not crawl
  sun.position.set(sx + 70, sy + 95, sz + 45); sun.target.position.set(sx, sy, sz); // lower sun: longer shadows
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
for (let i = 0; i < 200; i++) { const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false })); sprite.visible = false; puffGroup.add(sprite); puffs.push({ sprite, life: 0, max: 1, vx: 0, vy: 0, vz: 0, size: 1, grow: 1, alpha: 1 }); }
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
  kartFrame(k); vE.copy(vP).addScaledVector(vF, -0.95).addScaledVector(vN, 0.32); // the tail of the kart (the nose points along vF)
  const rate = Math.max(1, Math.round(dt * 120)); // about 2 puffs a frame at 60 fps
  for (let i = 0; i < rate; i++) {
    const j = () => (Math.random() - 0.5) * 0.8;
    spawnPuff(vE, { x: j() - vF.x * 2, y: 0.5 + Math.random() * 0.6, z: j() - vF.z * 2 }, 0.8, 0.5, 2.6, '#d4d4d4', 0.55, false); // grey smoke, drifting back
    spawnPuff(vE, { x: j() * 0.3, y: 0.1, z: j() * 0.3 }, 0.14, 0.7, -3, '#ff8a1f', 0.95, true);       // short orange flame
  }
}
// ---------- scrape sparks and dust, tyre smoke, wind streaks (art pass 2) ----------
const fxRate = () => (S.quality === 'lite' ? 0.2 : S.quality === 'low' ? 0.35 : S.quality === 'medium' ? 0.7 : 1);
const count = (perSec, dt) => { const e = perSec * dt; let n = Math.floor(e); if (Math.random() < e - n) n++; return n; };
const vS = new THREE.Vector3();
// v1.70.2: snow spray: a fine white plume off the four skis that grows with speed, a big roostertail when the kart skids or brakes, and a heap of snow when it slides on its side
function emitSnow(k, dt) {
  const q = fxRate(), r = () => (Math.random() - 0.5), sp = Math.min(1, Math.abs(k.v) / 30), hard = Math.max(k.sliding || 0, k.brake || 0, k.crash ? 1 : 0);
  kartFrame(k);
  const spots = k.crash ? [[0, 0.3], [0, -0.3], [-0.3, 0], [0.3, 0]] : [[-0.56, -0.64], [0.56, -0.64], [-0.56, 0.62], [0.56, 0.62]];
  for (const [x, z] of spots) {
    vS.copy(vP).addScaledVector(vR, x).addScaledVector(vF, z).addScaledVector(vN, 0.08);
    for (let n = count((24 * sp + 90 * hard) * q * (z < 0 ? 1 : 0.5), dt); n > 0; n--) spawnPuff(vS, { x: r() * 1.3 - vF.x * (1 + 2 * sp), y: 0.4 + Math.random() * (0.7 + 1.3 * hard), z: r() * 1.3 - vF.z * (1 + 2 * sp) }, 0.5 + 0.4 * Math.random(), 0.22 + 0.3 * hard, 1.6 + 1.5 * hard, '#f4f8fc', 0.55, false);
  }
}
function emitFx(k, dt) {
  if (tr.snow && Math.abs(k.v) > 2 && (k.crash || (!k.fly && !(k.h > 0.15)))) { emitSnow(k, dt); if (k.crash) return; } // v1.70.2: snow spray off the skis
  if (Math.abs(k.v) < 2 || k.fallen > 0) return;
  const q = fxRate(), r = () => (Math.random() - 0.5);
  if (k.wallHit > 0.25) {
    kartFrame(k); const side = Math.sign(k.d) || 1; vE.copy(vP).addScaledVector(vR, side * 0.55).addScaledVector(vN, 0.3);
    for (let i = count(110 * q, dt); i > 0; i--) spawnPuff(vE, { x: vF.x * -k.v * 0.2 + r() * 5, y: 1 + Math.random() * 2.5, z: vF.z * -k.v * 0.2 + r() * 5 }, 0.25 + Math.random() * 0.2, 0.1, -0.4, Math.random() < 0.5 ? '#ffb347' : '#fff0b0', 1, true); // sparks
    for (let i = count(30 * q, dt); i > 0; i--) spawnPuff(vE, { x: r() * 1.5, y: 0.6 + Math.random(), z: r() * 1.5 }, 0.7, 0.5, 2.2, '#b9b3a6', 0.45, false); // dust
  }
  if (k.tyT && (k.burst || k.tyT[0] + k.tyT[1] + k.tyT[2] + k.tyT[3] > 0.05)) { // v1.69.0: smoke from a hot tyre (grey, then black), sparks from a burst one
    kartFrame(k);
    for (let i = 0; i < 4; i++) {
      const T = k.tyT[i], bu = (k.burst >> i) & 1;
      if (!bu && T < 0.05) continue;
      vS.copy(vP).addScaledVector(vR, (i & 1 ? -1 : 1) * 0.62).addScaledVector(vF, i < 2 ? 0.62 : -0.66).addScaledVector(vN, 0.15);
      if (T >= 0.05) for (let n = count(45 * q * T, dt); n > 0; n--) spawnPuff(vS, { x: r() * 0.8 - vF.x * 1.2, y: 0.6 + Math.random() * 0.8, z: r() * 0.8 - vF.z * 1.2 }, 0.5 + T * 0.5, 0.7, 2.4, T > 0.5 ? '#1a1a1a' : '#8d8d8d', 0.35 + T * 0.35, false);
      if (bu && Math.abs(k.v) > 2) for (let n = count(70 * q, dt); n > 0; n--) spawnPuff(vS, { x: vF.x * -k.v * 0.15 + r() * 4, y: 0.8 + Math.random() * 2, z: vF.z * -k.v * 0.15 + r() * 4 }, 0.16 + Math.random() * 0.14, 0.1, -0.4, Math.random() < 0.5 ? '#ffb347' : '#ffe08a', 1, true);
    }
  }
  if ((k.rubShow || 0) > 0.02 && !(k.tyT && k.tyT[0] + k.tyT[1] + k.tyT[2] + k.tyT[3] > 0.05)) { // v1.68.2: a little grey tyre smoke where the karts rub
    kartFrame(k); for (const side of [-1, 1]) { vS.copy(vP).addScaledVector(vR, side * 0.62).addScaledVector(vN, 0.15); for (let i = count(25 * q, dt); i > 0; i--) spawnPuff(vS, { x: r() * 0.6 - vF.x * 1.2, y: 0.3 + Math.random() * 0.4, z: r() * 0.6 - vF.z * 1.2 }, 0.6, 0.3, 2.4, '#cfcfcf', 0.4, false); }
  }
  if (k.sliding > 0.15 && Math.abs(k.v) > 6) {
    kartFrame(k);
    for (const side of [-1, 1]) { vS.copy(vP).addScaledVector(vF, -0.6).addScaledVector(vR, side * 0.55).addScaledVector(vN, 0.12);
      for (let i = count(70 * q * Math.min(1, k.sliding * 2), dt); i > 0; i--) spawnPuff(vS, { x: r() * 0.8 - vF.x * 1.5, y: 0.5 + Math.random() * 0.6, z: r() * 0.8 - vF.z * 1.5 }, 0.9, 0.4, 3, '#ececec', 0.5, false); } // tyre smoke
  }
}
// thin white lines streaming past the camera: the faster you go, the longer and brighter they get
const WS = 28, wind = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, fog: false, depthWrite: false })), windP = [];
wind.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(WS * 6), 3)); wind.frustumCulled = false; camera.add(wind); scene.add(camera);
const respawnWind = (w, far) => { const a = Math.random() * 6.283, r = 1.4 + Math.random() * 4.5; w.x = Math.cos(a) * r; w.y = Math.sin(a) * r * 0.7; w.z = -(far ? 3 + Math.random() * 22 : 24); };
for (let i = 0; i < WS; i++) { const w = {}; respawnWind(w, true); windP.push(w); }
function stepWind(dt, v) {
  const on = !lowQ() && state !== 'menu' && v > 12; wind.visible = on; if (!on) return;
  wind.material.opacity = Math.min(0.5, (v - 12) / 30); const a = wind.geometry.attributes.position.array, len = 0.4 + v * 0.1;
  windP.forEach((w, i) => { w.z += v * 1.1 * dt; if (w.z > -1.5) respawnWind(w, false); const o6 = i * 6; a[o6] = w.x; a[o6 + 1] = w.y; a[o6 + 2] = w.z; a[o6 + 3] = w.x; a[o6 + 4] = w.y; a[o6 + 5] = w.z - len; });
  wind.geometry.attributes.position.needsUpdate = true;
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
const mirrorRT = new THREE.WebGLRenderTarget(384, 128), mirrorCam = new THREE.PerspectiveCamera(58, 3, 0.3, 1200);
const ovScene = new THREE.Scene(), ovCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
{
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: mirrorRT.texture, depthTest: false }));
  const uv = quad.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); // a mirror flips left and right
  ovScene.add(quad);
}
let mirrorN = 0, mirrorShown = false;
function drawMirror() {
  const wanted = S.mirror !== 'off' && !document.body.classList.contains('first') && (isTouch ? $('mirror').classList.contains('hud-show') : !lowQ()); // Mirror: Off hides it; phones: only when switched on in Customize controls (then on any graphics setting)
  const on = !!race && (state === 'online' || state === 'race') && wanted && !lookingBack();
  if (on !== mirrorShown) { mirrorShown = on; $('mirror').style.display = on ? 'block' : 'none'; }
  if (!on) return;
  const idx = race.karts.indexOf(player), mesh = meshes[idx];
  if (mirrorN++ % (resScale < 0.8 ? 3 : 2) === 0) { // the picture is refreshed every second frame; the frame itself is drawn every time
    kartFrame(player);
    mirrorCam.position.copy(vP).addScaledVector(vN, 1.05).addScaledVector(vF, 0.1); mirrorCam.up.copy(vN);
    mirrorCam.lookAt(vE.copy(mirrorCam.position).addScaledVector(vF, -10).addScaledVector(vN, -0.5));
    const wasVisible = mesh.visible, auto = renderer.shadowMap.autoUpdate; mesh.visible = false; renderer.shadowMap.autoUpdate = false;
    const undoCull = SC.mirrorCull(vP);
    renderer.setRenderTarget(mirrorRT); renderer.render(scene, mirrorCam); renderer.setRenderTarget(null); undoCull();
    mesh.visible = wasVisible; renderer.shadowMap.autoUpdate = auto;
  }
  const r = $('mirror').getBoundingClientRect(), x = r.left + 3, y = innerHeight - r.bottom + 3, w = r.width - 6, h = r.height - 6;
  renderer.setScissorTest(true); renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h);
  renderer.render(ovScene, ovCam);
  renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, innerHeight);
}
const lookingBack = () => !!(keys.KeyB || tb.tBk);

// ---------- water balloons and oil ----------
const balloonMeshes = new Map(), balloonGeo = new THREE.SphereGeometry(0.2, 10, 8), vB = new THREE.Vector3();
// aim dots: where a balloon thrown now would fly (balloon mode, mouse)
const AIM_N = 14, aimDots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthTest: false }), AIM_N);
aimDots.frustumCulled = false; aimDots.renderOrder = 5; aimDots.visible = false; scene.add(aimDots);
const aimLine = aimDots, mAim = new THREE.Matrix4();
function updAim() {
  const p = player;
  const canAim = online?.mode === 'balloon' ? !!p.balloon : online?.mode === 'powers' && POWERS[p.power]?.id === 'triple';
  aimDots.visible = state === 'online' && mouseAim && canAim && !p.finished && !(p.fallen > 0);
  if (!aimDots.visible) return;
  const dir = p.psi + input.aim, v = Math.max(0, p.v), vs = v * Math.cos(p.psi) + BALLOON_SPEED * Math.cos(dir), vd = v * Math.sin(p.psi) + BALLOON_SPEED * Math.sin(dir);
  for (let i = 0; i < AIM_N; i++) {
    const t = 0.1 + i * 0.09; // each dot is where the balloon will be a little later; the karts ahead move too, so lead them
    sample(tr, p.s + 1.2 + vs * t, O); worldPos(O, p.d + vd * t, vB);
    const sc = 1 - i * 0.03; mAim.makeScale(sc, sc, sc).setPosition(vB.x, vB.y + 0.9, vB.z); aimDots.setMatrixAt(i, mAim);
  }
  aimDots.instanceMatrix.needsUpdate = true;
}
// coloured water burst on the racer who was hit
function splash(k, color) {
  kartFrame(k); vE.copy(vP).addScaledVector(vN, 0.9);
  const r = () => Math.random() - 0.5, n = Math.round(60 * Math.max(0.4, fxRate()));
  for (let i = 0; i < n; i++) spawnPuff(vE, { x: r() * 7 + vF.x * k.v * 0.6, y: 1.5 + Math.random() * 4, z: r() * 7 + vF.z * k.v * 0.6 }, 0.7 + Math.random() * 0.4, 0.22, 0.9, i % 4 ? color : '#e8f6ff', 0.95, false);
}
// oil slicks: dark glossy puddles on the road
const slickMeshes = new Map(), slickGeo = new THREE.CircleGeometry(1, 22), mSlick = new THREE.Matrix4();
const slickMat = new THREE.MeshStandardMaterial({ color: '#0a0a12', roughness: 0.12, metalness: 0.7, transparent: true, opacity: 0.9, polygonOffset: true, polygonOffsetFactor: -2 });
const frameAt = { s: 0, d: 0, psi: 0, h: 0, v: 1, vy: 0 };
function updSlicks() {
  const live = new Set();
  for (const sl of online.slicks) {
    live.add(sl.id); if (slickMeshes.has(sl.id)) continue;
    const m = new THREE.Mesh(slickGeo, slickMat); frameAt.s = sl.s; frameAt.d = sl.d; kartFrame(frameAt);
    mSlick.makeBasis(vR, vT, vN); m.quaternion.setFromRotationMatrix(mSlick); m.scale.set(1.4, 1.8, 1); m.position.copy(vP).addScaledVector(vN, 0.05);
    scene.add(m); slickMeshes.set(sl.id, m);
  }
  for (const [id, m] of slickMeshes) if (!live.has(id)) { scene.remove(m); slickMeshes.delete(id); }
}
// ---------- power-ups mode: pads, zap domes, shields, shockwave ----------
let pads = [], padMeshes = [], zapMeshes = new Map(), shieldMeshes = new Map(), rings = [];
// A badge over each box: the power's colour, its icon and its name written out, so what is inside is never a guess
const iconTex = new Map();
function iconSprite(kind) {
  let t = iconTex.get(kind);
  if (!t) {
    const P = POWERS[kind], c = document.createElement('canvas'); c.width = 192; c.height = 192; const g = c.getContext('2d');
    g.fillStyle = P.color; g.strokeStyle = '#fff'; g.lineWidth = 8; g.beginPath(); g.arc(96, 78, 66, 0, 7); g.fill(); g.stroke();
    g.font = '76px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(P.icon, 96, 82);
    const label = P.name.toUpperCase(); g.font = '800 30px Barlow, "Arial Black", sans-serif'; const w = Math.min(184, g.measureText(label).width + 22);
    g.fillStyle = 'rgba(12,16,18,.88)'; g.beginPath(); if (g.roundRect) g.roundRect(96 - w / 2, 148, w, 40, 10); else g.rect(96 - w / 2, 148, w, 40); g.fill();
    g.fillStyle = '#fff'; g.fillText(label, 96, 169, 176);
    t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; iconTex.set(kind, t);
  }
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
}
const padGeo = new THREE.BoxGeometry(0.85, 0.85, 0.85), padMats = POWERS.map((P) => new THREE.MeshLambertMaterial({ color: P.color, emissive: new THREE.Color(P.color).multiplyScalar(0.35), transparent: true, opacity: 0.9 })); // each power its own colour
const zapGeo = new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), zapMat = new THREE.MeshBasicMaterial({ color: '#ffe14d', transparent: true, opacity: 0.35, depthWrite: false });
const shieldGeo = new THREE.SphereGeometry(1.25, 18, 12), shieldMat = new THREE.MeshBasicMaterial({ color: '#59d6ff', transparent: true, opacity: 0.22, depthWrite: false });
const ringGeo = new THREE.RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2), ringMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false });
function setupPowers(on) {
  for (const m of padMeshes) scene.remove(m); padMeshes = []; pads = [];
  for (const m of zapMeshes.values()) scene.remove(m); zapMeshes.clear();
  for (const m of shieldMeshes.values()) m.removeFromParent(); shieldMeshes.clear();
  for (const r of rings) scene.remove(r.m); rings = [];
  if (!on) return;
  pads = makePads(tr);
  for (const p of pads) {
    const g = new THREE.Group(); frameAt.s = p.s; frameAt.d = p.d; kartFrame(frameAt);
    const box = new THREE.Mesh(padGeo, padMats[p.kind]); box.position.y = 0.7; box.rotation.set(0.6, 0, 0.6); g.add(box); const ic = iconSprite(p.kind); ic.position.y = 1.95; ic.scale.set(1.6, 1.6, 1); g.add(ic);
    g.position.copy(vP); g.userData.ic = ic; g.userData.box = box; scene.add(g); padMeshes.push(g);
  }
}
function shockRing(k) { if (!k) return; kartFrame(k); const m = new THREE.Mesh(ringGeo, ringMat.clone()); m.position.copy(vP).addScaledVector(vN, 0.3); scene.add(m); rings.push({ m, t: 0 }); }
function updPowers() {
  const t = performance.now() / 1000;
  padMeshes.forEach((g, i) => { g.visible = !online.padsTaken.has(i); if (!g.visible) return; const bob = Math.sin(t * 3 + i) * 0.12; g.userData.box.rotation.y = t * 1.6 + i; g.userData.box.position.y = 0.7 + bob; g.userData.ic.position.y = 1.95 + bob; });
  const live = new Set();
  for (const z of online.zaps) {
    live.add(z.id); let m = zapMeshes.get(z.id);
    if (!m) { m = new THREE.Mesh(zapGeo, zapMat.clone()); scene.add(m); zapMeshes.set(z.id, m); }
    frameAt.s = z.s; frameAt.d = z.d; kartFrame(frameAt); m.position.copy(vP);
    const armed = z.age >= ZAP_ARM; m.scale.setScalar(ZAP_R * (armed ? 1 + Math.sin(t * 18) * 0.04 : Math.min(1, z.age / ZAP_ARM)));
    m.material.opacity = armed ? 0.32 + Math.sin(t * 22) * 0.12 : 0.15;
  }
  for (const [id, m] of zapMeshes) if (!live.has(id)) { scene.remove(m); m.material.dispose(); zapMeshes.delete(id); }
  race.karts.forEach((k, i) => {
    const on = k.shieldT > 0 && !k.finished; let m = shieldMeshes.get(i);
    if (on && !m) { m = new THREE.Mesh(shieldGeo, shieldMat); m.position.set(0, 0.6, 0.1); meshes[i].add(m); shieldMeshes.set(i, m); }
    if (m) m.visible = on && (k.shieldT > 2 || Math.floor(t * 8) % 2 === 0); // blinks when it is about to run out
  });
  for (let n = rings.length - 1; n >= 0; n--) { const r = rings[n]; r.t += 1 / 60; const s = 1 + r.t * 22; r.m.scale.set(s, 1, s); r.m.material.opacity = Math.max(0, 0.7 - r.t * 1.8); if (r.t > 0.4) { scene.remove(r.m); r.m.material.dispose(); rings.splice(n, 1); } }
}
function updBalloons() {
  const live = new Set();
  for (const b of online.balloons) {
    live.add(b.id);
    let m = balloonMeshes.get(b.id);
    if (!m) { m = new THREE.Mesh(balloonGeo, new THREE.MeshLambertMaterial({ color: kartColor(race.karts[b.owner], b.owner, false), emissive: '#1a4a8a' })); scene.add(m); balloonMeshes.set(b.id, m); }
    sample(tr, b.s, O); worldPos(O, b.d, vB); m.position.set(vB.x, vB.y + 0.9, vB.z);
  }
  for (const [id, m] of balloonMeshes) if (!live.has(id)) { scene.remove(m); m.material.dispose(); balloonMeshes.delete(id); }
  updAim(); if (online.mode === 'oil' || online.mode === 'powers') updSlicks(); if (online.mode === 'powers') updPowers();
  const who = (id) => (id === online.myId ? 'You' : race.karts[id].name || `Bot ${id + 1}`);
  for (const e of online.events.splice(0)) {
    if (e.type === 'hit') {
      splash(race.karts[e.id], kartColor(race.karts[e.by], e.by, false));
      if (e.id === online.myId) { toast(`💦 ${who(e.by)} splashed you!`, true); shake = Math.max(shake, 0.35); }
      else if (e.by === online.myId) toast(`💦 You hit ${who(e.id)}!`, false);
      else toast(`${who(e.by)} hit ${who(e.id)}`, false);
    } else if (e.type === 'pick') {
      if (e.id === online.myId) { const P = POWERS[e.kind]; toast(`${P.icon} ${P.name}: ${P.tip}`, false); }
    } else if (e.type === 'use') {
      const P = POWERS[e.kind]; if (P?.id === 'zap') toast(e.id === online.myId ? '⚡ Zap dropped ahead of the leader!' : `⚡ ${who(e.id)} zapped the leader's road!`, false);
      if (P?.id === 'shock') shockRing(race.karts[e.id]);
      if (P?.id === 'seeker' && e.id !== online.myId) toast(`🎯 ${who(e.id)} fired a Seeker!`, false);
    } else if (e.type === 'shock') {
      if (e.hits.includes(online.myId)) { toast(`💥 ${who(e.id)}'s shockwave got you!`, true); shake = Math.max(shake, 0.4); }
      else if (e.id === online.myId && e.hits.length) toast(`💥 Shockwave hit ${e.hits.length}!`, false);
    } else if (e.type === 'block') {
      if (e.id === online.myId) toast('🛡 Shield blocked it!', false); else if (e.by === online.myId) toast(`🛡 ${who(e.id)}'s shield blocked you`, false);
    } else if (e.type === 'zapped') {
      if (e.id === online.myId) { toast(`⚡ Zapped${e.by === online.myId ? ' by your own dome' : ` by ${who(e.by)}`}!`, true); shake = Math.max(shake, 0.4); }
      else if (e.by === online.myId) toast(`⚡ ${who(e.id)} hit your zap!`, false);
    } else if (e.type === 'oiled') {
      if (e.id === online.myId) { toast(`🛢 Oil! ${e.by === online.myId ? 'Your own slick' : `${who(e.by)}'s slick`}`, true); shake = Math.max(shake, 0.2); }
      else if (e.by === online.myId) toast(`🛢 ${who(e.id)} hit your oil!`, false);
    }
  }
  const p = player, el = $('bln');
  if (online.mode === 'powers') {
    const P = POWERS[p.power]; el.classList.toggle('dazed', p.daze > 0 || p.oil > 0);
    el.textContent = p.daze > 0 ? '💫 Hit! Steering wobbly' : p.oil > 0 ? '🛢 On oil! No grip' : P ? `${P.icon} ${P.name}: ${P.tip} (press Q / 🎁 button)` : '🎁 Drive over a box to grab a power';
    $('tH').textContent = P ? P.icon : '🎁'; $('tH').style.opacity = P ? 1 : 0.45;
    return;
  }
  if (online.mode === 'oil') {
    el.classList.toggle('dazed', p.oil > 0);
    el.textContent = p.oil > 0 ? '🛢 On oil! No grip' : p.oils > 0 ? `🛢 Oil ×${p.oils} (E / button drops it behind you)` : '🛢 Out of oil';
    return;
  }
  el.classList.toggle('dazed', p.daze > 0);
  el.textContent = p.daze > 0 ? '💦 Splashed! Steering wobbly' : p.balloon ? (mouseAim ? '💦 Ready: aim with the mouse, click or E' : '💦 Balloon ready (E / button)') : '💦 Reloading…';
}

// ---------- teasing emotes: preset pictures that float over a kart ----------
const emoTex = [], emoLive = []; let emoLast = -9;
function emoTexture(i) {
  if (emoTex[i]) return emoTex[i];
  const c = document.createElement('canvas'); c.width = c.height = 192; drawEmote(i, c); // v1.50: bright cartoon art instead of the pale system emoji
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return (emoTex[i] = t);
}
function showEmote(id, i) {
  const k = race?.karts[id]; if (!k || !EMOTES[i]) return;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: emoTexture(i), transparent: true, depthTest: false, fog: false, toneMapped: false })); spr.renderOrder = 20;
  scene.add(spr); emoLive.push({ spr, k, t: 0 });
  if (id !== (state === 'online' ? online.myId : player.id)) toast(`${k.name || `Bot ${id + 1}`} ${EMOTES[i]}`, false);
}
function updEmotes(dt) {
  for (let n = emoLive.length - 1; n >= 0; n--) {
    const e = emoLive[n]; e.t += dt;
    if (e.t > 2.6) { scene.remove(e.spr); e.spr.material.dispose(); emoLive.splice(n, 1); continue; }
    kartFrame(e.k); e.spr.position.copy(vP).addScaledVector(vN, 2.1 + e.t * 0.45);
    const pop = Math.min(1, e.t * 7), sz = (1.5 + 0.35 * Math.sin(e.t * 9) * Math.max(0, 1 - e.t)) * pop; // bounces in
    e.spr.scale.set(sz, sz, 1); e.spr.material.opacity = e.t < 2 ? 1 : Math.max(0, (2.6 - e.t) / 0.6);
  }
}
function sendEmote(i) {
  const now = performance.now() / 1000; if (now - emoLast < EMOTE_GAP) return; emoLast = now;
  if (state === 'online' && online) online.sendEmote(i); // shown when the server echoes it, so everybody sees the same
  else if (state === 'race' && race) showEmote(player.id, i);
}
for (let i = 0; i < EMOTES.length; i++) {
  const b = document.createElement('button'), n = document.createElement('small'), ic = document.createElement('canvas'); ic.width = ic.height = 96; drawEmote(i, ic); b.append(ic); n.textContent = i + 1; b.append(n);
  b.setAttribute('aria-label', 'Emote ' + (i + 1)); b.addEventListener('pointerdown', (e) => { e.preventDefault(); sendEmote(i); }); $('emoBar').appendChild(b);
}
// ---------- rival bots (solo): names, memory of how you raced them, talk before and during the race ----------
let rv = null, rvMem = emptyMemory(); const says = [];
try { rvMem = cleanMemory(JSON.parse(localStorage.getItem('gk-rivals') || 'null')); } catch (e) {}
const saveRivals = () => { try { localStorage.setItem('gk-rivals', JSON.stringify(rvMem)); } catch (e) {} };
const myName = () => { try { return (JSON.parse(localStorage.getItem('gk-profile') || '{}').name || '').trim() || 'rookie'; } catch (e) { return 'rookie'; } };
function setupRivals() {
  rv = null; clearSays();
  if (S.rivals !== 'on' || race.lanes) return;
  const bots = race.karts.filter((k) => k.isBot), picked = pickRivals(bots.length);
  if (first) { bots.forEach((k, i) => Object.assign(k, { name: picked[i].name, char: picked[i].char, color: picked[i].color })); return; } // names and faces, but no talk, no grudges and no long wait on the grid // a fresh mix of names every race
  bots.forEach((k, i) => {
    const r = picked[i], b = rvMem.bots[r.name];
    Object.assign(k, { rival: r, name: r.name, char: r.char, color: r.color, foe: player, carried: b ? b.grudge : 0 });
    k.aggro = aggroFor(r, k.carried);
  });
  race.time = -10; // ten seconds on the grid: time for some talk
  const used = new Set(); rv = { W: watchRace(), T: {}, bots, name: myName(), used, talk: preRaceTalk(rvMem, bots, myName(), Math.random, used), at: new Map(), last: -99, done: false };
}
function rivalSay(k, kind, { force = false, gap = 9 } = {}) {
  if (!rv || !k.rival) return;
  const now = race.time;
  if (!force && (now - rv.last < 2.5 || now - (rv.at.get(k) ?? -99) < gap)) return;
  rv.last = now; rv.at.set(k, now); showSay(k, rivalLine(kind, k.rival, rv.name, Math.random, rv.used));
}
function rivalEvents(evs) {
  for (const e of evs) {
    const k = e.k, r = k.rival; if (!r) continue;
    const t = tally(rv.T, e); k.aggro = aggroFor(r, liveGrudge(r, k.carried, t)); // what you do now changes how they race you now
    if (e.type === 'pinnedBy') rivalSay(k, 'pinnedNow', { gap: 4 });
    else if (e.type === 'rammedBy') rivalSay(k, 'rammedNow', { gap: 6 });
    else if (e.type === 'pinnedYou') rivalSay(k, 'pinYou', { gap: 4 });
    else if (e.type === 'passedYou') { if (liveGrudge(r, k.carried, t) > 2.5) rivalSay(k, 'revengePass'); else if (Math.random() < (r.style === 'calm' ? 0.3 : 0.6)) rivalSay(k, 'passYou'); }
    else if (e.type === 'youPassed' && Math.random() < 0.3) rivalSay(k, 'youPass');
  }
}
function rivalTick() {
  if (race.time < 0) { // grid talk, one line about every two seconds
    const next = rv.talk[0]; if (next && race.time > -9.2 + (4 - rv.talk.length) * 2.1) { rv.talk.shift(); rv.last = race.time; rv.at.set(next.k, race.time); showSay(next.k, next.text, 3.4); }
    return;
  }
  if (rv.done || !player.finished) return;
  rv.done = true; // you crossed the line: who beat you, and what they think of it
  const res = new Map(); for (const k of rv.bots) res.set(k, k.finished && k.finishTime < player.finishTime ? 'beat' : 'lost');
  const winners = rv.bots.filter((k) => res.get(k) === 'beat').sort((a, b) => b.carried - a.carried), losers = rv.bots.filter((k) => res.get(k) === 'lost');
  winners.slice(0, 2).forEach((k, i) => setTimeout(() => rv && rivalSay(k, 'winOverYou', { force: true }), 400 + i * 1600));
  if (losers.length) { const k = losers[Math.floor(Math.random() * losers.length)]; setTimeout(() => rv && rivalSay(k, 'loseToYou', { force: true }), 400 + Math.min(2, winners.length) * 1600); }
  remember(rvMem, rv.bots, rv.T, res); saveRivals();
}
// a speech bubble over the kart and a line in the race chat
function bubbleTex(name, text, col) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 160; const g = c.getContext('2d');
  g.font = '600 26px Barlow, sans-serif'; const words = text.split(' '), lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (g.measureText(t).width > 440 && cur) { lines.push(cur); cur = w; } else cur = t; } lines.push(cur);
  const L = lines.slice(0, 3), h = 46 + L.length * 30;
  g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); if (g.roundRect) g.roundRect(16, 4, 480, h, 18); else g.rect(16, 4, 480, h); g.fill();
  g.beginPath(); g.moveTo(240, h + 4); g.lineTo(272, h + 4); g.lineTo(256, Math.min(156, h + 26)); g.fill();
  g.fillStyle = col; g.font = '800 22px Barlow, sans-serif'; g.fillText(name, 34, 32, 212);
  g.fillStyle = '#16191c'; g.font = '600 26px Barlow, sans-serif'; L.forEach((l, i) => g.fillText(l, 34, 64 + i * 30));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function showSay(k, text, life = 3.2) {
  const col = kartColor(k, k.id, false), spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleTex(k.name, text, col), transparent: true, depthTest: false }));
  spr.renderOrder = 21; scene.add(spr); says.push({ spr, k, t: 0, life });
  feedLine(k.name, col, text, life > 4 ? 8000 : 6500);
}
// a line in the chat feed at the top of the race screen (names and text as text nodes: they can come from other players)
function feedLine(name, col, text, ms = 6500) {
  const row = document.createElement('div'); const b = document.createElement('b'); b.textContent = name + ' '; b.style.color = col;
  row.append(b, document.createTextNode(text)); $('rchat').appendChild(row); while ($('rchat').children.length > 3) $('rchat').firstChild.remove();
  setTimeout(() => row.remove(), ms);
}
// ---------- room chat in a race ----------
function roomChat(m) {
  if (lobby.isOpen() || state !== 'online' || !race) return; // in the lobby the chat list shows it
  const k = race.karts.find((x) => x.pid === m.id);
  if (k) showSay(k, m.text, 4.5); else feedLine(m.name, COLORS[m.color] || '#fff', m.text, 8000);
}
function openChat() {
  if (state !== 'online' || !lobby.inRoom()) return;
  for (const c in keys) keys[c] = false; // don't keep steering while typing
  $('chatBox').hidden = false; $('chatIn').value = ''; $('chatIn').focus();
}
function closeChat() { $('chatBox').hidden = true; $('chatIn').blur(); }
$('chatBox').addEventListener('submit', (e) => { e.preventDefault(); lobby.sendChat($('chatIn').value); closeChat(); });
$('chatIn').addEventListener('keydown', (e) => { if (e.code === 'Escape') { e.preventDefault(); closeChat(); } });
$('bChat').addEventListener('click', () => ($('chatBox').hidden ? openChat() : closeChat()));
function updSays(dt) {
  for (let n = says.length - 1; n >= 0; n--) {
    const e = says[n]; e.t += dt;
    if (e.t > e.life || !race) { scene.remove(e.spr); e.spr.material.map.dispose(); e.spr.material.dispose(); says.splice(n, 1); continue; }
    kartFrame(e.k); e.spr.position.copy(vP).addScaledVector(vN, 2.6);
    const d = e.spr.position.distanceTo(camera.position), sz = Math.max(Math.min(2.2, d * 0.2), d * 0.09) * Math.min(1, e.t * 6);
    e.spr.scale.set(sz, sz * 0.3125, 1); e.spr.material.opacity = e.t < e.life - 0.4 ? 1 : (e.life - e.t) / 0.4;
  }
}
function clearSays() { for (const e of says) { scene.remove(e.spr); e.spr.material.map.dispose(); e.spr.material.dispose(); } says.length = 0; $('rchat')?.replaceChildren(); }
$('rvReset').addEventListener('click', () => { rvMem = emptyMemory(); saveRivals(); $('rvReset').textContent = 'Rivalries reset ✓'; setTimeout(() => { $('rvReset').textContent = 'Reset rivalries'; }, 1800); });
$('mName').value = (() => { try { return JSON.parse(localStorage.getItem('gk-profile') || '{}').name || ''; } catch (e) { return ''; } })();
$('mName').addEventListener('input', (e) => { try { const p = JSON.parse(localStorage.getItem('gk-profile') || '{}'); p.name = e.target.value.slice(0, 12); localStorage.setItem('gk-profile', JSON.stringify(p)); } catch (err) {} });
$('mName').addEventListener('input', whoChip);

// Solo: the bots tease too, when they pass you or you pass them (rival bots off)
function botTease() {
  for (const k of race.karts) {
    if (!k.isBot) continue;
    const gap = k.s - player.s, side = gap > 3 ? 1 : gap < -3 ? -1 : (k.tz || 0);
    if (side !== (k.tz || 0) && k.tz !== undefined && k.tz !== 0 && race.time > 4 && race.time - (k.tzAt ?? -99) > 9 && Math.abs(player.v - k.v) < 40) {
      if (side === 1 && Math.random() < 0.55) { showEmote(k.id, [0, 1, 2][Math.floor(Math.random() * 3)]); k.tzAt = race.time; } // it passed you
      else if (side === -1 && Math.random() < 0.3) { showEmote(k.id, [3, 5][Math.floor(Math.random() * 2)]); k.tzAt = race.time; }
    }
    k.tz = side;
  }
}

// ---------- finish sequence: watch your ramp jump, then the results ----------
let finSeq = null; // { t, done } once you have crossed the line
let cdLast = null; // the start lights: a beep on 3, 2, 1 and the air horn on GO
function startSounds() {
  if (first?.waiting) return;
  const n = race.time < 0 ? Math.ceil(-race.time) : 0;
  if (n === cdLast) return;
  if (n >= 1 && n <= 3) AU.play('beep'); else if (n === 0 && cdLast !== null && cdLast >= 1) AU.play('horn');
  cdLast = n;
  const L = $('lights').children; for (let i = 0; i < 3; i++) L[i].className = n === 0 ? 'go' : race.time >= -3 && i < 4 - n ? 'red' : ''; // the start gantry: red, red, red, then all green
}
function finishSequence(dt) {
  const p = player;
  if (!p.finished) return;
  if (!finSeq) { finSeq = { t: 0, done: false }; AU.play('cheer', 1); } // the crowd at the line
  finSeq.t += dt;
  const settled = !(p.h > 0.05) && p.v < 2.5 && !(p.s > tr.fin && p.s < tr.fin + RAMP_AT + RAMP_L + 1);
  if (!finSeq.done && finSeq.t > 1.5 && (settled || finSeq.t > 7)) finSeq.done = true;
}
// solo only (online the server keeps time): slow motion while you go off the ramp and fly
function slowMo() {
  const p = player;
  if (!finSeq || finSeq.done || finSeq.t > 5) return 1;
  return p.h > 0.05 || (p.s > tr.fin + 1 && p.s < tr.fin + RAMP_AT + RAMP_L + 1) ? 0.35 : 1;
}
// a puff of dust when any kart lands from a jump
function landDust(k) {
  const h = k.h || 0; k._air = h > 0.05 ? Math.max(k._air || 0, h) : k._air || 0;
  if (h > 0.01 || !(k._air > 0.35)) { if (h <= 0.01) k._air = 0; return; }
  kartFrame(k); const r = () => Math.random() - 0.5, n = Math.round(26 * Math.max(0.4, fxRate()) * Math.min(2, k._air));
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283; spawnPuff(vP, { x: Math.cos(a) * 3 + vF.x * k.v * 0.3, y: 0.4 + Math.random(), z: Math.sin(a) * 3 + vF.z * k.v * 0.3 }, 0.9 + Math.random() * 0.5, 0.5, 2.4, k.s > tr.fin + 3 && Math.abs(k.d) > tr.halfW ? '#b6a57c' : '#c9c4b8', 0.55, false); }
  k._air = 0;
}

// ---------- replay: every race is recorded; watch it back with slow motion and a free camera ----------
const REC_F = ['s', 'd', 'psi', 'h', 'vy', 'v', 'steer', 'tuck', 'tip', 'fallen', 'fallSide', 'ghost', 'brake', 'yaw', 'boostT', 'out'], NF = REC_F.length, REC_HZ = 30;
let rec = null;
function recStart() { rec = { frames: [], times: [], next: -0.5, stopAt: Infinity, n: race.karts.length }; }
function recStep() {
  if (!rec || race.time < rec.next || race.time > rec.stopAt || rec.frames.length > REC_HZ * 2700) return;
  rec.next = race.time + 1 / REC_HZ;
  const f = new Float32Array(rec.n * NF);
  race.karts.forEach((k, i) => { for (let j = 0; j < NF; j++) f[i * NF + j] = +k[REC_F[j]] || 0; });
  rec.frames.push(f); rec.times.push(race.time);
  if (rec.stopAt === Infinity && (race.karts.every((k) => k.finished) || (player.finished && race.time - player.finishTime > 12))) rec.stopAt = race.time + 6; // the landings, then stop
  $('rpOpen').hidden = !(player.finished && rec.frames.length > 60);
}
const controls = new OrbitControls(camera, renderer.domElement); controls.enabled = false; controls.enableDamping = true; controls.minDistance = 2; controls.maxDistance = 90; controls.maxPolarAngle = Math.PI * 0.49;
const RP = { t: 0, speed: 0.25, playing: true, cam: 'finish', follow: 0, karts: null, back: null, tgt: new THREE.Vector3() };
let finishPlane = null;
function openReplay() {
  if (!rec || rec.frames.length < 30) return;
  RP.back = state; state = 'replay';
  RP.karts = race.karts.map((k) => ({ ...k })); RP.follow = race.karts.indexOf(player);
  for (const id of ['res', 'hud', 'tools', 'touch']) $(id).style.display = 'none';
  $('replay').style.display = 'flex'; $('mirror').style.visibility = 'hidden'; controls.enabled = true;
  if (!finishPlane) { // a see-through photo-finish wall across the line
    finishPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ff4d6d', transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })); scene.add(finishPlane);
  }
  sample(tr, tr.fin, O); worldPos(O, 0, finishPlane.position); finishPlane.position.y += 1.5; finishPlane.scale.set(tr.halfW * 2, 3, 1);
  finishPlane.rotation.set(0, Math.atan2(O.tx, O.tz), 0); finishPlane.visible = true;
  jumpTo('finish');
}
function closeReplay() {
  state = RP.back; controls.enabled = false; camInit = false; if (finishPlane) finishPlane.visible = false;
  $('replay').style.display = 'none'; $('mirror').style.visibility = ''; $('tools').style.display = 'flex'; $('hud').style.display = 'block'; $('touch').style.display = isTouch ? 'block' : 'none'; $('res').style.display = 'flex'; $('rpTags').replaceChildren();
}
function jumpTo(which) {
  const T = rec.times, fins = race.karts.filter((k) => k.finished && k.finishTime > 0).map((k) => k.finishTime);
  if (which === 'start') { RP.t = T[0]; RP.speed = 1; setCam('follow'); }
  else if (which === 'air') { // your biggest jump
    const me = race.karts.indexOf(player); let best = 0, bi = 0;
    rec.frames.forEach((f, i) => { if (f[me * NF + 3] > best && rec.times[i] < player.finishTime - 0.5) { best = f[me * NF + 3]; bi = i; } });
    RP.t = Math.max(T[0], T[bi] - 1.5); RP.speed = 0.35; RP.follow = me; setCam('follow');
  } else { RP.t = Math.max(T[0], (fins.length ? Math.min(...fins) : T[T.length - 1]) - 2.5); RP.speed = 0.25; setCam('finish'); }
  RP.playing = true; syncReplayUI(); replayPose(); placeReplayCam(true);
}
function setCam(c) { RP.cam = c; placeReplayCam(true); syncReplayUI(); }
// where the camera looks: the finish line, or the kart being followed
function replayTarget(out) {
  if (RP.cam === 'finish') { sample(tr, tr.fin, O); worldPos(O, 0, out); out.y += 0.8; return out; }
  kartFrame(RP.karts[RP.follow]); return out.copy(vP).addScaledVector(UP, 0.7);
}
function placeReplayCam(reset) {
  replayTarget(RP.tgt);
  if (!reset) return;
  sample(tr, RP.cam === 'finish' ? tr.fin : RP.karts[RP.follow].s, O);
  const side = new THREE.Vector3(-O.tz, 0, O.tx);
  camera.position.copy(RP.tgt).addScaledVector(side, RP.cam === 'finish' ? tr.halfW + 9 : 6).add(new THREE.Vector3(-O.tx, 0, -O.tz).multiplyScalar(RP.cam === 'finish' ? 3 : 7)).addScaledVector(UP, RP.cam === 'finish' ? 3 : 3.5);
  controls.target.copy(RP.tgt); camera.up.set(0, 1, 0); controls.update();
}
function replayPose() {
  const T = rec.times; let lo = 0, hi = T.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= RP.t) lo = m; else hi = m; }
  const f = Math.max(0, Math.min(1, (RP.t - T[lo]) / ((T[hi] - T[lo]) || 1))), A = rec.frames[lo], B = rec.frames[hi];
  RP.karts.forEach((k, i) => { for (let j = 0; j < NF; j++) { const a = A[i * NF + j], b = B[i * NF + j]; k[REC_F[j]] = j >= 7 && j <= 11 ? (f < 0.5 ? a : b) : a + (j === 2 ? wrapAngle(b - a) : b - a) * f; } k.finished = race.karts[i].finished && RP.t >= race.karts[i].finishTime; });
}
function replayFrame(dt, t) {
  const T = rec.times;
  if (RP.playing) { RP.t += dt * RP.speed; if (RP.t >= T[T.length - 1]) { RP.t = T[T.length - 1]; RP.playing = false; syncReplayUI(); } }
  replayPose();
  RP.karts.forEach((k, i) => { placeKart(k, meshes[i], t); meshes[i].visible = !(k.ghost > 0 && Math.floor(t * 10) % 2 === 0); });
  stepPuffs(dt * RP.speed);
  $('rpBar').value = String((RP.t - T[0]) / (T[T.length - 1] - T[0]) * 1000);
  $('rpTime').textContent = `${Math.max(0, RP.t).toFixed(2)} s · ${RP.speed === 1 ? 'normal speed' : `slow motion ${RP.speed}×`}`;
  replayTags();
}
function replayCam(dt) {
  const before = RP.tgt.clone(); replayTarget(RP.tgt);
  if (RP.cam === 'follow') camera.position.add(RP.tgt.clone().sub(before)); // carry the camera along, keep the angle you set
  controls.target.copy(RP.tgt); controls.update();
  if (camera.fov !== 55) { camera.fov = 55; camera.updateProjectionMatrix(); }
  sun.position.set(RP.tgt.x + 60, RP.tgt.y + 120, RP.tgt.z + 40); sun.target.position.copy(RP.tgt);
}
// names and finish gaps over the karts
const vTag = new THREE.Vector3();
function replayTags() {
  const box = $('rpTags'), fins = race.karts.filter((k) => k.finished).map((k) => k.finishTime), first = fins.length ? Math.min(...fins) : 0;
  while (box.children.length < RP.karts.length) box.appendChild(document.createElement('div'));
  RP.karts.forEach((k, i) => {
    const el = box.children[i]; kartFrame(k); vTag.copy(vP).addScaledVector(UP, 1.9).project(camera);
    const near = vP.distanceTo(camera.position) < 80 && vTag.z < 1;
    el.style.display = near ? 'block' : 'none'; if (!near) return;
    el.style.left = `${(vTag.x * 0.5 + 0.5) * innerWidth}px`; el.style.top = `${(-vTag.y * 0.5 + 0.5) * innerHeight}px`;
    const src = race.karts[i], name = src === player ? 'You' : src.name || `Bot ${i + 1}`;
    el.textContent = k.finished ? (src.finishTime === first ? `${name} · 1st ${src.finishTime.toFixed(2)} s` : `${name} · +${(src.finishTime - first).toFixed(2)} s`) : name;
    el.className = src === player ? 'me' : '';
  });
}
function syncReplayUI() {
  $('rpPlay').textContent = RP.playing ? '⏸' : '▶';
  document.querySelectorAll('#rpSpeed button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.sp === RP.speed)));
  document.querySelectorAll('#rpCam button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cam === RP.cam)));
  $('rpWho').textContent = RP.cam === 'follow' ? (race.karts[RP.follow] === player ? 'You' : race.karts[RP.follow].name || `Bot ${RP.follow + 1}`) : 'Finish line';
}
$('rpOpen').addEventListener('click', openReplay);
$('rpExit').addEventListener('click', closeReplay);
$('rpPlay').addEventListener('click', () => { if (!RP.playing && RP.t >= rec.times[rec.times.length - 1]) jumpTo('start'); else RP.playing = !RP.playing; syncReplayUI(); });
$('rpBar').addEventListener('input', (e) => { const T = rec.times; RP.t = T[0] + (+e.target.value / 1000) * (T[T.length - 1] - T[0]); });
$('rpSpeed').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { RP.speed = +b.dataset.sp; syncReplayUI(); } });
$('rpCam').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setCam(b.dataset.cam); });
$('rpHi').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) jumpTo(b.dataset.hi); });
const cycle = (d) => { RP.follow = (RP.follow + d + RP.karts.length) % RP.karts.length; setCam('follow'); };
$('rpPrev').addEventListener('click', () => cycle(-1)); $('rpNext').addEventListener('click', () => cycle(1));
addEventListener('keydown', (e) => {
  if (state !== 'replay') return;
  if (e.code === 'Space') { e.preventDefault(); $('rpPlay').click(); }
  if (e.code === 'ArrowLeft') cycle(-1); if (e.code === 'ArrowRight') cycle(1);
  if (e.code === 'Escape') closeReplay();
});

// ---------- loop ----------
let hudT = 0, shownOT = -1;
function drawRace(dt, t) {
  race.karts.forEach((k, i) => { placeKart(k, meshes[i], t); if (meshes[i].visible) { if (k.boostT > 0) emitBoost(k, dt); emitFx(k, dt); landDust(k); } });
  recStep();
  stepWind(dt, Math.abs(player.v));
  stepPuffs(dt);
  boostFx += ((player.boostT > 0 ? 1 : 0) - boostFx) * Math.min(1, dt * 8);
  const p = player; AU.update(p); AU.thump(Math.max(p.bump * 3, p.wallHit) > 2.5 && !p._th ? Math.max(p.bump * 3, p.wallHit) : 0);
  p._th = Math.max(p.bump * 3, p.wallHit) > 2.5;
  // a landing after a jump: thump and a jolt, harder the higher the jump
  const hNow = p.h || 0; p._top = hNow > 0.05 ? Math.max(p._top || 0, hNow) : p._top || 0;
  if (hNow <= 0.01 && p._top > 0.15) { AU.thump(3 + p._top * 8); shake = Math.max(shake, Math.min(0.35, p._top * 0.4)); p._top = 0; } else if (hNow <= 0.01) p._top = 0;
  hudT += dt; if (hudT > 0.05) { updHud(); hudT = 0; }
}
let lastDraw = 0, lagT = 0, liteAsked = false;
function lagCheck(ms) { // Low is still too slow after the automatic resolution drop: offer Lite (never switch without asking)
  if (ms > 200) return;
  if (liteAsked || S.quality !== 'low' || (state !== 'race' && state !== 'online')) { lagT = 0; return; }
  lagT = ftEma > 30 ? lagT + ms : 0; if (lagT < 6000) return; liteAsked = true;
  const el = document.createElement('div'); el.className = 'toast'; el.style.pointerEvents = 'auto'; el.textContent = 'Running slow? ';
  const b = document.createElement('button'); b.textContent = 'Switch to Lite'; b.className = 'btn'; b.style.marginLeft = '8px';
  b.onclick = () => { S.quality = 'lite'; save(); syncSeg(); applyQuality(); el.remove(); }; el.append(b); $('toasts').appendChild(el); setTimeout(() => el.remove(), 9000);
}
function frame(now) {
  requestAnimationFrame(frame);
  crazy.playing(((state === 'race' || state === 'online') && race && player && !first?.waiting && $('res').style.display !== 'flex') || (state === 'sumo' && $('suEnd').hidden)); // tells CrazyGames when someone is actually playing
  if (introOpen() && state !== 'race' && state !== 'online') { last = now; return; } // v1.67.1: a lesson covers the menu: stop drawing the 3D scene so the video gets the graphics card (it stalled on laptops)
  if (S.quality === 'lite' && S.fps !== 'max' && now - lastDraw < 29) return; lastDraw = now; // Lite: 30 fps by default (the 120 Hz simulation is unaffected)
  renderer.info.reset();
  const real = Math.max(0, Math.min(0.25, (now - last) / 1000)); // online must make 120 inputs a second even at low frame rates
  const dt = Math.min(0.05, real); adapt((now - last) || 16); lagCheck((now - last) || 16); last = now; const t = now / 1000;
  if (race && state === 'online') {
    readInput(); online.update(real, input); if (run && !online.results) tickRun(run, real, draftTarget, finishS(tr)); // our kart is predicted, the server has the final word
    if (S.smooth !== 'off' && !online.results) { // the drawn karts are copies, rewritten every frame, so they are simply moved on (nothing to put back)
      if (online.own.ready) moveOn(player, online.acc);
      if (online.others === 'ahead' && online.ex.ready) for (const k of race.karts) if (k !== player) moveOn(k, online.acc);
    }
    drawRace(dt, t); updNet(dt);
    for (const m of online.emotes.splice(0)) showEmote(m.id, m.e);
    if (online.mode !== 'basic') updBalloons(); else aimLine.visible = false;
    finishSequence(dt);
    if (online.results && $('res').style.display !== 'flex' && (!player.finished || (finSeq && finSeq.done))) { stopSpec(); showOnlineResults(); }
    else if (!online.results && finSeq && finSeq.done && !spec && !specOff) startSpec(); // nothing else to see while the others finish: watch them
    updSpec();
  } else if (race && state === 'race') {
    undoAhead(); // the true positions back before the physics moves on
    if (!phone.paused() && !first?.waiting) { readInput(); first?.frame(player, race.time, input, dt); acc += dt * slowMo() * (peekTurbo || 1); } else acc = 0; // phones: the race waits behind the rotate screen and the editor
    const h = 1 / 120;
    inputs.clear(); inputs.set(player.id, input);
    while (acc >= h) { stepRace(race, tr, S.tune, h, inputs); acc -= h; if (!tr.snow && rescue(player, race.time, h)) toast('Stuck? Back on the road!'); if (run && !player.finished) tickRun(run, h, draftTarget, finishS(tr)); if (rv) rivalEvents(rv.W.step(race, player, tr.halfW, h)); }
    if (S.smooth !== 'off') drawAhead(race.karts, acc);
    if (run && rv && !run.hunted) run.hunted = race.karts.some((k) => k !== player && k.aggro > 0.05); drawRace(dt, t); if (rv) rivalTick(); else botTease();
    finishSequence(dt);
    if (finSeq && finSeq.done) { resTimer += dt; if (spec) updSpec(); else if ($('res').style.display !== 'flex') showResults(); else if (Math.floor(resTimer * 2) !== Math.floor((resTimer - dt) * 2)) showResults(); }
  } else if (state === 'replay') replayFrame(dt, t);
  else if (state === 'sumo' || sumo.demoing()) { sumo.frame(dt); AU.update(null); } // a match, or the bots' match behind the Bumpy Karts menu
  else AU.update(null);
  phone.tick(); AU.score(); if (drone && !homeOn()) droneStop(); updCamera(dt, t); updSky(dt); mouseCam.tick(dt); SC.tickSea(dt); SC.update(camera.position, dt, race && player ? Math.abs(player.v) : 0, !!race && (state === 'race' || state === 'online')); updEmotes(dt); updSays(dt); callerTick(dt);
  renderer.render(scene, camera);
  if (state !== 'replay' && state !== 'sumo' && !sumo.demoing()) drawMirror();
}
// ---------- Bumper Sumo (solo vs bots) ----------
function sumoInput() {
  let th = 0, st = 0, dash = !!(keys.Space || keys.KeyE || keys.KeyQ || tb.tBo);
  if (keys.KeyW || keys.ArrowUp || keys.ShiftLeft || keys.ShiftRight || tb.tT) th += 1;
  if (keys.KeyS || keys.ArrowDown || tb.tB) th -= 1;
  if (keys.KeyA || keys.ArrowLeft || tb.tL) st -= 1;
  if (keys.KeyD || keys.ArrowRight || tb.tR) st += 1;
  if (tilt.on && S.tilt === 'on') st = Math.max(-1, Math.min(1, st + tilt.steer));
  for (const gp of navigator.getGamepads ? navigator.getGamepads() : []) {
    if (!gp) continue; const ax = gp.axes[0] || 0; if (Math.abs(ax) > 0.12) st = Math.max(-1, Math.min(1, st + ax));
    const rt = gp.buttons[7]?.value || 0, lt = gp.buttons[6]?.value || 0; th = Math.max(-1, Math.min(1, th + rt - lt));
    if (gp.buttons[0]?.pressed || gp.buttons[2]?.pressed) dash = true;
  }
  return { throttle: th, steer: st, dash };
}
const sumoRacers = (n) => [...ROSTER.slice(0, Math.max(1, n - 1)).map((r) => ({ name: r.name, color: COLORS[r.color], char: r.char, me: false })), { name: myName(), color: '#ff6a1a', char: cleanChar(+S.char || 0), me: true }];
const BUDDY_SIT = { leg: Math.PI / 2, arm: 1.1, armIn: 0.25, scale: 0.82, drop: -0.22 };
// ---------- the Caller (v1.42.3): no start lights. A scared marshal Buddy stands on the track and drops his arms to start the race ----------
// Then he runs for the nearest wall and vaults it. Looks only: it follows race.time, so solo and online start the same way. Karts pass through him for now.
const CALL = { up: 2.65, scale: 0.85, piv: 0.42 }; // the timing and physics live in shared/caller.js
const CPROF = [[0.30, 0.0], [0.41, 0.06], [0.445, 0.2], [0.435, 0.36], [0.40, 0.52], [0.35, 0.67], [0.29, 0.79], [0.21, 0.89], [0.11, 0.95], [0, 0.97]]; // the Buddy's body radius by height
const bodyR = (h) => { for (let i = 0; i < CPROF.length - 1; i++) { const [r0, z0] = CPROF[i], [r1, z1] = CPROF[i + 1]; if (h >= z0 && h <= z1 && z1 > z0) return r0 + (r1 - r0) * (h - z0) / (z1 - z0); } return 0.3; };
const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
let caller = null;
function callerReset() {
  if (!caller) return;
  scene.remove(caller.g); caller.g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.userData.own) o.material.dispose(); } }); caller = null;
}
function callerSpawn() {
  callerReset();
  if (!race || !buddyReady()) return;
  const b = makeBuddy('#2ecc71', 0, !shiny(), !lowQ());
  b.root.scale.setScalar(CALL.scale);
  b.eyes.forEach((e) => e.scale.setScalar(1.3)); // wide, scared eyes
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: '#2a0f18' })); // an open "oh no" mouth over the smile
  mouth.scale.set(0.05, 0.06, 0.02); mouth.position.set(0, 0.68, -0.35); mouth.userData.own = true; b.body.add(mouth);
  const drops = [];
  for (let i = 0; i < 6; i++) { // sweat drops running from the head down the body
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshBasicMaterial({ color: '#8fdcff', transparent: true, depthWrite: false }));
    m.scale.set(0.85, 1.4, 0.85); m.userData.own = true; m.visible = false; b.root.add(m); drops.push({ m, ph: i / 6, side: i % 2 ? 1 : -1 });
  }
  const piv = new THREE.Group(); piv.position.y = CALL.piv; b.root.position.y = -CALL.piv; piv.add(b.root); // he tumbles about his middle, not his feet
  const g = new THREE.Group(); g.add(piv); scene.add(g);
  caller = { g, piv, b, drops, sim: createCaller(race.seed >>> 0, tr.halfW || 4.2), acc: 0, t0: performance.now(), lastT: race.time };
}
function callerTick(dt) {
  if (!caller) return;
  const c = caller, b = c.b, live = (state === 'race' || state === 'online') && race && !finSeq;
  c.g.visible = live; if (!live) return;
  const tt = race.time, now = (performance.now() - c.t0) / 1000, m = c.sim;
  // physics at a fixed 120 Hz, following race.time (looks only: a hit never changes a kart)
  if (tt < c.lastT - 0.5) { c.sim = createCaller(race.seed >>> 0, tr.halfW || 4.2); } // restarted race
  c.acc += Math.max(0, Math.min(0.1, tt - c.lastT)); c.lastT = tt;
  const step = 1 / 120;
  while (c.acc >= step) {
    c.acc -= step;
    const hits = stepCaller(c.sim, tt - c.acc, step, race.karts);
    for (const hh of hits) { const me = race.karts.find((k) => k.id === hh.id) === player; AU.thump(me ? 6 + hh.v : 2 + hh.v * 0.5); if (me) shake = Math.max(shake, 0.25); }
  }
  const S = c.sim, mode = S.mode;
  let psi = Math.PI, h = S.h, up = 0, lean = 0, hop = 0, running = false, air = 0, rx = 0, rz = 0, flail = 0;
  if (mode === 'stand') { up = tt < 0 ? ease((tt + 1.8) / 0.9) : 1 - ease(tt / 0.16); } // arms creep up while he gulps, then swing down at GO
  else if (mode === 'run') { running = true; psi = S.side * Math.PI / 2; lean = -0.28; }
  else if (mode === 'vault') { psi = S.side * Math.PI / 2; air = 1; lean = -0.15; }
  else if (mode === 'safe') { psi = -Math.sign(S.d || S.side) * Math.PI / 2; up = 0.85 + Math.sin(now * 9) * 0.1; hop = Math.abs(Math.sin(now * 7)) * 0.08; } // safe outside the wall: phew, hands up
  else if (mode === 'fly') { rx = -S.rot; rz = S.roll * 0.6; flail = 1; up = 0.7; } // spinning through the air, arms and legs everywhere
  else if (mode === 'down' || mode === 'out') { rx = -Math.PI / 2; h = S.h - (CALL.piv - 0.2); flail = 0.25; } // flat on his back, legs twitching
  placeAt(c.g, S.s, S.d, psi, h);
  c.piv.rotation.set(rx, 0, rz);
  const shake2 = mode === 'stand' ? (0.045 + 0.02 * Math.max(0, up)) : 0;
  b.body.position.y = b.rest.bodyY + hop + (running ? Math.abs(Math.sin(now * 20)) * 0.07 : 0);
  b.body.rotation.z = Math.sin(now * 41) * shake2 + (running ? Math.sin(now * 10) * 0.06 : 0);
  b.body.rotation.x = lean;
  const ph = now * 20; // arms: up for the call, pumping when he runs, out for the vault, flailing when hit
  for (let i = 0; i < 2; i++) {
    const a = b.arms[i], r = b.rest.arms[i], sg = i ? 1 : -1;
    a.rotation.copy(r);
    a.rotation.z += sg * (up * CALL.up + (air ? (i ? 1.5 : 0.5) : 0));
    if (running) a.rotation.x += Math.sin(ph + i * Math.PI) * 0.8;
    if (air && !i) a.rotation.x += -1.2; // the free arm reaches ahead
    if (flail) a.rotation.x += Math.sin(now * 30 + i * 2) * 1.1 * flail;
    if (mode === 'stand' && up > 0.1) a.rotation.x += Math.sin(now * 33 + i) * 0.1; // trembling hands
  }
  b.legs.forEach((l, i) => { l.rotation.x = running ? Math.sin(ph + i * Math.PI) * 0.9 : air ? (i ? 1.0 : 1.5) : flail ? Math.sin(now * 26 + i * 3) * 0.9 * flail : (mode === 'stand' ? Math.sin(now * 37 + i) * 0.08 : 0); });
  b.eyes.forEach((e, i) => { e.position.copy(b.rest.eyes[i]); e.position.x += Math.sin(now * (mode === 'down' || mode === 'out' ? 8 : 29) + i * (mode === 'down' ? 3 : 1)) * (mode === 'down' ? 0.02 : 0.006); }); // dizzy eyes when down
  const sweating = mode !== 'safe' || S.rest < 1.2;
  for (const q of c.drops) {
    q.ph = (q.ph + dt * 0.85) % 1; const hh = 0.93 - q.ph * 0.75, r = bodyR(hh) + 0.03, th = q.side * (0.75 + 0.12 * Math.sin(q.ph * 6 + q.side));
    q.m.visible = sweating; q.m.position.set(Math.sin(th) * r, b.rest.bodyY + hh, -Math.cos(th) * r);
    q.m.material.opacity = Math.min(1, q.ph * 8) * Math.min(1, (1 - q.ph) * 4);
  }
}
function placeAt(obj, s, d, psi, h) { kartFrame({ s, d, psi, h: 0, vy: 0, v: 1 }); obj.position.copy(vP).addScaledVector(vN, h); obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(vX, vN, vF.clone().negate())); }

function seatedBuddy(color, hat = 3) { // the mascot in the racer's colour and chosen head item, sitting in the seat: legs forward under the hood, hands on the wheel
  if (!buddyReady()) return null;
  const b = makeBuddy(color, hat, !shiny(), false);
  for (const l of b.legs) l.rotation.x += BUDDY_SIT.leg;
  b.arms.forEach((a, i) => { a.rotation.x += BUDDY_SIT.arm; a.rotation.z += (i ? -1 : 1) * BUDDY_SIT.armIn; });
  b.root.scale.setScalar(BUDDY_SIT.scale); b.root.position.y = BUDDY_SIT.drop;
  const seat = new THREE.Group(); seat.add(b.root); return seat;
}
const sumo = createSumo({ scene, camera, $, toast, input: sumoInput, racers: sumoRacers, sfx: (name, ...a) => AU.play(name, ...a),
  riderFor: (char, color) => null, // riders are Blob Buddies now (buddyFor)
  buddyFor: seatedBuddy,
  mouse: () => mouseCam, // v1.59: GTA-style mouse camera behind your bumper car

  bumper: (color) => buildBumperModel(color, !shiny()),
  quality: () => S.quality, look: sumoLook,
  showWorld: (on) => { world.visible = on; } });
const touchLabels = { tT: 'Tuck', tB: 'Brake' };
function sumoScreen() {
  AU.init(); stopSpec(); setupPowers(false); clearSays(); homeScene(false); partyScene(false); callerReset();
  for (const m of meshes) dropKart(m); meshes = []; race = null; player = null; online = null; if (finishPlane) finishPlane.visible = false;
  state = 'sumo'; phone.applyLayout('bumpy'); for (const id of ['menu', 'home', 'bump', 'lobby']) $(id).style.display = 'none'; $('hud').style.display = 'none'; $('tools').style.display = 'none'; $('res').style.display = 'none'; $('mirror').style.visibility = 'hidden';
  if (isTouch) { $('touch').style.display = 'block'; $('tT').textContent = 'Drive'; $('tB').textContent = 'Reverse'; $('tBo').style.display = 'flex'; $('tBo').textContent = 'Dash'; $('tH').style.display = 'none'; }
  for (const k in keys) keys[k] = false;
}
// The solo menu's choices; a Bumpy Karts room created from that menu starts with them
function getBumpy() { return { bots: Math.max(1, Math.min(7, +S.bBots || 5)), options: { size: S.bSize, shrink: S.bShrink === 'on', rounds: +S.bRounds || 2, floor: S.bFloor, difficulty: S.bDiff } }; }
function startSumo() { sumoScreen(); sumo.start(getBumpy()); }
// Online Bumpy Karts: the room started a match (o is the OnlineSumo from client/sumo-net.js)
function startSumoOnline(o) {
  sumoScreen();
  sumo.startOnline(o, o.roster.map((r) => ({ name: r.name, color: COLORS[r.color] || '#ff6a1a', char: cleanChar(r.char), me: r.id === o.myId })));
}
function leaveSumoView() { // stop drawing the arena and put the touch buttons back as the race needs them
  if (state !== 'sumo') return;
  sumo.stop(); $('tT').textContent = touchLabels.tT; $('tB').textContent = touchLabels.tB; $('tBo').textContent = '🔥'; $('tBo').style.display = 'none'; $('mirror').style.visibility = '';
}
function exitSumo() {
  if (sumo.online()) { leaveSumoView(); lobby.quit(); return; } // online: leave the room
  leaveSumoView(); toMenu(); showSection('bump'); // back to the Bumpy Karts menu
}
$('bPlay').addEventListener('click', startSumo);
$('suExit').addEventListener('click', exitSumo); $('suMenu').addEventListener('click', afterAd(exitSumo));
$('suAgain').addEventListener('click', afterAd(() => { if (sumo.online()) { leaveSumoView(); lobby.rematch(); } else sumo.again(); })); // online: back to the room, marked ready

// ---------- home page: Gravity Karts or Bumpy Karts ----------
function showSection(which) {
  for (const id of ['home', 'menu', 'bump']) $(id).style.display = id === which ? 'flex' : 'none';
  if (which === 'bump' && state === 'menu') { if (!sumo.demoing()) sumo.startDemo(); $('bump').classList.add('live'); } // live bumper match behind the menu
  else if (sumo.demoing()) { sumo.stop(); $('bump').classList.remove('live'); }
  homeScene(which === 'menu'); partyScene(which === 'home'); // after the Bumpy demo stops (it turns the jungle world back on)
  $('menu').classList.toggle('live', which === 'menu' && !!homeG); // the live START-gate scene shows through
  if (which === 'menu') { setTrack(Number(S.track) || 0); trackText(); drawTrackCards(); syncSeg(); } }
let trackCardsDrawn = false;
function drawTrackCards() { if (trackCardsDrawn) return; trackCardsDrawn = true; document.querySelectorAll('#menu canvas[data-tp]').forEach((c) => drawPreview(c, +c.dataset.tp, 1, true)); }
$('goGravity').addEventListener('click', () => { AU.init(); showSection('menu'); });
$('goBumpy').addEventListener('click', () => { AU.init(); showSection('bump'); });
$('gHow').addEventListener('click', () => modal('howBox')); $('gSet').addEventListener('click', () => modal('setBox')); $('gWho').addEventListener('click', () => modal('setBox'));
for (const [id, d] of [['botM', -1], ['botP', 1]]) $(id).addEventListener('click', () => { const r = $('botR'); r.value = Math.max(0, Math.min(7, +r.value + d)); r.dispatchEvent(new Event('input')); });
$('bBotR').value = S.bBots; $('bBotN').textContent = S.bBots;
$('bBotR').addEventListener('input', (e) => { S.bBots = +e.target.value; $('bBotN').textContent = S.bBots; save(); });
for (const [id, d] of [['bBotM', -1], ['bBotP', 1]]) $(id).addEventListener('click', () => { const r = $('bBotR'); r.value = Math.max(1, Math.min(7, +r.value + d)); r.dispatchEvent(new Event('input')); });
const soonToast = () => toast('Coming soon');
for (const id of ['kCust', 'kLead']) $(id).addEventListener('click', soonToast);
document.querySelectorAll('#bump .kmode.soon').forEach((b) => b.addEventListener('click', soonToast));
$('kSet').addEventListener('click', () => modal('setBox')); $('kWho').addEventListener('click', () => modal('setBox'));
document.addEventListener('visibilitychange', () => AU.levels());
for (const [id, key] of [['musR', 'music'], ['sfxR', 'sfx']]) { // volume sliders on the home page
  const r = $(id), n = $(id.slice(0, 3) + 'N'); r.value = S[key]; n.textContent = S[key] + '%';
  r.addEventListener('input', () => { S[key] = +r.value; n.textContent = S[key] + '%'; save(); AU.init(); AU.levels(); });
}
// ---- Chaos Club home: top bar, settings and how-to panels, the card row
function whoChip() { const n = $('mName').value.trim() || 'Racer'; $('hName').textContent = n; $('kName').textContent = n; $('gName').textContent = n; $('hAv').textContent = n[0].toUpperCase(); }
function modal(id) { for (const m of ['setBox', 'howBox', 'misBox', 'garBox']) $(m).hidden = m !== id; document.querySelectorAll('.hnav button').forEach((b) => b.classList.toggle('on', b.id === { setBox: 'nSet', howBox: 'nHow' }[id] || (!id && b.id === 'nHome'))); }
$('nHome').addEventListener('click', () => { modal(null); $('home').scrollTo({ top: 0, behavior: 'smooth' }); });
$('hLogo').addEventListener('click', (e) => { e.preventDefault(); modal(null); });
$('nGames').addEventListener('click', () => { modal(null); $('games').scrollIntoView({ behavior: 'smooth', block: 'end' }); $('goGravity').focus({ preventScroll: true }); });
$('nHow').addEventListener('click', () => modal('howBox')); $('howClose').addEventListener('click', () => modal(null));
function setTab(t) { document.querySelectorAll('#setTabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.t === t))); document.querySelectorAll('#setBox [data-tab]').forEach((r) => { r.hidden = r.dataset.tab !== t; }); } // v1.77.0: settings in tabs
document.querySelectorAll('#setTabs button').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.t))); setTab('gfx');
$('nSet').addEventListener('click', () => modal('setBox')); $('hWho').addEventListener('click', () => modal('setBox')); $('setClose').addEventListener('click', () => modal(null));
addEventListener('keydown', (e) => { if (e.code === 'Escape' && (!$('setBox').hidden || !$('howBox').hidden)) modal(null); });
$('hPlay').addEventListener('click', () => { AU.init(); modal(null); lobby.open('', { back: 'home' }); });
$('goWall').addEventListener('click', () => { location.href = '/bridge'; }); // Bridge Basket Blast lives on its own page (v1.34)
const row = $('cardRow');
function cardPage() { const pages = Math.max(1, Math.round(row.scrollWidth / row.clientWidth + 0.45) ); const pg = Math.min(pages, Math.round(row.scrollLeft / row.clientWidth) + 1); $('cPage').textContent = `${pg} / ${pages}`; document.querySelector('.cnav').style.visibility = row.scrollWidth > row.clientWidth + 4 ? 'visible' : 'hidden'; }
$('cPrev').addEventListener('click', () => row.scrollBy({ left: -row.clientWidth, behavior: 'smooth' })); $('cNext').addEventListener('click', () => row.scrollBy({ left: row.clientWidth, behavior: 'smooth' }));
row.addEventListener('scroll', cardPage, { passive: true }); addEventListener('resize', cardPage);
if (CG) crazy.onUser(() => { if (crazy.userName) { $('mName').value = crazy.userName; whoChip(); } }); // v1.81.0
whoChip(); cardPage();
// v1.53: one game per page (Gravity Karts on /, Bumpy Karts on /bumpy, or baked into a CrazyGames build): no Chaos Club home page
showSection(GAME === 'bumpy' ? 'bump' : 'menu'); document.title = CG ? 'Gravity Karts: No Engine' : `Chaos Club presents ${GAME_NAME}`; if (CG) applyCG($);
// v1.65.2: lesson videos (Gravity Karts only); the basics opens on a first visit. The menu music pauses while one plays.
setupIntro({ onOpen: () => AU.ctx?.suspend().catch(() => {}), onClose: () => AU.ctx?.resume().catch(() => {}), onError: () => toast('Could not load the intro video', true) });
if (GAME !== 'gravity') { $('gGar').remove(); $('misGar').remove(); } // v1.67: the Garage is Gravity Karts only (for now)
if (GAME === 'gravity') { fillLessons($('howLessons'), (id) => { modal(null); playLesson(id); }); } else $('howLearn')?.remove();
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => AU.init(), { once: true, capture: true }); // browsers only allow sound after a first tap or key: the home music starts then

syncSeg(); buildTune(); applyQuality();
// v1.80.0: a new player starts in a race, not in the menu (a room link still goes to the room). Wait a little for the kart and rider first.
const invited = (!CG && location.hash.length > 1) || crazy.inviteRoom || crazy.instantMultiplayer;
if (GAME === 'gravity' && isNewPlayer(getProgress().totals.races)) {
  if (invited) { S.assist = 'on'; syncSeg(); } // a friend's first race: straight to the room, with steering assist
  else { await Promise.race([modelsIn, new Promise((r) => setTimeout(r, 6000))]); firstRace(); }
}
$('load').style.display = 'none'; crazy.loadingStop();
if (!CG) lobby.openFromLink();
// CrazyGames: a friend's invite link joins that room; "play with friends" from their site makes a room straight away
if (CG) for (const ev of ['touchend', 'click']) addEventListener(ev, () => { if (AU.ctx && AU.ctx.state !== 'running' && !introOpen()) AU.ctx.resume().catch(() => {}); }); // an iPhone call or app switch stops the sound until a tap starts it again
if (crazy.inviteRoom) lobby.joinCode(crazy.inviteRoom); else if (crazy.instantMultiplayer) lobby.instant();
crazy.onJoinRoom((code) => lobby.joinCode(code));
requestAnimationFrame(frame);
new MutationObserver(() => document.body.classList.toggle('resOpen', $('res').style.display === 'flex')).observe($('res'), { attributes: true, attributeFilter: ['style'] }); // v1.76.1: hide the race buttons while the results card is open
globalThis.__gkInfo = () => ({ mem: [renderer.info.memory.geometries, renderer.info.memory.textures], sceneKids: scene.children.length, groundOk: !groundInfo || groundInfo.meshes.every((m) => m.material === groundInfo.mat && !m.userData.col && !m.userData.pos && m.frustumCulled), view: [scene.fog.near, scene.fog.far, camera.near, camera.far, renderer.toneMappingExposure, skyGroup.visible, scene.background === SKY, scene.fog.color === SKY].join(' '), drone: drone && { t: +((performance.now() - drone.t0) / 1000).toFixed(2), scen: SC.stats(), calls: renderer.info.render.calls, tris: renderer.info.render.triangles }, worldOk: builtTr === tr && builtKind === SCN(), track: tr.id, scene: SCN(), state, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, fps: Math.round(1000 / ftEma), quality: S.quality, mouse: [+mouseCam.yaw.toFixed(2), +mouseCam.pitch.toFixed(2)], ...SC.stats() }); // for the browser checks
