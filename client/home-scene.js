// The Chaos Club home screen backdrop: one small scene with all three games in it, built only from the games' own models.
// Bridge Basket Blast's pool and girder bridge in the middle (a Buddy jogging across while two slingshot Buddies lob water balloons),
// Gravity Karts racing down a stretch of their concrete road on the right, and Bumpy Karts bumper cars on a little rink on the left.
// Nothing here is drawn only for the menu: when the games' models get better, this scene gets better with them.
import * as THREE from 'three';
import { makeBuddy, makeSling, makeProp, instanceProp, propsReady } from './bridge-models.js';
import { createRig, stepRig, kick } from './buddy-physics.js';

const PH = 11, WY = 1.0, DECK = 6, P0 = -15, P1 = 45; // same pool and bridge sizes as Bridge Basket Blast (shared/bridge.js)
const GK = { x: 21.5, hw: 4.2, z0: 20, len: 95, rise: 6, seat: [0, 0.28, 0.15] }; // the Gravity road on the right: centre x, half-width (as in the game), near end z, length, drop
const RK = { x: -20, z: -17, r: 5 }; // the Bumpy rink on the left
export const HOME_VIEW = { cam: [0, 15, 33], look: [0, 1, -13], at: [0.6, 0.5], fov: 52, phone: { cam: [0, 24, 44], look: [1, 0, -10], fov: 85, y: 0.46 } }; // head-on: the rink left, the bridge in the middle, the Gravity road right // camera, and where on screen the scene centre sits (fraction of width, height)

function canvasTex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); } return t; }

