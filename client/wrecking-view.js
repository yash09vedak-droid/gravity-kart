// Wrecking Run on screen (course 2 of the Hexagon Gauntlet): gantries over the path, foam wrecking balls on ropes,
// station towers, attackers running along the walkways and holding their ball up on the platform.
// Greybox look for the first build. The rules live in shared/wrecking.js; client/bridge.js runs the match and the runner.
import * as THREE from 'three';
import { station, ballPos, attackerSpot, crossing, stationSide } from '../shared/wrecking.js';

const W = (s, x, y) => new THREE.Vector3(x, y, -s); // same mapping as client/bridge.js

function stripeTex() { // red and white foam stripes
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
  for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#ff3b4e'; g.fillRect(0, i * 16, 64, 16); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ctx: { scene, makePerson, animPerson, nameTag, kick, low, players(), me() }
export function createWreckView(ctx) {
  const mats = {
    foam: new THREE.MeshStandardMaterial({ map: stripeTex(), roughness: 0.85 }), steel: new THREE.MeshLambertMaterial({ color: '#59607a' }),
    yellow: new THREE.MeshLambertMaterial({ color: '#ffc21a' }), rope: new THREE.MeshLambertMaterial({ color: '#e8d9b0' }),
    used: new THREE.MeshLambertMaterial({ color: '#7a7f93' }), mark: new THREE.MeshBasicMaterial({ color: '#ff7a1a', transparent: true, opacity: 0.75, depthWrite: false }),
  };
  const geo = { ball: null, rope: new THREE.CylinderGeometry(0.04, 0.04, 1, 6).translate(0, -0.5, 0), mark: new THREE.RingGeometry(0.45, 0.62, 24).rotateX(-Math.PI / 2) };
  let v = null;
  function clear() {
    if (!v) return;
    ctx.scene.remove(v.group); for (const a of v.att.values()) ctx.scene.remove(a.who.group);
    v.group.traverse((o) => { if (o.geometry && !Object.values(geo).includes(o.geometry)) o.geometry.dispose(); }); v = null;
  }
  function build(B) {
    clear();
    const S = B.cfg, g = new THREE.Group(), low = ctx.low();
    geo.ball = geo.ball || new THREE.SphereGeometry(S.BALL_RW, low ? 12 : 22, low ? 8 : 14);
    const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = !low; g.add(o); return o; };
    const balls = B.wballs.map((b) => {
      const st = station(S, b.k), z = -st.s, postX = Math.abs(st.hx) + 1.7;
      // gantry over the path: two posts standing in the pool, a yellow beam across, the anchor in the middle
      for (const sx of [-1, 1]) box(0.3, st.ay + 0.4, 0.3, mats.steel, sx * postX, (st.ay + 0.4) / 2, z);
      box(2 * postX + 0.3, 0.35, 0.35, mats.yellow, 0, st.ay + 0.25, z);
      // the station tower on its side, with a platform where the attacker stands
      const px = st.hx + st.side * 0.8, top = st.hy - 1.3;
      box(0.5, top, 0.5, mats.steel, px + st.side * 0.3, top / 2, z);
      box(1.6, 0.18, 1.6, mats.yellow, px, top - 0.09, z);
      // a gangway down to the walkway
      const gw = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, Math.hypot(S.WALK_X - Math.abs(px), top - S.WALK_Y)), mats.steel);
      gw.position.set(st.side * (Math.abs(px) + S.WALK_X) / 2, (top + S.WALK_Y) / 2, z - 0.9); gw.rotation.y = Math.PI / 2; gw.rotation.x = st.side * Math.atan2(top - S.WALK_Y, S.WALK_X - Math.abs(px)); g.add(gw);
      const ball = new THREE.Mesh(geo.ball, mats.foam); ball.castShadow = !low; g.add(ball);
      const rope = new THREE.Mesh(geo.rope, mats.rope); g.add(rope);
      return { ball, rope, anchor: W(st.s, 0, st.ay), spin: 0 };
    });
    const mark = new THREE.Mesh(geo.mark, mats.mark); mark.visible = false; g.add(mark);
    ctx.scene.add(g);
    const att = new Map();
    for (const a of B.attackers) {
      const p = ctx.players()[a.id], who = ctx.makePerson(p.char, p.color), tag = ctx.nameTag(p.name, p.color);
      tag.position.set(0, 2.25, 0); tag.visible = a.id !== ctx.me(); who.group.add(tag); ctx.scene.add(who.group);
      att.set(a.id, { who, lastS: a.s, face: 0 });
    }
    v = { group: g, balls, mark, att, cross: new Map() };
  }
  const tmp = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  function crossFor(S, aim, k) { const key = Math.round(aim * 20) + ':' + (k % 2); if (!v.cross.has(key)) v.cross.set(key, crossing(S, Math.round(aim * 20) / 20, k)); return v.cross.get(key); }
  function draw(B, dt, myAim) {
    if (!v) return;
    const S = B.cfg;
    B.wballs.forEach((b, i) => {
      const m = v.balls[i], st = station(S, b.k); let p = ballPos(S, b);
      if (b.state === 'up') { const u = Math.min(1, b.t / S.WINCH), e = u * u * (3 - 2 * u); p = { s: p.s + (st.s - p.s) * e, x: p.x * (1 - e), y: p.y + (st.ay - 0.9 - p.y) * e }; }
      m.ball.position.copy(W(p.s, p.x, p.y));
      m.ball.material = b.state === 'up' ? mats.used : mats.foam;
      if (b.state === 'swing') { m.spin += dt * Math.hypot(...b.v) * 0.6; m.ball.rotation.set(m.spin * 0.3, 0, m.spin); }
      tmp.subVectors(m.ball.position, m.anchor); const l = tmp.length();
      m.rope.position.copy(m.anchor); m.rope.scale.set(1, Math.max(0.05, l - S.BALL_RW * 0.9), 1); m.rope.quaternion.setFromUnitVectors(up.clone().negate(), tmp.normalize());
    });
    // attackers: on the walkway or up on their platform, holding the ball with both hands
    for (const a of B.attackers) {
      const av = v.att.get(a.id); if (!av) continue;
      const sp = attackerSpot(S, a), who = av.who, moving = a.state === 'walk' ? (a.s - av.lastS) / Math.max(dt, 1e-3) : 0; av.lastS = a.s;
      who.group.position.copy(W(sp.s, sp.x, sp.y));
      const faceIn = a.side * Math.PI / 2, faceRun = moving < -0.2 ? Math.PI : 0, want = a.state === 'walk' && Math.abs(moving) > 0.2 ? faceRun : faceIn;
      let d = want - who.group.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); who.group.rotation.y += d * Math.min(1, dt * 10);
      ctx.animPerson(who, dt, { speed: Math.abs(moving), air: false, vy: 0, steer: 0, falling: false });
      if (a.state === 'hold' || (a.state === 'climb' && a.t < 0.4)) who.m.arms.forEach((arm, j) => { arm.rotation.x = -2.6; arm.rotation.z = (j ? -1 : 1) * 0.25; }); // both hands up on the ball
    }
    // my aim: where my ball will cross the path (only I see it)
    const mine = B.attackers.find((a) => a.id === ctx.me());
    v.mark.visible = !!mine && mine.state === 'hold' && B.phase !== 'end';
    if (v.mark.visible) { const c = crossFor(S, myAim, mine.k); if (c) v.mark.position.copy(W(station(S, mine.k).s + c.ds, 0, S.DECK + 0.03)); else v.mark.visible = false; }
  }
  // camera for an attacker: behind me on the walkway looking along the path, or behind my ball on the platform
  function camera(B, myAim) {
    const S = B.cfg, a = B.attackers.find((q) => q.id === ctx.me()); if (!a) return null;
    const sp = attackerSpot(S, a);
    if (a.state === 'hold' || a.state === 'climb') {
      const st = station(S, a.k), c = crossFor(S, myAim, a.k), ds = c ? c.ds : 0;
      return { want: W(st.s - 3.4, st.side * (Math.abs(st.hx) + 3.2), st.hy + 2.3), look: W(st.s + ds + 1.5, 0, S.DECK + 0.4) }; // back along the path, so the gantry post is off to the side
    }
    return { want: W(sp.s - 5, a.side * (S.WALK_X + 2.5), S.WALK_Y + 3.4), look: W(sp.s + 6, a.side * (S.WALK_X - 5), S.WALK_Y + 1.6) }; // over my shoulder, down the walkway to the next stations
  }
  // which free ball is mine to run to next (for the hint)
  function nextFree(B) {
    const S = B.cfg, a = B.attackers.find((q) => q.id === ctx.me()); if (!a || a.state !== 'walk') return null;
    let best = null; for (const b of B.wballs) { if (b.state !== 'free' || stationSide(b.k) !== a.side) continue; const st = station(S, b.k); if (st.s < B.runner.s) continue; if (!best || Math.abs(st.s - a.s) < Math.abs(best.s - a.s)) best = st; }
    return best ? { d: best.s - a.s } : { d: null };
  }
  function kickAttacker(id, kind) { const av = v?.att.get(id); if (av) ctx.kick(av.who.rig, kind); }
  return { build, clear, draw, camera, nextFree, kickAttacker };
}
