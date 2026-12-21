// Climb on screen (course 3 of the Hexagon Gauntlet, v1.71.0, greybox): foam towers rising out of the pool, yellow grab edges, the rope
// on its gantry over the gap, the landing pad, the throwers' towers with their stone buckets and rope lifts, flying stones, and the
// throwers. The rules live in shared/climb.js; client/bridge.js runs the match, the runner, the camera and the HUD.
import * as THREE from 'three';
import { BLOCKS, SPOTS, spot, hand, ropeTip } from '../shared/climb.js';

const FOAM = ['#ff4fa3', '#29d3ff', '#ffd23a', '#7cff5a', '#ff8a2a', '#a66bff']; // the same bright foam as Wrecking Run
const W = (s, x, y) => new THREE.Vector3(x, y, -s); // same mapping as client/bridge.js (this course is not part of the lap yet)

function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

// ctx: { scene, makePerson, animPerson, nameTag, kick, low, players(), me() }
export function createClimbView(ctx) {
  const mats = {
    edge: new THREE.MeshBasicMaterial({ color: '#ffe14a' }), steel: new THREE.MeshLambertMaterial({ color: '#59607a' }), rope: new THREE.MeshLambertMaterial({ color: '#e8d9b0' }),
    stone: new THREE.MeshLambertMaterial({ color: '#8d8f99' }), bucket: new THREE.MeshLambertMaterial({ color: '#ff6a1a' }), cp: new THREE.MeshBasicMaterial({ color: '#2f8cff' }),
    lift: new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55 }), dot: new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8 }),
    star: new THREE.MeshBasicMaterial({ color: '#ffe14a' }),
    check: new THREE.MeshBasicMaterial({ map: canvasTex(64, 16, (g) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#fff'; g.fillRect(i * 4, j * 4, 4, 4); } }) }),
    sign: new THREE.MeshBasicMaterial({ transparent: true, map: canvasTex(512, 128, (g, w, h) => { g.fillStyle = '#141a3a'; g.beginPath(); g.roundRect(6, 6, w - 12, h - 12, 24); g.fill(); g.fillStyle = '#fff'; g.font = '400 70px Bungee, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('FINISH', w / 2, h / 2 + 4); }) }),
  };
  const geo = { stone: new THREE.IcosahedronGeometry(0.13, 0), rope: new THREE.CylinderGeometry(0.05, 0.05, 1, 6).translate(0, -0.5, 0), dot: new THREE.SphereGeometry(0.06, 6, 4), star: new THREE.OctahedronGeometry(0.09, 0) };
  let v = null;
  function clear() {
    if (!v) return;
    ctx.scene.remove(v.group); for (const t of v.thr.values()) ctx.scene.remove(t.who.group); for (const m of v.stones.values()) ctx.scene.remove(m); v.dots.forEach((d) => ctx.scene.remove(d));
    v.group.traverse((o) => { if (o.geometry && !Object.values(geo).includes(o.geometry)) o.geometry.dispose(); }); v = null;
  }
  function build(B) {
    clear();
    const S = B.cfg, g = new THREE.Group(), low = ctx.low(), sh = !low, col = new THREE.Color();
    const boxes = [];
    const add = (geom, mat, x, y, z, cast = true) => { const m = new THREE.Mesh(geom, mat); m.position.set(x, y, z); m.castShadow = cast && sh; m.receiveShadow = sh; g.add(m); return m; };
    // the climbing towers: one foam block each from the water up, a lighter top, a yellow edge strip on every front edge you can catch
    BLOCKS.forEach((b, i) => {
      const w = b.x1 - b.x0, d = b.s1 - b.s0, cx = (b.x0 + b.x1) / 2, cs = (b.s0 + b.s1) / 2;
      const c = b.kind === 'start' ? '#f4f6ff' : b.kind === 'pad' ? '#3ddc84' : FOAM[i % FOAM.length];
      boxes.push([new THREE.Matrix4().compose(W(cs, cx, b.top / 2), new THREE.Quaternion(), new THREE.Vector3(w, b.top, d)), c]);
      boxes.push([new THREE.Matrix4().compose(W(cs, cx, b.top - 0.06), new THREE.Quaternion(), new THREE.Vector3(w + 0.06, 0.14, d + 0.06)), col.set(c).lerp(new THREE.Color('#ffffff'), 0.45).getStyle()]);
      if (b.kind !== 'start') add(new THREE.BoxGeometry(w - 0.1, 0.1, 0.12), mats.edge, cx, b.top - 0.02, -b.s0 + 0.02, false); // the edge to grab
      if (b.kind === 'rest' || b.kind === 'top') add(new THREE.BoxGeometry(w, 0.02, 0.2), mats.cp, cx, b.top + 0.012, -(b.s0 + 0.8), false); // checkpoint line
      if (b.kind === 'pad') {
        const f = add(new THREE.PlaneGeometry(w, 0.6), mats.check, cx, b.top + 0.015, -(b.s0 + 1.2), false); f.rotation.x = -Math.PI / 2;
        for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(0.08, 0.08, 3.4, 8), mats.steel, sx * (w / 2 - 0.2), b.top + 1.7, -(b.s0 + 1.2));
        add(new THREE.BoxGeometry(w - 0.2, 0.12, 0.12), mats.steel, cx, b.top + 3.4, -(b.s0 + 1.2));
        const sg = add(new THREE.PlaneGeometry(2.8, 0.7), mats.sign, cx, b.top + 3.0, -(b.s0 + 1.2) + 0.08, false); const sg2 = sg.clone(); sg2.rotation.y = Math.PI; sg2.position.z -= 0.16; g.add(sg2);
      }
    });
    const boxIm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: '#ffffff' }), boxes.length); boxIm.castShadow = sh; boxIm.receiveShadow = sh;
    boxes.forEach(([m, c], i) => { boxIm.setMatrixAt(i, m); boxIm.setColorAt(i, col.set(c)); }); g.add(boxIm);
    // the rope's gantry: two foam-wrapped posts beside the gap and a beam over it
    for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(0.22, 0.28, S.ROPE_Y + 0.5, low ? 8 : 12), mats.steel, sx * 3.2, (S.ROPE_Y + 0.5) / 2, -S.ROPE_S);
    add(new THREE.BoxGeometry(6.8, 0.4, 0.4), new THREE.MeshLambertMaterial({ color: '#ff4fa3' }), 0, S.ROPE_Y + 0.3, -S.ROPE_S);
    const rope = add(new THREE.Mesh(geo.rope, mats.rope).geometry, mats.rope, 0, S.ROPE_Y, -S.ROPE_S); const knot = add(new THREE.SphereGeometry(0.13, 8, 6), mats.rope, 0, 0, 0);
    // the throwers' towers: a foam column out of the water, a round platform, a bucket of stones, and a rope lift to the next tower
    const towers = SPOTS.map((_, k) => {
      const sp = spot(S, k), p = W(sp.s, sp.x, 0);
      add(new THREE.CylinderGeometry(0.6, 0.75, sp.y, low ? 8 : 14), new THREE.MeshLambertMaterial({ color: FOAM[(k + 2) % FOAM.length] }), p.x, sp.y / 2, p.z);
      add(new THREE.CylinderGeometry(S.TOWER_HALF + 0.2, S.TOWER_HALF + 0.2, 0.25, low ? 10 : 20), new THREE.MeshLambertMaterial({ color: '#ffffff' }), p.x, sp.y - 0.12, p.z);
      const bucket = add(new THREE.CylinderGeometry(0.22, 0.17, 0.32, 10), mats.bucket, p.x - Math.sign(sp.x) * -0.75, sp.y + 0.16, p.z - 0.35);
      if (k + 1 < SPOTS.length) { const q = spot(S, k + 1), a = W(sp.s, sp.x, sp.y + 2.2), bq = W(q.s, q.x, q.y + 2.2), m = add(new THREE.CylinderGeometry(0.02, 0.02, a.distanceTo(bq), 4), mats.lift, 0, 0, 0, false); m.position.copy(a).add(bq).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bq.clone().sub(a).normalize()); for (const pp of [a, bq]) add(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 5), mats.steel, pp.x, pp.y - 1.1, pp.z, false); }
      return { bucket };
    });
    ctx.scene.add(g);
    const thr = new Map();
    for (const c of B.throwers) {
      const p = ctx.players()[c.id], who = ctx.makePerson(p.char, p.color), tag = ctx.nameTag(p.name, p.color), held = new THREE.Mesh(geo.stone, mats.stone);
      tag.position.set(0, 2.25, 0); tag.visible = c.id !== ctx.me(); who.group.add(tag); held.position.set(-0.35, 1.25, 0.05); who.group.add(held); ctx.scene.add(who.group);
      thr.set(c.id, { who, held });
    }
    const dots = Array.from({ length: 9 }, () => { const d = new THREE.Mesh(geo.dot, mats.dot); d.visible = false; ctx.scene.add(d); return d; });
    const stars = new THREE.Group(); for (let i = 0; i < 5; i++) { const st = new THREE.Mesh(geo.star, mats.star); st.position.set(Math.cos(i * 1.257) * 0.35, 0, Math.sin(i * 1.257) * 0.35); stars.add(st); } stars.visible = false; g.add(stars);
    v = { group: g, rope, knot, towers, thr, dots, stones: new Map(), stars };
  }
  const tmp = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  function draw(B, dt, myAim, runnerHead) {
    if (!v) return;
    const S = B.cfg, R = B.rope, r = B.runner;
    // the rope: from the anchor to its tip (to the runner's hands while held)
    const th = R.held ? r.th : R.th, l = R.held ? r.l : S.ROPE_LEN, tip = ropeTip(S, th, R.held ? S.ROPE_LEN : l), a = W(S.ROPE_S, 0, S.ROPE_Y), b = W(tip.s, R.held ? r.x : 0, tip.y);
    tmp.subVectors(b, a); v.rope.position.copy(a); v.rope.scale.set(1, tmp.length(), 1); v.rope.quaternion.setFromUnitVectors(up.clone().negate(), tmp.normalize()); v.knot.position.copy(b);
    // throwers: on their tower facing the aim, winding up (arm back) and throwing; riding the lift with both hands up
    for (const c of B.throwers) {
      const tv = v.thr.get(c.id); if (!tv) continue; const who = tv.who, riding = c.move > 0;
      who.group.position.copy(W(c.s, c.x, c.y - (riding ? 1.5 : 0)));
      let d = -c.yaw - who.group.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); who.group.rotation.y += d * Math.min(1, dt * 12);
      ctx.animPerson(who, dt, { speed: 0, air: false, vy: 0, steer: 0, falling: false });
      const arms = who.m.arms;
      if (riding) arms.forEach((arm, j) => { arm.rotation.x = -2.9; arm.rotation.z = (j ? -1 : 1) * 0.3; });
      else if (c.pulling) { arms[0].rotation.x = 1.2 * c.pull; arms[0].rotation.z = 0.2; }
      tv.held.visible = !riding && c.ammo > 0 && (c.pulling || c.reload <= 0); tv.held.position.set(-0.35, 1.25 - 0.2 * (c.pulling ? c.pull : 0), 0.05 + 0.45 * (c.pulling ? c.pull : 0));
      who.group.visible = true;
    }
    // stones: tumbling grey rocks
    const live = new Set();
    for (const st of B.stones) {
      live.add(st.n); let m = v.stones.get(st.n);
      if (!m) { m = new THREE.Mesh(geo.stone, mats.stone); m.castShadow = !ctx.low(); ctx.scene.add(m); v.stones.set(st.n, m); }
      m.position.copy(W(st.s, st.x, st.y)); m.rotation.x += dt * 9; m.rotation.z += dt * 6;
    }
    for (const [n, m] of v.stones) if (!live.has(n)) { ctx.scene.remove(m); v.stones.delete(n); }
    // my aim: the first part of the throw (where it lands stays hidden)
    const mine = B.throwers.find((c) => c.id === ctx.me()), show = !!mine && mine.move <= 0 && B.phase === 'play';
    v.dots.forEach((d) => (d.visible = show));
    if (show) {
      const h = hand(S, mine), p = mine.pitch, vh = S.STONE_V * Math.cos(p), vy = S.STONE_V * Math.sin(p);
      v.dots.forEach((dd, i) => { const t = 0.05 + i * 0.07; dd.position.copy(W(h.s + Math.cos(myAim.yaw) * vh * t, h.x + Math.sin(myAim.yaw) * vh * t, h.y + vy * t - 0.5 * S.STONE_GRAV * t * t)); dd.material.opacity = 0.85 - i * 0.07; });
    }
    // dizzy: stars round the runner's head
    v.stars.visible = r.dizzy > 0 && r.fall <= 0 && !!runnerHead;
    if (v.stars.visible) { v.stars.position.copy(runnerHead); v.stars.rotation.y += dt * 6; }
  }
  // camera for a thrower: behind my buddy, looking where I aim (left/right and up/down); riding the lift: behind and above
  function camera(B, myAim) {
    const S = B.cfg, c = B.throwers.find((q) => q.id === ctx.me()); if (!c) return null;
    const base = W(c.s, c.x, c.y), yaw = myAim.yaw, fwd = new THREE.Vector3(Math.sin(yaw), 0, -Math.cos(yaw)), right = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
    if (c.move > 0) return { want: base.clone().addScaledVector(fwd, -4).add(new THREE.Vector3(0, 3, 0)), look: base.clone().addScaledVector(fwd, 6) };
    const pit = Math.max(-0.3, Math.min(0.9, myAim.pitch * 0.75));
    return { want: base.clone().addScaledVector(fwd, -4.4).addScaledVector(right, 0.5).add(new THREE.Vector3(0, 2.4, 0)), look: base.clone().addScaledVector(fwd, 14).add(new THREE.Vector3(0, S.ARM_Y + 14 * Math.tan(pit), 0)) };
  }
  function kickThrower(id, kind) { const t = v?.thr.get(id); if (t) ctx.kick(t.who.rig, kind); }
  return { build, clear, draw, camera, kickThrower };
}
