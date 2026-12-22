// The Short climb's tier on screen (v1.75.0): candy-coloured foam blocks over the pool, drawn from the block list in shared/mount.js.
// Teal jump blocks with yellow caps (one wobbles), the orange target bounce pad, a lime terrace on a coral base, puffy purple cover walls
// that topple, grey stones, the coral climbing wall with heart handholds, the ledge, the rope swing on its frame, the landing, the striped
// ramp and the camp. Look agreed from Yash's ChatGPT picture (22 Dec). tick() moves what moves: the wobbly block, falling walls, the rope.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const COL = { teal: '#22c3b4', cap: '#ffd23f', lime: '#8bd346', coral: '#ff6f61', purple: '#9b5de5', stone: '#b8b2a7', sand: '#ffe2a0', rope: '#d9a066', post: '#ff9f1c', heart: ['#ffd23f', '#22c3b4', '#9b5de5', '#ff4fa3'] };

export function buildTier(B, at, sh) {
  const S = B.cfg, g = new THREE.Group(), own = [], mats = new Map(), W = S.WATER;
  const mat = (c) => { if (!mats.has(c)) { const m = new THREE.MeshLambertMaterial({ color: c }); mats.set(c, m); own.push({ material: m }); } return mats.get(c); };
  const box = (w, h, d, c, r = 0.12) => { const geo = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01)); const m = new THREE.Mesh(geo, mat(c)); m.castShadow = m.receiveShadow = sh; own.push({ geometry: geo }); return m; };
  const put = (m, x, y, z, parent = g) => { m.position.copy(at(x, y, z)); parent.add(m); return m; };
  // a block from the pool floor up to its top: body in one colour, a top layer in another
  const column = (k, body, top, topH = 0.3) => {
    const w = k.x1 - k.x0, d = k.z1 - k.z0, cx = (k.x0 + k.x1) / 2, cz = (k.z0 + k.z1) / 2, hb = k.top - topH - W;
    put(box(w, hb, d, body, 0.15), cx, W + hb / 2, cz); put(box(w, topH, d, top, 0.1), cx, k.top - topH / 2, cz);
  };
  const tick = []; const T = S.TERRACE;
  for (const k of B.blocks) {
    const w = k.x1 - k.x0, d = k.z1 - k.z0, cx = (k.x0 + k.x1) / 2, cz = (k.z0 + k.z1) / 2;
    if (k.kind === 'beach') put(box(w, k.top - W, d, COL.sand, 0.3), cx, (k.top + W) / 2, cz);
    else if (k.kind === 'jump' && !k.wobble) column(k, COL.teal, COL.cap, 0.22);
    else if (k.kind === 'jump') { // the wobbly one: turns round the middle of its top
      const piv = new THREE.Group(); piv.position.copy(at(cx, k.top, cz)); g.add(piv);
      const hb = k.top - 0.22 - W, body = box(w, hb, d, COL.teal, 0.15), cap = box(w, 0.22, d, COL.cap, 0.1); body.position.set(0, -0.22 - hb / 2, 0); cap.position.set(0, -0.11, 0); piv.add(body, cap);
      tick.push(() => { piv.rotation.z = k.wobble.tx; piv.rotation.x = -k.wobble.tz; });
    } else if (k.kind === 'terrace') column(k, COL.coral, COL.lime, 0.4);
    else if (k.kind === 'ledge') column(k, COL.coral, COL.lime, 0.35);
    else if (k.kind === 'land') column(k, COL.teal, COL.lime, 0.3);
    else if (k.kind === 'camp') column(k, COL.purple, COL.lime, 0.35);
    else if (k.kind === 'stone') { const m = box(w, k.top - T, d, COL.stone, 0.3); m.material = new THREE.MeshLambertMaterial({ color: COL.stone, flatShading: true }); own.push({ material: m.material }); put(m, cx, (k.top + T) / 2, cz); }
    else if (k.kind === 'cover') { // puffy purple wall; when it topples it turns round its bottom edge
      const H = k.top - T, piv = new THREE.Group(), m = box(w, H, d, COL.purple, 0.22); piv.position.copy(at(cx, T, cz)); m.position.set(0, H / 2, 0); piv.add(m); g.add(piv);
      let a = 0; tick.push((dt) => {
        if (!k.fallen) return; const f = k.fallen, o = f.old, th = f.axis === 'x' ? o.x1 - o.x0 : o.z1 - o.z0;
        if (a === 0) { const ex = f.axis === 'x' ? (f.sign > 0 ? o.x1 : o.x0) : (o.x0 + o.x1) / 2, ez = f.axis === 'z' ? (f.sign > 0 ? o.z1 : o.z0) : (o.z0 + o.z1) / 2; piv.position.copy(at(ex, T, ez)); m.position.set(f.axis === 'x' ? -f.sign * th / 2 : 0, H / 2, f.axis === 'z' ? -f.sign * th / 2 : 0); }
        a = Math.min(Math.PI / 2, a + dt * (1 + a * 7)); // falls faster and faster
        if (f.axis === 'x') piv.rotation.z = -f.sign * a; else piv.rotation.x = f.sign * a;
      });
    } else if (k.kind === 'climb') { // a coral wedge with heart handholds
      const q = k.slope, run = q.b - q.a, rise = q.yb - q.ya, geo = new THREE.BufferGeometry(), x0 = 0, x1 = run, zA = -d / 2, zB = d / 2;
      const P = [[x0, 0, zA], [x1, 0, zA], [x1, rise, zA], [x0, 0, zB], [x1, 0, zB], [x1, rise, zB]], tri = [[0, 2, 1], [3, 4, 5], [0, 3, 5], [0, 5, 2], [1, 2, 5], [1, 5, 4]], pos = [];
      for (const t of tri) for (const i of t) pos.push(...P[i]); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals(); own.push({ geometry: geo });
      const m = new THREE.Mesh(geo, mat(COL.coral)); m.castShadow = m.receiveShadow = sh; put(m, q.a, q.ya, cz);
      const heart = new THREE.Shape(); heart.moveTo(0, -0.12); heart.bezierCurveTo(-0.2, 0, -0.12, 0.14, 0, 0.06); heart.bezierCurveTo(0.12, 0.14, 0.2, 0, 0, -0.12);
      const hg = new THREE.ExtrudeGeometry(heart, { depth: 0.07, bevelEnabled: false }); own.push({ geometry: hg });
      const n = new THREE.Vector3(-rise, run, 0).normalize(), qn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n); let c = 0;
      for (let u = 0.5; u < Math.hypot(run, rise) - 0.2; u += 0.75) for (let zz = -d / 2 + 0.6; zz < d / 2 - 0.3; zz += 1.1) {
        const s = u / Math.hypot(run, rise), h = new THREE.Mesh(hg, mat(COL.heart[c++ % 4])); h.quaternion.copy(qn); h.position.copy(at(q.a + run * s, q.ya + rise * s, cz + zz + ((u * 10) % 3) * 0.12 - 0.12)).addScaledVector(n, 0.01); g.add(h);
      }
    } else if (k.kind === 'ramp') { // a purple base and a yellow-and-white striped wedge on top
      const q = k.slope, len = Math.abs(q.b - q.a), rise = q.yb - q.ya, hb = q.ya - W; put(box(w, hb, d, COL.purple, 0.15), cx, W + hb / 2, cz);
      const cv = document.createElement('canvas'); cv.width = 16; cv.height = 128; const x2 = cv.getContext('2d'); for (let i = 0; i < 8; i++) { x2.fillStyle = i % 2 ? '#ffffff' : '#ffc93c'; x2.fillRect(0, i * 16, 16, 16); }
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter;
      const geo = new THREE.BufferGeometry(), A = [[-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, rise, -len], [-w / 2, rise, -len], [-w / 2, 0, -len], [w / 2, 0, -len]];
      const tris = [[0, 1, 2, 0, 0, 1, 0, 1, 1], [0, 2, 3, 0, 0, 1, 1, 0, 1]], pos = [], uv = [];
      for (const t of tris) for (let i = 0; i < 3; i++) { pos.push(...A[t[i]]); uv.push(t[3 + i * 2], t[4 + i * 2]); }
      for (const t of [[0, 3, 4], [1, 5, 2], [4, 3, 2], [4, 2, 5]]) for (const i of t) { pos.push(...A[i]); uv.push(0, 0); }
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
      const mm = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide }), m = new THREE.Mesh(geo, mm); m.castShadow = m.receiveShadow = sh; own.push({ geometry: geo, material: mm }); own.push({ material: { dispose: () => tex.dispose() } });
      put(m, cx, q.ya, q.a);
    }
    if (k.pad) { // the bounce pad: an orange target
      const P = S.PAD, rings = [[P.r, '#ff9f1c'], [P.r * 0.72, '#ffffff'], [P.r * 0.44, '#ff4d4d'], [P.r * 0.18, '#ffffff']];
      const pad = new THREE.Group(); pad.position.copy(at(P.x, k.top, P.z)); g.add(pad);
      rings.forEach(([r, c], i) => { const geo = new THREE.CylinderGeometry(r, r, 0.08, 28); own.push({ geometry: geo }); const m = new THREE.Mesh(geo, mat(c)); m.position.y = 0.04 + i * 0.012; pad.add(m); });
      let sq = 0; tick.push((dt, bounced) => { if (bounced) sq = 1; sq = Math.max(0, sq - dt * 4); pad.scale.set(1 + sq * 0.15, 1 - sq * 0.6, 1 + sq * 0.15); });
    }
  }
  // the rope swing: an orange frame over the gap and the rope down to its knot
  const R = S.ROPE, postGeo = new THREE.CylinderGeometry(0.16, 0.2, R.y + 0.4 - W, 10), beamGeo = new THREE.CylinderGeometry(0.14, 0.14, 3.6, 10); own.push({ geometry: postGeo }, { geometry: beamGeo });
  for (const s of [-1.6, 1.6]) { const p = new THREE.Mesh(postGeo, mat(COL.post)); p.castShadow = sh; put(p, R.x, (W + R.y + 0.4) / 2, R.z + s); }
  const beam = new THREE.Mesh(beamGeo, mat(COL.post)); beam.rotation.x = Math.PI / 2; put(beam, R.x, R.y + 0.2, R.z);
  const ropeGeo = new THREE.CylinderGeometry(0.045, 0.045, 1, 6).translate(0, -0.5, 0), knotGeo = new THREE.SphereGeometry(0.11, 10, 8); own.push({ geometry: ropeGeo }, { geometry: knotGeo });
  const rope = new THREE.Mesh(ropeGeo, mat(COL.rope)), knot = new THREE.Mesh(knotGeo, mat(COL.rope)); rope.castShadow = sh; put(rope, R.x, R.y, R.z); g.add(knot);
  const top = at(R.x, R.y, R.z), dn = new THREE.Vector3(0, -1, 0), tmp = new THREE.Vector3();
  tick.push(() => { const end = at(B.rope.x, B.rope.y, B.rope.z), held = B.runner.mode === 'rope'; tmp.copy(end).sub(top); const l = tmp.length(); rope.scale.set(1, held ? l + 0.25 : l, 1); rope.quaternion.setFromUnitVectors(dn, tmp.normalize()); knot.position.copy(end); });
  return { group: g, own, tick: (dt, bounced) => tick.forEach((f) => f(dt, bounced)) };
}
