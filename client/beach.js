// Dunk Dash scenery (v1.55.2): a bright toy-like beach world for the Blob Buddies (no human buildings).
// Left (-x): sand, striped umbrellas, beach balls, chunky palm trees with coconuts, a turquoise sea with floats and little
// round islands. Right (+x): a grassy island with four empty, marked plots waiting for the Hexagon courses 3 to 6.
// Puffy clouds all round. All made in code (no download). |x| < PH is the pool; the walkway is the next 5 m.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (repeat) t.repeat.set(...repeat); return t;
}
const seaTex = canvasTex(256, 256, (g, w, h) => { // bright turquoise with cartoon wave crests
  g.fillStyle = '#17c4e8'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 46; i++) { g.strokeStyle = `rgba(255,255,255,${0.35 + Math.random() * 0.3})`; g.lineWidth = 3 + Math.random() * 3; g.lineCap = 'round'; const x = Math.random() * w, y = Math.random() * h; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 10, y - 7, x + 20, y); g.quadraticCurveTo(x + 30, y + 7, x + 40, y); g.stroke(); }
}, [30, 45]);
const sandTex = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#ffe6a3'; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,200,120,.45)' : 'rgba(255,255,235,.7)'; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 1.5, 0, 7); g.fill(); } }, [16, 50]);
const grassTex = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#7ee05a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 300; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(60,170,60,.35)' : 'rgba(200,255,150,.5)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 4); } }, [30, 60]);
function signTex(title, sub, color) {
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = color; g.beginPath(); g.roundRect(8, 8, w - 16, h - 16, 40); g.fill(); g.lineWidth = 12; g.strokeStyle = '#ffffff'; g.stroke();
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.font = '400 70px Bungee, Impact, sans-serif'; g.fillText(title, w / 2, 112);
    g.font = '800 40px Barlow, sans-serif'; g.fillText(sub, w / 2, 182);
  });
}
const PLOTS = [['COURSE 3', 'Climb & Swing · soon', '#ff7a45'], ['COURSE 4', 'Soap Slide · soon', '#2fb6ff'], ['COURSE 5', 'Trapdoor Sprint · soon', '#b86bff'], ['COURSE 6', 'Raft Escape · soon', '#ff4f9a']];

// a chunky cartoon palm: a curved, ringed trunk with coconuts (trunk geometry) and fat drooping leaves (leaf geometry)
function palmGeos(low) {
  const trunk = [], leaves = [], seg = low ? 4 : 6, H = 7.5;
  for (let i = 0; i < seg; i++) {
    const t0 = i / seg, t1 = (i + 1) / seg, bend = (t) => 1.6 * t * t, r = 0.5 - 0.16 * t0;
    const c = new THREE.CylinderGeometry(r * 0.82, r, H / seg, low ? 7 : 10, 1); const dx = bend(t1) - bend(t0);
    c.rotateZ(-Math.atan2(dx, H / seg)); c.translate((bend(t0) + bend(t1)) / 2, (t0 + t1) / 2 * H, 0); trunk.push(c);
  }
  const top = new THREE.Vector3(1.6, H, 0);
  for (let i = 0; i < 3; i++) { const s = new THREE.SphereGeometry(0.34, 8, 6); const a = (i / 3) * Math.PI * 2; s.translate(top.x + Math.cos(a) * 0.38, H - 0.4, Math.sin(a) * 0.38); trunk.push(s); }
  const fronds = low ? 6 : 8;
  for (let i = 0; i < fronds; i++) {
    const f = new THREE.PlaneGeometry(1.7, 4.4, 2, 4); f.translate(0, 2.2, 0);
    const p = f.attributes.position; for (let k = 0; k < p.count; k++) { const y = p.getY(k), x = p.getX(k); p.setZ(k, -0.11 * y * y + 0.25 * Math.abs(x)); p.setX(k, x * (1 - y / 5.6)); } // droop, fold, taper
    f.rotateX(-1.05 + (i % 2) * 0.3); f.rotateY((i / fronds) * Math.PI * 2); f.translate(top.x, top.y, top.z); leaves.push(f);
  }
  const crown = new THREE.SphereGeometry(0.6, 8, 6); crown.translate(top.x, top.y, top.z); leaves.push(crown);
  return { trunk: mergeGeometries(trunk.map((g) => g.toNonIndexed())), leaves: mergeGeometries(leaves.map((g) => g.toNonIndexed())) };
}

