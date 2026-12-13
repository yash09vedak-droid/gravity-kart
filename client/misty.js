// Misty Pass dressing (v1.50), from a real gravity-kart run: the steel-cable railed bridge on a green deck, trees and poles with
// yellow-black hazard rings and warning signs, hydrangea planters. Everything stands beside the road, outside the walls, so it
// is scenery only: no new physics. The data lives in shared/tracks.js (tr.bridge, tr.scenery).
import * as THREE from 'three';

function labelTex(lines, bg, fg, w = 256, h = 160, diamond = false) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#2a1500'; g.lineWidth = 8; g.strokeRect(5, 5, w - 10, h - 10);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const words = String(lines).split(' '), rows = words.length > 2 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : words;
  rows.forEach((r, i) => { let fs = diamond ? 40 : 46; g.font = `900 ${fs}px "Arial Black", Arial, sans-serif`; while (g.measureText(r).width > w - 36 && fs > 14) { fs -= 2; g.font = `900 ${fs}px "Arial Black", Arial, sans-serif`; } g.fillText(r, w / 2, h / 2 + (i - (rows.length - 1) / 2) * (fs + 6)); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

function stripes(worldTex) { // yellow and black bands round a pole's foot
  const c = document.createElement('canvas'); c.width = 64; c.height = 16; const g = c.getContext('2d');
  for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#141414' : '#f5c400'; g.fillRect(i * 16, 0, 16, 16); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 1); worldTex.push(t); return t;
}

export function buildMisty(ctx) {
  const { tr, world, sample, worldPos, strip, wlam, groundAt, SC, kerbTex, roadTex, worldTex, quality = 1 } = ctx;
  const o = {}, p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), HW = tr.halfW;
  const sideAt = (s, side) => (side === 'out' ? -Math.sign(sample(tr, s, o).kap || 1) : side === 'in' ? Math.sign(sample(tr, s, o).kap || 1) : side);
  const mat = (opts) => wlam(opts), add = (m) => { m.castShadow = true; world.add(m); return m; };
  const steel = mat({ color: '#b9c0c8' }), steelDark = mat({ color: '#5d656e' }), wood = mat({ color: '#6b4a2b' }), concrete = mat({ color: '#8d8d86' }), hazard = mat({ map: stripes(worldTex) });

  // ---- the bridge: a green-painted deck over the road, and a curved steel-cable railing instead of the green boards ----
  for (const [s0, s1] of tr.bridge || []) {
    strip(s0, s1, -HW, HW, 0.03, 1 / 6, mat({ map: roadTex, color: '#59b7a6' }), 1);
    const posts = [], cables = [], DS = 2;
    for (const side of [-1, 1]) {
      for (let s = s0; s <= s1; s += DS) {
        sample(tr, s, o); worldPos(o, side * (HW + 0.12), p);
        const ox = o.tz * side, oz = -o.tx * side; // outward, along the ground (the road's right-hand normal, times the side)
        const lean = (h) => 0.18 * h * h; // the ribs bow outward as they rise
        if (((s - s0) / DS) % 2 === 0) posts.push([p.x, p.y, p.z, ox, oz, o.tx, o.tz]);
        for (const h of [0.25, 0.5, 0.75, 1.0]) cables.push([p.x + ox * lean(h), p.y + h * 1.1, p.z + oz * lean(h), s, h, side]);
      }
    }
    // posts: slim leaning ribs
    const pg = new THREE.CylinderGeometry(0.03, 0.04, 1.3, 5), pm = new THREE.InstancedMesh(pg, steelDark, posts.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1);
    posts.forEach(([x, y, z, ox, oz], i) => { v.set(ox * 0.12, 1, oz * 0.12).normalize(); q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v); M.compose(new THREE.Vector3(x + ox * 0.1, y + 0.62, z + oz * 0.1), q, sc); pm.setMatrixAt(i, M); });
    pm.castShadow = true; world.add(pm);
    // cables: one thin tube between each pair of neighbouring points, four heights, plus a thicker top rail
    const byKey = new Map(); for (const c of cables) { const k = `${c[5]}|${c[4]}`; (byKey.get(k) || byKey.set(k, []).get(k)).push(c); }
    const segs = []; for (const list of byKey.values()) for (let i = 1; i < list.length; i++) segs.push([list[i - 1], list[i]]);
    const cg = new THREE.CylinderGeometry(0.012, 0.012, 1, 4), cm = new THREE.InstancedMesh(cg, steel, segs.length);
    segs.forEach(([c0, c1], i) => { a.set(c0[0], c0[1], c0[2]); b.set(c1[0], c1[1], c1[2]); v.subVectors(b, a); const len = v.length(); q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.divideScalar(len || 1)); M.compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(c0[4] === 1 ? 2.2 : 1, len, c0[4] === 1 ? 2.2 : 1)); cm.setMatrixAt(i, M); });
    world.add(cm);
  }

  // ---- props beside the road ----
  const at = (s, side, out) => { sample(tr, s, o); worldPos(o, side * (HW + out), p); const yaw = Math.atan2(-o.tx, -o.tz); return { x: p.x, y: p.y - 0.25, z: p.z, yaw, tx: o.tx, tz: o.tz, side }; };
  const faceRoad = (P) => P.yaw; // sign boards face the oncoming kart (back up the hill)
  const ring = (P, r, h = 0.45) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.05, h, 16), hazard); m.position.set(P.x, P.y + h / 2 - 0.1, P.z); m.receiveShadow = true; world.add(m); return m; };
  const slab = (P, w, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, d), concrete); m.position.set(P.x, P.y - 0.1, P.z); m.rotation.y = P.yaw; m.receiveShadow = true; world.add(m); };
  const board = (P, text, kind, y) => {
    const diamond = kind === 'diamond', t = labelTex(text, diamond ? '#ff9a1a' : kind === 'warn' ? '#ff7a1a' : '#f2c300', '#1a1008', 256, diamond ? 256 : 160, diamond);
    worldTex.push(t); const w = diamond ? 1.15 : 1.5, h = diamond ? 1.15 : 0.95, m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }));
    m.position.set(P.x, P.y + y, P.z); m.rotation.y = faceRoad(P); if (diamond) m.rotation.z = Math.PI / 4; world.add(m); return m;
  };
  for (const [kind, s, side0, text] of tr.scenery || []) {
    const side = sideAt(s, side0);
    if (kind === 'tree') { // a big tree right at the edge, a hazard ring round its foot
      const P = at(s, side, 1.7); slab(P, 3.4, 3.4); ring(P, 0.95);
      if (!SC.ready() || !SC.prop(world, 'TreeBig_A', P.x, P.y + 0.1, P.z, P.yaw, 1.15)) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 9, 7), wood); t.position.set(P.x, P.y + 4.5, P.z); t.castShadow = true; world.add(t); }
    } else if (kind === 'post') { // the pole in the corner, ringed in yellow and black, a warning board on it
      const P = at(s, side, 1.5); slab(P, 1.8, 1.8); ring(P, 0.7, 0.55);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 4.6, 8), wood); pole.position.set(P.x, P.y + 2.3, P.z); pole.castShadow = true; world.add(pole);
      board(P, text || 'WATCH OUT', 'warn', 2.1);
    } else if (kind === 'sign') { // an orange board on two posts
      const P = at(s, side, 1.4);
      for (const k of [-0.6, 0.6]) { const q = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 6), steelDark); q.position.set(P.x + P.tx * k, P.y + 0.85, P.z + P.tz * k); world.add(q); }
      board(P, text, 'warn', 1.5);
    } else if (kind === 'diamond') { // the diamond tree-warning sign on a pole
      const P = at(s, side, 1.4); const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.5, 6), steelDark); pole.position.set(P.x, P.y + 1.25, P.z); world.add(pole);
      board(P, text, 'diamond', 2.5);
    } else if (kind === 'planter') { // a concrete planter of white hydrangea
      const P = at(s, side, 2.2); const box = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.9, 1.4), concrete); box.position.set(P.x, P.y + 0.35, P.z); box.rotation.y = P.yaw + Math.PI / 2; box.castShadow = true; world.add(box);
      const blooms = new THREE.InstancedMesh(new THREE.SphereGeometry(0.28, 8, 6), mat({ color: '#f4f6ff' }), 14), M = new THREE.Matrix4(), q = new THREE.Quaternion(); const ca = Math.cos(box.rotation.y), sa = Math.sin(box.rotation.y);
      for (let i = 0; i < 14; i++) { const u = ((i % 7) / 6 - 0.5) * 2.2, w = (Math.floor(i / 7) - 0.5) * 0.5, r = 0.8 + ((i * 37) % 10) / 25; M.compose(new THREE.Vector3(P.x + u * ca + w * sa, P.y + 1.0 + (i % 3) * 0.08, P.z - u * sa + w * ca), q, new THREE.Vector3(r, r * 0.85, r)); blooms.setMatrixAt(i, M); }
      world.add(blooms);
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.2, 1.2), mat({ color: '#2f7a3a' })); leaf.position.set(P.x, P.y + 0.85, P.z); leaf.rotation.y = box.rotation.y; world.add(leaf);
    }
  }
}
