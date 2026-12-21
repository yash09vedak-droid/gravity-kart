// Climb on screen (course 3, v1.72.0 "Lighthouse Siege", greybox): foam blocks bent round the lighthouse, yellow grab edges,
// poles down to the water, the lighthouse (striped wall, inside stairs, five balconies with stone piles, the top gallery and
// the lamp room), the rope over the gap, the landing pad, the throwers, flying stones and the aim dots.
// The rules live in shared/climb.js; client/bridge.js runs the match, the runner, the camera and the HUD.
import * as THREE from 'three';
import { BLOCKS, wrap, frameAt, ropeTip, standAt, handAt, stairPos, throwerPos, U_TOP } from '../shared/climb.js';

const FOAM = ['#ff4fa3', '#29d3ff', '#ffd23a', '#7cff5a', '#ff8a2a', '#a66bff']; // the same bright foam as Wrecking Run

function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

// ctx: { scene, makePerson, animPerson, nameTag, kick, low, players(), me() }
export function createClimbView(ctx) {
  const mats = {
    edge: new THREE.MeshBasicMaterial({ color: '#ffe14a' }), steel: new THREE.MeshLambertMaterial({ color: '#59607a' }), rope: new THREE.MeshLambertMaterial({ color: '#e8d9b0' }),
    stone: new THREE.MeshLambertMaterial({ color: '#8d8f99' }), cp: new THREE.MeshBasicMaterial({ color: '#2f8cff' }), dot: new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8 }),
    star: new THREE.MeshBasicMaterial({ color: '#ffe14a' }), white: new THREE.MeshLambertMaterial({ color: '#f4f6ff' }), red: new THREE.MeshLambertMaterial({ color: '#e8333a' }),
    wall: new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 1 }), door: new THREE.MeshBasicMaterial({ color: '#3a2a22' }),
    glass: new THREE.MeshBasicMaterial({ color: '#ffe9a0' }), stairs: new THREE.MeshLambertMaterial({ color: '#d9c7a1' }),
    check: new THREE.MeshBasicMaterial({ map: canvasTex(64, 16, (g) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#fff'; g.fillRect(i * 4, j * 4, 4, 4); } }) }),
    sign: new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, map: canvasTex(512, 128, (g, w, h) => { g.fillStyle = '#141a3a'; g.beginPath(); g.roundRect(6, 6, w - 12, h - 12, 24); g.fill(); g.fillStyle = '#fff'; g.font = '400 70px Bungee, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('FINISH', w / 2, h / 2 + 4); }) }),
  };
  const geo = { stone: new THREE.IcosahedronGeometry(0.13, 0), rope: new THREE.CylinderGeometry(0.05, 0.05, 1, 6).translate(0, -0.5, 0), dot: new THREE.SphereGeometry(0.06, 6, 4), star: new THREE.OctahedronGeometry(0.09, 0) };
  let v = null, CZ = 0, S = null;
  const V = (p) => new THREE.Vector3(p[0], p[1], p[2] + CZ);          // world [X, Y, Z] -> scene (the lighthouse stands at z = CZ)
  const CW = (s, x, y) => V(wrap(S, s, x, y));                         // course (s, x, y) -> scene
  // a box in course coordinates, bent along the route (so blocks follow the curve round the lighthouse)
  function bentBox(s0, s1, x0, x1, y0, y1) {
    const segs = Math.max(1, Math.ceil((s1 - s0) / 0.6)), g = new THREE.BoxGeometry(1, 1, 1, segs, 1, 1), pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) { const p = CW(s0 + (pos.getX(i) + 0.5) * (s1 - s0), x0 + (pos.getZ(i) + 0.5) * (x1 - x0), y0 + (pos.getY(i) + 0.5) * (y1 - y0)); pos.setXYZ(i, p.x, p.y, p.z); }
    g.computeVertexNormals(); return g;
  }
  function clear() {
    if (!v) return;
    ctx.scene.remove(v.group); for (const t of v.thr.values()) ctx.scene.remove(t.who.group); for (const m of v.stones.values()) ctx.scene.remove(m); v.dots.forEach((d) => ctx.scene.remove(d));
    v.group.traverse((o) => { if (o.geometry && !Object.values(geo).includes(o.geometry)) o.geometry.dispose(); }); v = null;
  }
  function build(B) {
    clear(); S = B.cfg; CZ = S.CZ;
    const g = new THREE.Group(), low = ctx.low(), sh = !low, col = new THREE.Color();
    const add = (geom, mat, x = 0, y = 0, z = 0, cast = true) => { const m = new THREE.Mesh(geom, mat); m.position.set(x, y, z); m.castShadow = cast && sh; m.receiveShadow = sh; g.add(m); return m; };
    const poles = [];
    // the route: foam slabs bent round the lighthouse, a lighter top, a yellow strip on every edge you can catch, poles to the water
    BLOCKS.forEach((b, i) => {
      const c = b.kind === 'start' ? '#f4f6ff' : b.kind === 'pad' ? '#3ddc84' : FOAM[i % FOAM.length];
      add(bentBox(b.s0, b.s1, b.x0, b.x1, b.y0, b.top - 0.12), new THREE.MeshLambertMaterial({ color: c }));
      add(bentBox(b.s0 - 0.03, b.s1 + 0.03, b.x0 - 0.03, b.x1 + 0.03, b.top - 0.12, b.top), new THREE.MeshLambertMaterial({ color: col.set(c).lerp(new THREE.Color('#ffffff'), 0.45).getStyle() }));
      if (b.kind !== 'start') add(bentBox(b.s0 - 0.02, b.s0 + 0.12, b.x0 + 0.05, b.x1 - 0.05, b.top - 0.06, b.top + 0.04), mats.edge, 0, 0, 0, false);
      if (b.kind === 'rest' || b.kind === 'top') add(bentBox(b.s0 + 0.7, b.s0 + 0.9, b.x0, b.x1, b.top, b.top + 0.02), mats.cp, 0, 0, 0, false);
      const n = b.kind === 'beam' ? 2 : b.s1 - b.s0 > 3 ? 4 : 2, xs = b.x1 - b.x0 < 1.2 ? [(b.x0 + b.x1) / 2] : [b.x0 + 0.3, b.x1 - 0.3];
      for (let k = 0; k < n; k++) for (const x of xs) { const s = b.s0 + ((k + 0.5) / n) * (b.s1 - b.s0); poles.push([CW(s, x, 0), b.y0]); }
      if (b.kind === 'pad') {
        add(bentBox(b.s0 + 0.9, b.s0 + 1.5, b.x0, b.x1, b.top, b.top + 0.015), mats.check, 0, 0, 0, false);
        const fr = frameAt(S, b.s0), a = CW(b.s0 + 1.2, b.x0 + 0.2, b.top), c2 = CW(b.s0 + 1.2, b.x1 - 0.2, b.top);
        for (const p of [a, c2]) add(new THREE.CylinderGeometry(0.08, 0.08, 3.4, 8), mats.steel, p.x, p.y + 1.7, p.z);
        const beam = add(new THREE.BoxGeometry(b.x1 - b.x0 - 0.2, 0.12, 0.12), mats.steel, (a.x + c2.x) / 2, b.top + 3.4, (a.z + c2.z) / 2), yaw = Math.atan2(fr.n[0], fr.n[1]) - Math.PI / 2;
        beam.rotation.y = yaw; const sg = add(new THREE.PlaneGeometry(2.8, 0.7), mats.sign, (a.x + c2.x) / 2, b.top + 3.0, (a.z + c2.z) / 2, false); sg.rotation.y = yaw;
      }
    });
    const poleIm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.11, 1, 6), mats.steel, poles.length), m4 = new THREE.Matrix4();
    poles.forEach(([p, top], i) => { poleIm.setMatrixAt(i, m4.compose(new THREE.Vector3(p.x, top / 2, p.z), new THREE.Quaternion(), new THREE.Vector3(1, top, 1))); }); poleIm.castShadow = sh; g.add(poleIm);
    // the lighthouse: a base island, a striped wall (see-through for me while I am inside), the lamp room and roof
    add(new THREE.CylinderGeometry(4.6, 5.0, 3, low ? 16 : 32), mats.white, 0, 1.5, CZ);
    const wallG = new THREE.CylinderGeometry(S.LH_R, S.LH_R + 0.25, S.LH_TOP - 3, low ? 20 : 40, 12, true), wc = [], wp = wallG.attributes.position;
    for (let i = 0; i < wp.count; i++) { const band = Math.floor(((wp.getY(i) + (S.LH_TOP - 3) / 2) / (S.LH_TOP - 3)) * 6 - 1e-6); col.set(band % 2 ? '#f4f6ff' : '#e8333a'); wc.push(col.r, col.g, col.b); }
    wallG.setAttribute('color', new THREE.Float32BufferAttribute(wc, 3)); const wall = add(wallG, mats.wall, 0, 3 + (S.LH_TOP - 3) / 2, CZ);
    add(new THREE.CylinderGeometry(2.6, 2.6, 2.2, 16, 1, true), mats.glass, 0, S.LH_TOP + 1.1, CZ, false);
    add(new THREE.ConeGeometry(3.0, 2.2, 16), mats.red, 0, S.LH_TOP + 3.3, CZ);
    // the inside stairs (seen only through the wall when it is see-through)
    const steps = Math.floor(U_TOP(S) / 0.7), stepIm = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.12, 0.7), mats.stairs, steps), q = new THREE.Quaternion();
    for (let i = 0; i < steps; i++) { const p = V(stairPos(S, i * 0.7)), a = (i * 0.7) / S.STAIR_R; q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a); stepIm.setMatrixAt(i, m4.compose(p.setY(p.y - 0.06), q, new THREE.Vector3(1, 1, 1))); }
    g.add(stepIm); stepIm.castShadow = false;
    // the balconies: a half-round platform, a rail, a door in the wall, and the stone pile (shown stone by stone)
    const piles = B.balc.map((b) => {
      const plat = b.top ? new THREE.RingGeometry(S.LH_R - 0.1, S.LH_R + 1.4, low ? 24 : 48) : new THREE.RingGeometry(S.LH_R - 0.1, S.LH_R + 1.2, 8, 1, -0.6, 1.2); // about 70 degrees of the tower (wider ones overlapped the balcony below)
      plat.rotateX(-Math.PI / 2); const pm = add(plat, mats.white, 0, b.h, CZ); pm.material = new THREE.MeshLambertMaterial({ color: '#f4f6ff', side: THREE.DoubleSide }); if (!b.top) pm.rotation.y = b.phi - Math.PI / 2;
      const rail = new THREE.TorusGeometry(S.LH_R + 1.15, 0.05, 4, b.top ? 48 : 8, b.top ? Math.PI * 2 : 1.2); rail.rotateX(Math.PI / 2);
      const rm = add(rail, mats.steel, 0, b.h + 1.0, CZ, false); if (!b.top) rm.rotation.y = b.phi - Math.PI / 2 + 0.6; // (the torus arc starts at +X and runs 1.2 rad round)
      const door = add(new THREE.PlaneGeometry(1.0, 1.9), mats.door, 0, 0, 0, false), dp = V([(S.LH_R + 0.27) * Math.sin(b.phi), b.h + 0.95, (S.LH_R + 0.27) * Math.cos(b.phi)]);
      door.position.copy(dp); door.rotation.y = b.phi;
      const pile = new THREE.InstancedMesh(geo.stone, mats.stone, 10), c = V([(S.LH_R + 0.45) * Math.sin(b.phi + 0.32), b.h + 0.13, (S.LH_R + 0.45) * Math.cos(b.phi + 0.32)]);
      for (let i = 0; i < 10; i++) { const a = i * 2.4, rr = 0.12 + 0.05 * i; pile.setMatrixAt(i, m4.compose(new THREE.Vector3(c.x + Math.cos(a) * rr * 0.7, c.y + (i > 6 ? 0.16 : 0), c.z + Math.sin(a) * rr * 0.7), new THREE.Quaternion(), new THREE.Vector3(1.4, 1.2, 1.4))); }
      g.add(pile); return pile;
    });
    // the rope's gantry beside the gap and a beam across it
    const fr = frameAt(S, S.ROPE_S), pa = CW(S.ROPE_S, -3.2, 0), pb = CW(S.ROPE_S, 3.2, 0);
    for (const p of [pa, pb]) add(new THREE.CylinderGeometry(0.22, 0.28, S.ROPE_Y + 0.5, low ? 8 : 12), mats.steel, p.x, (S.ROPE_Y + 0.5) / 2, p.z);
    const bm = add(new THREE.BoxGeometry(6.8, 0.4, 0.4), new THREE.MeshLambertMaterial({ color: '#ff4fa3' }), (pa.x + pb.x) / 2, S.ROPE_Y + 0.3, (pa.z + pb.z) / 2); bm.rotation.y = Math.atan2(fr.n[0], fr.n[1]) - Math.PI / 2;
    const rope = add(geo.rope, mats.rope), knot = add(new THREE.SphereGeometry(0.13, 8, 6), mats.rope);
    ctx.scene.add(g);
    const thr = new Map();
    for (const c of B.throwers) {
      const p = ctx.players()[c.id], who = ctx.makePerson(p.char, p.color), tag = ctx.nameTag(p.name, p.color), held = new THREE.Mesh(geo.stone, mats.stone);
      tag.position.set(0, 2.25, 0); tag.visible = c.id !== ctx.me(); who.group.add(tag); held.position.set(-0.35, 1.25, 0.05); who.group.add(held); ctx.scene.add(who.group);
      thr.set(c.id, { who, held, pos: null });
    }
    const dots = Array.from({ length: 9 }, () => { const d = new THREE.Mesh(geo.dot, mats.dot); d.visible = false; ctx.scene.add(d); return d; });
    const stars = new THREE.Group(); for (let i = 0; i < 5; i++) { const st = new THREE.Mesh(geo.star, mats.star); st.position.set(Math.cos(i * 1.257) * 0.35, 0, Math.sin(i * 1.257) * 0.35); stars.add(st); } stars.visible = false; g.add(stars);
    v = { group: g, rope, knot, wall, piles, thr, dots, stones: new Map(), stars, stairs: stepIm };
  }
  const tmp = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  function draw(B, dt, myAim, runnerHead) {
    if (!v) return;
    const R = B.rope, r = B.runner;
    // the rope: from the anchor to its tip (to the runner's hands while held)
    const th = R.held ? r.th : R.th, tip = ropeTip(S, th), a = CW(S.ROPE_S, 0, S.ROPE_Y), b = CW(tip.s, R.held ? r.x : 0, tip.y);
    tmp.subVectors(b, a); v.rope.position.copy(a); v.rope.scale.set(1, tmp.length(), 1); v.rope.quaternion.setFromUnitVectors(up.clone().negate(), tmp.normalize()); v.knot.position.copy(b);
    B.balc.forEach((q, k) => (v.piles[k].count = Math.min(10, q.pile)));
    // throwers: on the stairs (facing up them) or out on a balcony (facing the aim), winding up and throwing
    for (const c of B.throwers) {
      const tv = v.thr.get(c.id); if (!tv) continue; const who = tv.who, target = V(throwerPos(S, B, c));
      tv.pos = tv.pos ? tv.pos.lerp(target, Math.min(1, dt * 10)) : target.clone(); who.group.position.copy(tv.pos);
      const face = c.out ? -c.yaw : -(c.u / S.STAIR_R) - Math.PI / 2;
      let d = face - who.group.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); who.group.rotation.y += d * Math.min(1, dt * 12);
      const moving = !c.out && tv.lastU !== undefined && Math.abs(c.u - tv.lastU) > 1e-4; tv.lastU = c.u;
      ctx.animPerson(who, dt, { speed: moving ? 2.5 : 0, air: false, vy: 0, steer: 0, falling: false });
      const arms = who.m.arms;
      if (c.pulling) { arms[0].rotation.x = 1.2 * c.pull; arms[0].rotation.z = 0.2; } else if (c.out && !c.carry) { arms[0].rotation.x = -0.9; } // reaching for the pile
      tv.held.visible = c.carry; tv.held.position.set(-0.35, 1.25 - 0.2 * (c.pulling ? c.pull : 0), 0.05 + 0.45 * (c.pulling ? c.pull : 0));
    }
    // the wall goes see-through while I am inside on the stairs (so I can see where I am)
    const mine = B.throwers.find((c) => c.id === ctx.me()), inside = !!mine && !mine.out;
    mats.wall.opacity += ((inside ? 0.3 : 1) - mats.wall.opacity) * Math.min(1, dt * 8); mats.wall.depthWrite = mats.wall.opacity > 0.95;
    v.stairs.visible = inside; // (out on a balcony the camera stands just inside the door: the stairs would be in the way)
    const myPos = mine && v.thr.get(mine.id)?.pos;
    for (const [id, tv] of v.thr) if (id !== ctx.me()) tv.who.group.children.forEach((o) => { if (o.isSprite) o.visible = !myPos || !tv.pos || tv.pos.distanceTo(myPos) > 4; }); // no name tag in my face
    // stones: tumbling grey rocks
    const live = new Set();
    for (const st of B.stones) {
      live.add(st.n); let m = v.stones.get(st.n);
      if (!m) { m = new THREE.Mesh(geo.stone, mats.stone); m.castShadow = !ctx.low(); ctx.scene.add(m); v.stones.set(st.n, m); }
      m.position.copy(V(st.p)); m.rotation.x += dt * 9; m.rotation.z += dt * 6;
    }
    for (const [n, m] of v.stones) if (!live.has(n)) { ctx.scene.remove(m); v.stones.delete(n); }
    // my aim: the first part of the throw (where it lands stays hidden)
    const show = !!mine && mine.out && mine.carry && B.phase === 'play';
    v.dots.forEach((d) => (d.visible = show));
    if (show) {
      const h = handAt(S, B.balc[mine.at]), p = myAim.pitch, vh = S.STONE_V * Math.cos(p), vy = S.STONE_V * Math.sin(p);
      v.dots.forEach((dd, i) => { const t = 0.05 + i * 0.07; dd.position.copy(V([h[0] + Math.sin(myAim.yaw) * vh * t, h[1] + vy * t - 0.5 * S.STONE_GRAV * t * t, h[2] - Math.cos(myAim.yaw) * vh * t])); dd.material.opacity = 0.85 - i * 0.07; });
    }
    // dizzy: stars round the runner's head
    v.stars.visible = r.dizzy > 0 && r.fall <= 0 && !!runnerHead;
    if (v.stars.visible) { v.stars.position.copy(runnerHead); v.stars.rotation.y += dt * 6; }
  }
  // camera for a thrower. Out on a balcony: from just inside the door (the wall is invisible from inside), looking where I aim.
  // On the stairs: from outside the see-through wall, looking at me.
  function camera(B, myAim) {
    const c = B.throwers.find((q) => q.id === ctx.me()); if (!c || !v) return null;
    const tv = v.thr.get(c.id), base = tv?.pos ? tv.pos.clone() : V(throwerPos(S, B, c));
    if (!c.out) { const a = c.u / S.STAIR_R, out = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)); return { want: base.clone().addScaledVector(out, 8).add(new THREE.Vector3(0, 3, 0)), look: base.clone().add(new THREE.Vector3(0, 1, 0)) }; }
    const yaw = myAim.yaw, fwd = new THREE.Vector3(Math.sin(yaw), 0, -Math.cos(yaw)), right = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw)), pit = Math.max(-0.4, Math.min(0.9, myAim.pitch * 0.75));
    return { want: base.clone().addScaledVector(fwd, -2.6).addScaledVector(right, 0.45).add(new THREE.Vector3(0, 2.2, 0)), look: base.clone().addScaledVector(fwd, 14).add(new THREE.Vector3(0, S.ARM_Y + 14 * Math.tan(pit), 0)) };
  }
  function kickThrower(id, kind) { const t = v?.thr.get(id); if (t) ctx.kick(t.who.rig, kind); }
  const world = (p) => V(p);
  return { build, clear, draw, camera, kickThrower, world, course: (s, x, y) => CW(s, x, y) };
}