export function buildBeach(g, { PH, L, P0, P1, WY, low, sh }) {
  const lam = (o) => new THREE.MeshLambertMaterial(o), gy = WY - 0.51, mid = -L / 2, E = PH + 5;
  const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.receiveShadow = sh; g.add(m); return m; };
  const sand = lam({ map: sandTex }), grass = lam({ map: grassTex });
  // left: beach, then the sea
  box(36, 1, 700, sand, -(E + 18), gy, mid);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 1400).rotateX(-Math.PI / 2), lam({ map: seaTex })); sea.position.set(-(E + 36 + 450), WY - 0.75, mid); g.add(sea);
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 700).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthWrite: false }));
  foam.position.set(-(E + 36) - 1.4, WY - 0.7, mid); g.add(foam);
  // the pool's two ends: sand; right: a big grassy island (the Hexagon's building plots)
  box(2 * E, 1, 300, sand, 0, gy, -P0 + 5 + 150); box(2 * E, 1, 300, sand, 0, gy, -P1 - 5 - 150);
  box(300, 1, 700, grass, E + 150, gy, mid);
  // the four empty plots for courses 3 to 6: a soft outlined pad, corner flags and a sign
  const span = P1 - P0, plotW = Math.min(34, span / 4 - 4);
  PLOTS.forEach(([title, sub, col], i) => {
    const z = P0 + (i + 0.5) * (span / 4), x = E + 12 + plotW / 2;
    box(plotW, 0.12, plotW, lam({ color: '#f4fff0' }), x, WY + 0.06, -z);
    box(plotW - 1.2, 0.14, plotW - 1.2, lam({ color: '#b9f29c' }), x, WY + 0.07, -z);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { box(0.15, 2.4, 0.15, lam({ color: '#ffffff' }), x + dx * plotW / 2, WY + 1.2, -z + dz * plotW / 2); box(0.9, 0.6, 0.05, lam({ color: col }), x + dx * plotW / 2 + 0.45, WY + 2.1, -z + dz * plotW / 2); }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(7, 3.5), new THREE.MeshBasicMaterial({ map: signTex(title, sub, col), side: THREE.DoubleSide }));
    sign.position.set(x - plotW / 2 + 1, WY + 4.2, -z); sign.rotation.y = -Math.PI / 2; g.add(sign);
    box(0.3, 2.5, 0.3, lam({ color: '#ffffff' }), x - plotW / 2 + 1, WY + 1.25, -z);
  });
  // palm trees: thick on the beach, a few on the grass and at the ends
  const spots = [];
  for (let i = 0; i < (low ? 24 : 40); i++) spots.push([-(E + 3 + ((i * 29) % 30)), P0 - 40 + ((i * 53) % (span + 80)), i]);
  for (let i = 0; i < (low ? 8 : 14); i++) spots.push([E + 6 + ((i * 41) % 60) + (i % 2 ? 50 : 0), P0 - 30 + ((i * 67) % (span + 60)), i + 40]);
  const geos = palmGeos(low), trunks = new THREE.InstancedMesh(geos.trunk, lam({ color: '#d39a5c' }), spots.length), leaves = new THREE.InstancedMesh(geos.leaves, lam({ color: '#3fdc5a', side: THREE.DoubleSide }), spots.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  spots.forEach(([x, z, i], k) => { q.setFromAxisAngle(up, (i * 2.399) % (Math.PI * 2)); s3.setScalar(0.9 + ((i * 17) % 10) / 22); p3.set(x, WY, -z); m4.compose(p3, q, s3); trunks.setMatrixAt(k, m4); leaves.setMatrixAt(k, m4); });
  trunks.castShadow = leaves.castShadow = sh; g.add(trunks, leaves);
  // striped beach umbrellas and big beach balls on the sand
  const stripes = ['#ff4f6d', '#ffc21a', '#2fb6ff', '#7cff5a', '#b86bff'];
  for (let i = 0; i < (low ? 6 : 12); i++) {
    const x = -(E + 6 + ((i * 37) % 24)), z = P0 + ((i * 71) % span), col = stripes[i % stripes.length];
    box(0.12, 2.6, 0.12, lam({ color: '#ffffff' }), x, WY + 1.3, -z);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.8, 0.9, 10, 1, true), lam({ color: col, side: THREE.DoubleSide })); cap.position.set(x, WY + 2.9, -z); g.add(cap);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 8), lam({ color: stripes[(i + 2) % stripes.length] })); ball.position.set(x + 2.2, WY + 0.45, -z + 1.5); ball.castShadow = sh; g.add(ball);
  }
  // in the sea: round little islands with a palm, and floating rings and ducks
  for (let i = 0; i < 4; i++) {
    const x = -(E + 80 + i * 55), z = mid + (i - 1.5) * 90, r = 9 + (i % 2) * 5;
    const isl = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), lam({ color: '#ffe6a3' })); isl.scale.y = 0.35; isl.position.set(x, WY - 0.8, z); g.add(isl);
    const top = new THREE.Mesh(new THREE.SphereGeometry(r * 0.7, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), lam({ color: '#5fd65a' })); top.scale.y = 0.35; top.position.set(x, WY - 0.2, z); g.add(top);
  }
  const floats = [];
  for (let i = 0; i < 10; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.3, 8, 16).rotateX(Math.PI / 2), lam({ color: stripes[i % stripes.length] }));
    ring.position.set(-(E + 42 + ((i * 23) % 40)), WY - 0.65, mid + (i - 5) * 22); ring.userData.live = true; g.add(ring); // bobs: not merged floats.push(ring);
  }
  // puffy clouds all round (a few white balls each)
  const puff = new THREE.SphereGeometry(1, 10, 8), cloudMat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false });
  const nC = low ? 10 : 18, clouds = new THREE.InstancedMesh(puff, cloudMat, nC * 4);
  for (let i = 0, k = 0; i < nC; i++) {
    const a = (i / nC) * Math.PI * 2 + 0.3, r = 220 + (i % 3) * 40, cx = Math.cos(a) * r, cz = mid + Math.sin(a) * r, cy = 45 + (i % 4) * 12;
    for (let j = 0; j < 4; j++) { const s = 9 + ((i + j) % 3) * 4; p3.set(cx + (j - 1.5) * 10, cy + (j % 2) * 4, cz + ((j * 7) % 5)); s3.set(s * 1.3, s, s); q.identity(); m4.compose(p3, q, s3); clouds.setMatrixAt(k++, m4); }
  }
  g.add(clouds);
  let t = 0;
  return { tick(dt) { t += dt; seaTex.offset.x += dt * 0.01; seaTex.offset.y += dt * 0.025; floats.forEach((f, i) => { f.position.y = WY - 0.65 + Math.sin(t * 1.4 + i) * 0.12; }); } };
}
