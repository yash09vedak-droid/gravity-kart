// The Short climb ring on screen (v1.76.0): candy foam blocks round the pool, drawn from the block list in shared/mount.js (each block
// is a box turned to follow the ring). Teal skipping boxes with yellow tops (four wobble), bounce pads on pedestals, the soapy blue track
// with fixed purple walls, the coral climbing wall with heart holds, the ledge, the rope swing, the landing, the wide moving belt ramp
// with foam bars riding down it, the top, and the attackers' lift in the middle. tick() moves what moves.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { barAt } from '../shared/mount.js';

const COL = { teal: '#22c3b4', cap: '#ffd23f', lime: '#8bd346', coral: '#ff6f61', purple: '#9b5de5', soap: '#7fd8ff', sand: '#ffe2a0', rope: '#d9a066', post: '#ff9f1c', belt: '#4a4f63', lift: '#ff9f1c', heart: ['#ffd23f', '#22c3b4', '#9b5de5', '#ff4fa3'] };

export function buildTier(B, at, sh) {
  const S = B.cfg, g = new THREE.Group(), own = [], mats = new Map(), W = S.WATER, tick = [];
  const mat = (c) => { if (!mats.has(c)) { const m = new THREE.MeshLambertMaterial({ color: c }); mats.set(c, m); own.push({ material: m }); } return mats.get(c); };
  const box = (w, h, d, c, r = 0.12) => { const geo = new RoundedBoxGeometry(w, h, d, 2, Math.max(0.01, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01))); const m = new THREE.Mesh(geo, typeof c === 'string' ? mat(c) : c); m.castShadow = m.receiveShadow = sh; own.push({ geometry: geo }); return m; };
  const frame = (k, y = 0) => { const f = new THREE.Group(); f.position.copy(at(k.cx, y, k.cz)); f.rotation.y = -k.a; g.add(f); return f; }; // local x = along the ring, local z = toward the middle
  let n = 0; const lift = () => (n++ % 2) * 0.004; // tiny height steps so overlapping pieces don't flicker
  const column = (k, body, top, topH = 0.3) => { const f = frame(k, lift()), hb = k.top - topH - W, L = 2 * k.hu, D = 2 * k.hw; const a = box(L, hb, D, body, 0.1), b = box(L, topH, D, top, 0.08); a.position.y = W + hb / 2; b.position.y = k.top - topH / 2; f.add(a, b); return f; };
  // the moving belt: chevrons that scroll down the ramp
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 32; const c2 = cv.getContext('2d'); c2.fillStyle = COL.belt; c2.fillRect(0, 0, 64, 32); c2.fillStyle = '#ffd23f'; c2.beginPath(); c2.moveTo(38, 6); c2.lineTo(20, 16); c2.lineTo(38, 26); c2.lineTo(50, 26); c2.lineTo(32, 16); c2.lineTo(50, 6); c2.fill(); // arrows pointing down the ramp
  const beltTex = new THREE.CanvasTexture(cv); beltTex.colorSpace = THREE.SRGBColorSpace; beltTex.wrapS = beltTex.wrapT = THREE.RepeatWrapping; beltTex.repeat.set(16, 7); const beltMat = new THREE.MeshLambertMaterial({ map: beltTex }); own.push({ material: beltMat }, { material: { dispose: () => beltTex.dispose() } });
  const heart = new THREE.Shape(); heart.moveTo(0, -0.12); heart.bezierCurveTo(-0.2, 0, -0.12, 0.14, 0, 0.06); heart.bezierCurveTo(0.12, 0.14, 0.2, 0, 0, -0.12);
  const heartGeo = new THREE.ExtrudeGeometry(heart, { depth: 0.07, bevelEnabled: false }); own.push({ geometry: heartGeo });
  const pads = new Map(), walls = new Map(), suds = [];
  for (const k of B.blocks) {
    const L = 2 * k.hu, D = 2 * k.hw;
    if (k.kind === 'start') column(k, COL.sand, COL.sand, 0.3);
    else if (k.kind === 'plat' || k.kind === 'ledge' || k.kind === 'land') column(k, COL.coral, COL.lime, 0.35);
    else if (k.kind === 'top') column(k, COL.purple, COL.lime, 0.35);
    else if (k.kind === 'soap') { // soapy track: a coral base and a shiny blue running-water top with a few suds
      column(k, COL.coral, COL.soap, 0.2);
      for (let i = 0; i < 4; i++) { const u = -k.hu + 0.3 + i * (L / 4), w = ((i * 37) % 10) / 10 * D - k.hw; suds.push([k.cx + Math.cos(k.a) * u - Math.sin(k.a) * w, k.top + 0.03, k.cz + Math.sin(k.a) * u + Math.cos(k.a) * w, 0.09 + 0.05 * ((i * 7) % 3)]); }
    } else if (k.kind === 'box') { // teal box with a yellow top; the wobbly ones turn round the middle of their top
      const f = frame(k, k.top), piv = new THREE.Group(); f.add(piv); const hb = k.top - 0.22 - W, body = box(L, hb, D, COL.teal, 0.15), cap = box(L, 0.22, D, COL.cap, 0.1); body.position.y = -0.22 - hb / 2; cap.position.y = -0.11; piv.add(body, cap);
      if (k.wobble) tick.push(() => { piv.rotation.z = k.wobble.tu; piv.rotation.x = -k.wobble.tw; });
    } else if (k.kind === 'pad') { // a teal pedestal and an orange target that squashes when it throws you
      const f = frame(k, 0), hb = k.top - W, ped = new THREE.Mesh(new THREE.CylinderGeometry(k.disc, k.disc * 1.08, hb, 24), mat(COL.teal)); own.push({ geometry: ped.geometry }); ped.position.y = W + hb / 2; ped.castShadow = ped.receiveShadow = sh; f.add(ped);
      const p = new THREE.Group(); p.position.y = k.top; f.add(p);
      [[k.disc, '#ff9f1c'], [k.disc * 0.72, '#ffffff'], [k.disc * 0.44, '#ff4d4d'], [k.disc * 0.18, '#ffffff']].forEach(([r, c], i) => { const geo = new THREE.CylinderGeometry(r, r, 0.08, 28); own.push({ geometry: geo }); const m = new THREE.Mesh(geo, mat(c)); m.position.y = 0.04 + i * 0.012; p.add(m); });
      const st = { sq: 0 }; pads.set(B.blocks.indexOf(k), st); tick.push((dt) => { st.sq = Math.max(0, st.sq - dt * 4); p.scale.set(1 + st.sq * 0.15, 1 - st.sq * 0.6, 1 + st.sq * 0.15); });
    } else if (k.kind === 'wall') { // v1.83.0 a fixed purple post: a shield. It only jiggles when a balloon bursts on it
      const H = k.top - k.base, f = frame(k, k.base), m = box(L, H, D, COL.purple, 0.22), st = { sq: 0 }; m.position.y = H / 2; f.add(m); walls.set(B.blocks.indexOf(k), st);
      tick.push((dt) => { st.sq = Math.max(0, st.sq - dt * 3); m.scale.set(1 + 0.12 * st.sq, 1 - 0.05 * st.sq, 1 + 0.12 * st.sq); });
    } else if (k.kind === 'climb') { // a coral wedge with heart handholds
      const q = k.slope, run = q.u1 - q.u0, rise = q.y1 - q.y0, f = frame(k, 0), geo = new THREE.BufferGeometry(), zA = -k.hw, zB = k.hw, x0 = q.u0, x1 = q.u1, y0 = q.y0, y1 = q.y1;
      const P = [[x0, W, zA], [k.hu, W, zA], [k.hu, y1, zA], [x1, y1, zA], [x0, y0, zA], [x0, W, zB], [k.hu, W, zB], [k.hu, y1, zB], [x1, y1, zB], [x0, y0, zB]];
      const quads = [[0, 1, 2, 3, 4], [5, 9, 8, 7, 6], [4, 3, 8, 9], [3, 2, 7, 8], [1, 6, 7, 2], [0, 4, 9, 5], [0, 5, 6, 1]], pos = [];
      for (const qd of quads) for (let i = 1; i < qd.length - 1; i++) for (const j of [qd[0], qd[i], qd[i + 1]]) pos.push(...P[j]);
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals(); own.push({ geometry: geo }); const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: COL.coral, side: THREE.DoubleSide })); own.push({ material: m.material }); m.castShadow = m.receiveShadow = sh; f.add(m);
      const nrm = new THREE.Vector3(-rise, run, 0).normalize(), qn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), nrm), len = Math.hypot(run, rise); let c = 0;
      for (let u = 0.45; u < len - 0.15; u += 0.7) for (let zz = -k.hw + 0.4; zz < k.hw - 0.2; zz += 0.8) { const s = u / len, h = new THREE.Mesh(heartGeo, mat(COL.heart[c++ % 4])); h.quaternion.copy(qn); h.position.set(x0 + run * s, y0 + rise * s, zz + ((u * 10) % 3) * 0.1 - 0.1).addScaledVector(nrm, 0.01); f.add(h); }
    } else if (k.kind === 'belt') { // v1.83.0: one wide straight ramp: a purple wedge, the moving belt on top, a rail on both sides, and the foam bars riding down
      const q = k.slope, run = q.u1 - q.u0, rise = q.y1 - q.y0, a = Math.atan2(rise, run), f = frame(k, 0), len = Math.hypot(run, rise), sh2 = new THREE.Shape(); sh2.moveTo(q.u0, W); sh2.lineTo(q.u1, W); sh2.lineTo(q.u1, q.y1 - 0.1); sh2.lineTo(q.u0, q.y0 - 0.1);
      const geo = new THREE.ExtrudeGeometry(sh2, { depth: D, bevelEnabled: false }).translate(0, 0, -k.hw), base = new THREE.Mesh(geo, mat(COL.purple)); own.push({ geometry: geo }); base.castShadow = base.receiveShadow = sh; f.add(base);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, D), beltMat); own.push({ geometry: plate.geometry }); plate.rotation.z = a; plate.position.set(Math.sin(a) * 0.05, (q.y0 + q.y1) / 2 - 0.05, 0); plate.receiveShadow = sh; f.add(plate);
      for (const s of [-1, 1]) { const r = box(len, 0.3, 0.24, COL.post, 0.1); r.rotation.z = a; r.position.set(0, (q.y0 + q.y1) / 2 + 0.02, s * (k.hw + 0.12)); f.add(r); }
      const barGeo = new RoundedBoxGeometry(2 * S.BAR_R, S.BAR_H, D - 0.1, 2, 0.16), bc = document.createElement('canvas'); bc.width = 64; bc.height = 8; const b2 = bc.getContext('2d'); for (let i = 0; i < 8; i++) { b2.fillStyle = i % 2 ? '#ffffff' : '#ff3b4e'; b2.fillRect(i * 8, 0, 8, 8); }
      const barTex = new THREE.CanvasTexture(bc); barTex.colorSpace = THREE.SRGBColorSpace; const barMat = new THREE.MeshLambertMaterial({ map: barTex }); own.push({ geometry: barGeo }, { material: barMat }, { material: { dispose: () => barTex.dispose() } });
      const bs = Array.from({ length: S.BARS }, () => { const m = new THREE.Mesh(barGeo, barMat); m.castShadow = sh; m.rotation.z = a; f.add(m); return m; });
      tick.push(() => bs.forEach((m, n) => { const u = barAt(B, n), edge = Math.min(1, (S.BELT_L / 2 - Math.abs(u)) / 0.35); m.scale.y = Math.max(0.02, edge); m.position.set(u, (q.y0 + q.y1) / 2 + u * (rise / run) + (S.BAR_H / 2) * edge, 0); })); // they rise out of the belt at the top and sink into it at the bottom
    }
  }
  { const geo = new THREE.SphereGeometry(1, 6, 5), im = new THREE.InstancedMesh(geo, mat('#ffffff'), suds.length), m4 = new THREE.Matrix4(); own.push({ geometry: geo }); suds.forEach(([x, y, z, r], i) => im.setMatrixAt(i, m4.makeScale(r, r, r).setPosition(at(x, y, z)))); im.frustumCulled = false; g.add(im); } // v1.83.0: all the suds in one draw call
  tick.push((dt) => { beltTex.offset.x += dt * S.BELT * 16 / S.BELT_L; }); // the chevrons run down the ramp
  // the rope swing: an orange frame across the gap and the rope down to its knot
  const R = S.ROPE, A = B.ra, nx = -A.az, nz = A.ax, postGeo = new THREE.CylinderGeometry(0.16, 0.2, A.y + 0.4 - W, 10), beamGeo = new THREE.CylinderGeometry(0.14, 0.14, 3.6, 10); own.push({ geometry: postGeo }, { geometry: beamGeo });
  for (const s of [-1.6, 1.6]) { const p = new THREE.Mesh(postGeo, mat(COL.post)); p.castShadow = sh; p.position.copy(at(A.x + nx * s, (W + A.y + 0.4) / 2, A.z + nz * s)); g.add(p); }
  const beam = new THREE.Mesh(beamGeo, mat(COL.post)); beam.position.copy(at(A.x, A.y + 0.2, A.z)); beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx, 0, nz)); g.add(beam);
  const ropeGeo = new THREE.CylinderGeometry(0.045, 0.045, 1, 6).translate(0, -0.5, 0), knotGeo = new THREE.SphereGeometry(0.11, 10, 8); own.push({ geometry: ropeGeo }, { geometry: knotGeo });
  const rope = new THREE.Mesh(ropeGeo, mat(COL.rope)), knot = new THREE.Mesh(knotGeo, mat(COL.rope)); rope.castShadow = sh; rope.position.copy(at(A.x, A.y, A.z)); g.add(rope, knot);
  const top = at(A.x, A.y, A.z), dn = new THREE.Vector3(0, -1, 0), tmp = new THREE.Vector3();
  tick.push(() => { const end = at(B.rope.x, B.rope.y, B.rope.z), held = B.runner.mode === 'rope'; tmp.copy(end).sub(top); const l = tmp.length(); rope.scale.set(1, held ? l + 0.25 : l, 1); rope.quaternion.setFromUnitVectors(dn, tmp.normalize()); knot.position.copy(end); });
  // the attackers' lift: an orange column with a lime deck that rises with each checkpoint
  const lk = B.lift, colGeo = new THREE.CylinderGeometry(lk.disc - 0.3, lk.disc - 0.1, 1, 28), deckGeo = new THREE.CylinderGeometry(lk.disc, lk.disc, 0.3, 32); own.push({ geometry: colGeo }, { geometry: deckGeo });
  const col = new THREE.Mesh(colGeo, mat(COL.lift)), deck = new THREE.Mesh(deckGeo, mat(COL.lime)); col.castShadow = deck.castShadow = deck.receiveShadow = sh; g.add(col, deck);
  tick.push(() => { const y = lk.top; col.scale.y = Math.max(0.01, y - 0.3 - W); col.position.copy(at(0, (W + y - 0.3) / 2, 0)); deck.position.copy(at(0, y - 0.15, 0)); });
  return { group: g, own, tick: (dt) => tick.forEach((f) => f(dt)), bounce: (k) => { const p = pads.get(k); if (p) p.sq = 1; }, block: (k) => { const w = walls.get(k); if (w) w.sq = 1; } };
}