export function createHomeScene({ low, kart, bumper, seated, look = {} }) { // look: the games' own textures { road, kerb, wall, roadTile, floor }
  const g = new THREE.Group(), sh = !low, owned = [];
  const mx = (x, y, z, ry = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(1, 1, 1));
  const lam = (c) => { const m = new THREE.MeshLambertMaterial({ color: c }); owned.push(m); return m; };
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.receiveShadow = sh; g.add(m); owned.push(geo); return m; };
  const ok = propsReady();

  // ---- Bridge Basket Blast: pool, girder bridge, walkways, finish gate, life rings, towers, tents, trees, far hills ----
  const waterTex = canvasTex(256, 256, (c, w, h) => { // same water as the bridge game
    c.fillStyle = '#1a78d2'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(200,232,255,.24)'; c.lineWidth = 3;
    for (let i = 0; i < 40; i++) { const x = Math.random() * w, y = Math.random() * h, r = 14 + Math.random() * 30; c.beginPath(); c.ellipse(x, y, r, r * 0.6, Math.random() * 3, 0, Math.PI * (0.6 + Math.random())); c.stroke(); }
  }, [10, 10]); owned.push(waterTex);
  const waterM = new THREE.MeshStandardMaterial({ map: waterTex, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.88 }); owned.push(waterM);
  add(new THREE.PlaneGeometry(2 * PH, P1 - P0).rotateX(-Math.PI / 2), waterM, 0, 0, -(P0 + P1) / 2);
  add(new THREE.PlaneGeometry(2 * PH, P1 - P0).rotateX(-Math.PI / 2), lam('#4f9fe0'), 0, -2.4, -(P0 + P1) / 2);
  const grass = lam('#67b54e'), gy = WY - 0.51;
  add(new THREE.BoxGeometry(300, 1, 600), grass, -(PH + 5 + 150), gy, -15); add(new THREE.BoxGeometry(300, 1, 600), grass, PH + 5 + 150, gy, -15);
  add(new THREE.BoxGeometry(2 * (PH + 5), 1, 300), grass, 0, gy, -P0 + 5 + 150); add(new THREE.BoxGeometry(2 * (PH + 5), 1, 300), grass, 0, gy, -P1 - 5 - 150);
  const hillA = lam('#5f9a63'), hillB = lam('#7fa6c9');
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = 170 + (i % 3) * 30, hgt = 35 + ((i * 37) % 40); const m = add(new THREE.ConeGeometry(45 + (i % 4) * 10, hgt, 7), i % 2 ? hillA : hillB, Math.cos(a) * r, WY + hgt / 2 - 2, -15 + Math.sin(a) * r); m.receiveShadow = false; }
  let rings = null;
  if (ok) {
    const segs = []; for (let s0 = -10; s0 < 40; s0 += 10) segs.push(mx(0, DECK, -s0)); g.add(instanceProp('BridgeSeg', segs, low));
    const gate = makeProp('FinishGate', low); gate.position.set(0, DECK, -30); g.add(gate);
    const edges = [];
    for (let s0 = P0; s0 < P1; s0 += 10) { edges.push(mx(PH, 0, -s0)); edges.push(mx(-PH, 0, -(s0 + 10), Math.PI)); }
    for (const x0 of [-20, -10, 0, 10]) edges.push(mx(x0, 0, -P0, -Math.PI / 2));
    for (const x0 of [20, 10, 0, -10]) edges.push(mx(x0, 0, -P1, Math.PI / 2));
    g.add(instanceProp('PoolEdge', edges, low));
    rings = instanceProp('LifeRing', [[-5, 4], [6, -8], [-7, -20], [4, -27], [8, 8]].map(([x, z]) => mx(x, 0.05, z)), low); g.add(rings);
    g.add(instanceProp('BannerTower', [mx(-21, WY, -26, -Math.PI / 2)], low));
    g.add(instanceProp('Tower', [mx(-15, WY, -42, 0.6), mx(14.2, WY, -38, -2.4)], low));
    g.add(instanceProp('Tent', [mx(-24, WY, -38, 2), mx(36, WY, 14, 1.2)], low));
    g.add(instanceProp('Flag', [mx(-2.6, DECK, -31), mx(2.6, DECK, -31), mx(-17.5, WY, 12), mx(15.2, WY, -8)], low));
    const trees = [], pines = [];
    for (let i = 0; i < 60; i++) { const side = i % 2 ? 1 : -1, z = 40 - ((i * 89) % 110); let x = side * (27 + ((i * 53) % 40)); if (side > 0 && x < GK.x + GK.hw + 6 && z > GK.z0 - GK.len - 4) x += 12; if (side < 0 && x > RK.x - RK.r - 5 && Math.abs(z - RK.z) < RK.r + 5) x -= 14; (i % 3 ? trees : pines).push(mx(x, WY, z, i)); } // keep the road and the rink clear
    for (let i = 0; i < 18; i++) (i % 3 ? trees : pines).push(mx(-45 + ((i * 41) % 90), WY, -P1 - 20 - ((i * 11) % 20), i));
    g.add(instanceProp('Tree', trees, low)); g.add(instanceProp('Pine', pines, low));
  }
  g.traverse((o) => { if (o.isMesh || o.isInstancedMesh) { o.castShadow = sh; o.receiveShadow = sh; } });

  // ---- Buddies (the same animation rig the bridge game uses) ----
  let seed = 7;
  function person(hat, color, scale = 0.85) {
    const p = new THREE.Group(), spin = new THREE.Group(), m = makeBuddy(color, hat, low, sh);
    spin.position.y = 0.6; m.root.position.y = -0.6; spin.add(m.root); p.add(spin); p.scale.setScalar(scale);
    return { group: p, spin, m, rig: createRig(seed++), scale, restBodyY: m.body.position.y, restEyeY: m.eyes.map((e) => e.position.y) };
  }
  function anim(p, dt, st) {
    const P = stepRig(p.rig, dt, st), m = p.m, sq = P.squash, w = 1 / Math.sqrt(sq);
    m.body.scale.set(w, sq, w); m.body.rotation.set(P.leanX, 0, P.leanZ); m.body.position.y = p.restBodyY + P.bob;
    m.arms.forEach((a, i) => a.rotation.set(m.rest.arms[i].x + P.arms[i][0], m.rest.arms[i].y, m.rest.arms[i].z + P.arms[i][1]));
    m.legs.forEach((l, i) => (l.rotation.x = P.legs[i]));
    m.eyes.forEach((e, i) => { e.scale.y = P.blink; e.position.y = p.restEyeY[i] + P.eyeY * 0.4; });
    if (m.prop) m.prop.rotation.y = P.prop;
    p.spin.rotation.set(P.tumble[0] - P.tilt, P.tumble[1], P.tumble[2]); p.group.scale.setScalar(p.scale * P.scale);
  }

  // the runner on the bridge, jogging to the finish gate and back
  const runner = person(0, '#2f8cff'); runner.group.position.set(0, DECK, 6); g.add(runner.group);
  const run = { z: 6, dir: -1, pause: 0, jumpT: 2 };
  // two slingshot Buddies on the walkways, lobbing water balloons at the runner
  const shooters = [[-13.6, -6, '#ff4f7b', 5], [13.6, -21, '#7c5cff', 6]].map(([x, z, col, hat], i) => {
    const root = new THREE.Group(), yaw = new THREE.Group(); root.position.set(x, WY, z); root.add(yaw); g.add(root);
    if (ok) { const sl = makeSling(col, low); yaw.add(sl.root); const tub = makeProp('BalloonTub', low); tub.position.set(0.95, 0, 0.8); yaw.add(tub); }
    const who = person(hat, col); who.group.position.set(0, 0, 0.75); yaw.add(who.group);
    return { root, yaw, who, cool: 1 + i * 0.9 };
  });
  const balloonGeo = new THREE.SphereGeometry(0.22, low ? 8 : 14, low ? 6 : 10); owned.push(balloonGeo);
  const balloonMats = ['#ff4f7b', '#ffd23a', '#38d8ff', '#7cff5a', '#ff8a2a'].map((c) => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.3 }); owned.push(m); return m; });
  const ringGeo = new THREE.RingGeometry(0.3, 0.55, 24).rotateX(-Math.PI / 2); owned.push(ringGeo);
  const flying = [], splashes = [];
  function fire(s) {
    const from = new THREE.Vector3(0, 1.52, 0).applyMatrix4(s.yaw.matrixWorld), hit = Math.random() < 0.3;
    const to = hit ? runner.group.position.clone().add(new THREE.Vector3(0, 0.9, 0)) : new THREE.Vector3(runner.group.position.x + (Math.random() < 0.5 ? -1 : 1) * (1.6 + Math.random() * 3), 0.05, runner.group.position.z - 2 + Math.random() * 4);
    const b = new THREE.Mesh(balloonGeo, balloonMats[(Math.random() * balloonMats.length) | 0]); b.castShadow = sh; b.position.copy(from); g.add(b);
    flying.push({ b, from, to, t: 0, T: 0.9 + from.distanceTo(to) * 0.03, hit }); kick(s.who.rig, 'cheer');
  }
  function splash(at, hit) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#e8f6ff', transparent: true, opacity: 0.9, depthWrite: false })); m.position.copy(at); m.position.y = hit ? at.y : 0.06; g.add(m);
    splashes.push({ m, t: 0 }); if (hit) kick(runner.rig, 'hit', Math.random() < 0.5 ? -1 : 1);
  }

  // ---- Gravity Karts: four karts racing down a stretch of their own road (concrete, yellow-black kerbs, green GRAVITY KART boards) ----
  const road = new THREE.Group(); road.position.set(GK.x, WY + 0.05, GK.z0); road.rotation.x = Math.atan(GK.rise / GK.len); g.add(road); // built flat, tilted downhill toward the camera
  const quad = (x0, x1, y0, y1, z0, z1, map, vRep, uRep = 1, side = THREE.FrontSide) => { // a flat or upright quad on the road, UVs in metres
    const geo = new THREE.BufferGeometry(), up = x0 === x1;
    const P = up ? [x0, y0, z0, x0, y0, z1, x0, y1, z0, x0, y1, z1] : [x0, y0, z0, x1, y0, z0, x0, y0, z1, x1, y0, z1];
    const U = up ? [0, 0, uRep, 0, 0, 1, uRep, 1] : [0, 0, uRep, 0, 0, vRep, uRep, vRep];
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(up ? [0, 2, 1, 1, 2, 3] : [0, 1, 2, 1, 3, 2]); geo.computeVertexNormals(); owned.push(geo); // flat ones face up
    const mat = new THREE.MeshLambertMaterial(map ? { map, side } : { color: '#9a958c', side }); owned.push(mat);
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = sh; road.add(m); return m;
  };
  const L = GK.len, hw = GK.hw;
  quad(-hw, hw, 0, 0, 0, -L, look.road, L / (look.roadTile || 18));
  quad(-hw, -hw + 0.6, 0.015, 0.015, 0, -L, look.kerb, L / 1.2); quad(hw - 0.6, hw, 0.015, 0.015, 0, -L, look.kerb, L / 1.2);
  for (const sd of [-1, 1]) quad(sd * (hw + 0.05), sd * (hw + 0.05), -1.5, 0.9, 0, -L, look.wall, 1, -L / 10, THREE.DoubleSide); // the GRAVITY KART boards read the right way from the camera
  { // the bank of earth under the road, so it doesn't float
    const W = hw + 1.2, B = hw + 6, dropF = -(L * GK.rise / L) - 1.5, geo = new THREE.BufferGeometry();
    const P = [-W, -0.03, 0, W, -0.03, 0, B, -1.2, 0, -B, -1.2, 0, -W, -0.03, -L, W, -0.03, -L, B, dropF, -L, -B, dropF, -L];
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex([0, 4, 1, 1, 4, 5, 1, 5, 2, 2, 5, 6, 3, 7, 0, 0, 7, 4, 4, 7, 5, 5, 7, 6]); geo.computeVertexNormals(); owned.push(geo);
    const bank = new THREE.Mesh(geo, grass); bank.receiveShadow = sh; road.add(bank);
  }
  const racers = ['#ff6a1a', '#2ecc71', '#3b82f6', '#e84393'].map((col, i) => {
    const k = new THREE.Group(), body = kart?.(col); if (body) k.add(body);
    const r = seated?.(col); if (r) { r.position.set(...GK.seat); k.add(r); }
    k.traverse((o) => { if (o.isMesh) o.castShadow = sh; }); road.add(k);
    return { k, z: -L * (0.15 + i * 0.22), d: (i % 2 ? 1 : -1) * 1.6, dT: 0, v: 11, ph: i * 1.7, laneT: 1 + i };
  });
  // a Buddy by the road at the bottom, waving the karts through
  const waver = person(3, '#ffc21a', 0.9); waver.group.position.set(GK.x - hw - 2.2, WY, GK.z0 - 6); waver.group.rotation.y = 1.9; g.add(waver.group);
  let waveT = 0;

  // ---- Bumpy Karts: a little rink with the game's own floor and gold edge, three bumper cars bumping about ----
  const rink = new THREE.Group(); rink.position.set(RK.x, WY, RK.z); g.add(rink);
  { const base = new THREE.Mesh(new THREE.CylinderGeometry(RK.r + 0.35, RK.r - 0.2, 0.7, 48), lam('#4a525a')); base.position.y = 0.35; owned.push(base.geometry); rink.add(base);
    const fm = new THREE.MeshStandardMaterial(look.floor ? { map: look.floor, roughness: 0.25, metalness: 0.05 } : { color: '#e6edff' }); owned.push(fm);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(RK.r, 48).rotateX(-Math.PI / 2), fm); floor.position.y = 0.71; owned.push(floor.geometry); rink.add(floor);
    const edge = new THREE.Mesh(new THREE.RingGeometry(RK.r, RK.r + 0.35, 48).rotateX(-Math.PI / 2), lam('#ffb81c')); edge.position.y = 0.715; owned.push(edge.geometry); rink.add(edge);
    for (const m of [base, floor, edge]) { m.receiveShadow = sh; m.castShadow = sh; } }
  const cars = ['#ff3b3b', '#2f8cff', '#ffd23a'].map((col) => {
    const bm = bumper?.(col); const c = new THREE.Group(); c.position.y = 0.72; rink.add(c);
    if (bm) { c.add(bm.group); const r = seated?.(col); if (r) { r.position.copy(bm.seat ? bm.seat.position : new THREE.Vector3(0, 0.9, 0.3)); bm.group.add(r); } }
    c.traverse((o) => { if (o.isMesh) o.castShadow = sh; });
    return { c, cap: bm?.cap };
  });

  function update(dt, t) {
    waterTex.offset.x += dt * 0.012; waterTex.offset.y += dt * 0.02;
    if (rings) rings.position.y = Math.sin(t * 1.3) * 0.05;
    // runner: jog along the deck, turn at the ends, hop now and then
    if (run.pause > 0) run.pause -= dt; else { run.z += run.dir * 3.2 * dt; if (run.z < -26 || run.z > 7) { run.dir *= -1; run.pause = 0.8; kick(runner.rig, 'cheer'); } }
    if ((run.jumpT -= dt) <= 0) { kick(runner.rig, 'jump'); run.jumpT = 2.5 + Math.random() * 2.5; }
    runner.group.position.z = run.z; runner.group.rotation.y = run.dir < 0 ? 0 : Math.PI;
    anim(runner, dt, { speed: run.pause > 0 ? 0 : 3.2, air: false, vy: 0, steer: 0, falling: false });
    // slingshots: turn toward the runner and lob a balloon every so often
    for (const s of shooters) {
      const d = runner.group.position.clone().sub(s.root.position); s.yaw.rotation.y = Math.atan2(-d.x, -d.z);
      if ((s.cool -= dt) <= 0) { s.root.updateMatrixWorld(true); fire(s); s.cool = 1.6 + Math.random() * 1.4; }
      anim(s.who, dt, { speed: 0, air: false, vy: 0, steer: 0, falling: false });
    }
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i]; f.t += dt / f.T; const k = Math.min(1, f.t);
      f.b.position.lerpVectors(f.from, f.to, k); f.b.position.y += Math.sin(k * Math.PI) * 4; f.b.rotation.x += dt * 6;
      if (f.t >= 1) { splash(f.to, f.hit); g.remove(f.b); flying.splice(i, 1); }
    }
    for (let i = splashes.length - 1; i >= 0; i--) { const s = splashes[i]; s.t += dt; s.m.scale.setScalar(1 + s.t * 4); s.m.material.opacity = Math.max(0, 0.9 - s.t * 1.3); if (s.t > 0.7) { g.remove(s.m); s.m.material.dispose(); splashes.splice(i, 1); } }
    // the waving Buddy
    anim(waver, dt, { speed: 0, air: false, vy: 0, steer: 0, falling: false });
    waveT += dt; const arm = waver.m.arms[1]; arm.rotation.z += 2.3 + Math.sin(waveT * 7) * 0.35;
    // gravity karts: rolling down at slightly different speeds so they swap places, changing lanes now and then; back to the top at the end
    for (const r of racers) {
      r.v = 10.5 + Math.sin(t * 0.37 + r.ph) * 1.6; r.z += r.v * dt;
      if ((r.laneT -= dt) <= 0) { r.dT = (Math.random() * 2 - 1) * (hw - 1.3); r.laneT = 1.5 + Math.random() * 2; }
      const dd = (r.dT - r.d) * Math.min(1, dt * 1.6); r.d += dd;
      if (r.z > 6) { r.z = -L - 2; r.d = r.dT = (Math.random() * 2 - 1) * 2; } // past the camera: back to the top of the hill (small and far away)
      r.k.position.set(r.d, 0.02 + Math.abs(Math.sin(t * 17 + r.ph)) * 0.015, r.z); r.k.rotation.set(0, Math.PI - (dd / Math.max(dt, 1e-3)) * 0.06, 0);
      r.k.scale.setScalar(Math.min(1, (r.z + L + 2) / 6)); // grows in at the top instead of popping in
    }
    // bumper cars: two meet head-on across the rink every 4 s (a new direction each time), bump, bounce back; the third circles the edge
    const ph = t % 4, cyc = Math.floor(t / 4), ang = cyc * 1.1, ease = (x) => x * x * (3 - 2 * x), ex = Math.sin(ang), ez = Math.cos(ang), R = RK.r - 1.4;
    cars.forEach((c, i) => {
      let x, z, yaw, wob = 0;
      if (i < 2) {
        const sg = i ? -1 : 1; let u;
        if (ph < 1.1) u = 1 - (ph * ph / 1.21) * (1 - 0.32); // speeding in from the edge
        else if (ph < 2.4) { const k = ease((ph - 1.1) / 1.3); u = 0.32 + (1 - 0.32) * k; wob = 1 - k; } // bounced back
        else u = 1;
        x = sg * ex * R * u; z = sg * ez * R * u; yaw = Math.atan2(sg * ex, sg * ez) + (ph >= 1.1 && ph < 2.4 ? 0 : 0);
      } else { const a = t * 0.7; x = Math.sin(a) * R; z = Math.cos(a) * R; yaw = a + Math.PI / 2; }
      c.c.position.set(x, 0.72 + Math.abs(Math.sin(t * 12)) * 0.08 * wob, z);
      c.c.rotation.set(0, yaw + Math.sin(t * 9) * 0.15 * wob, Math.sin(t * 14) * 0.07 * wob);
      if (c.cap) c.cap.scale.setScalar(1 + wob * 1.4);
    });
  }
  function dispose() { for (const o of owned) o.dispose?.(); for (const s of splashes) s.m.material.dispose(); } // model geometry is shared with the games (cached), so only what this file made is freed
  return { group: g, update, dispose };
}
