// Rival bots (solo races): seven named racers who remember how you raced them, talk before the race, tease during it,
// and hunt you if you pinned or rammed them. Pure logic, no screen or storage: game.js shows the lines and saves memory.

// temper: how much a push hurts (grudge gained); revenge: how hard a grudge turns into hunting; style: which lines they use
export const ROSTER = [
  { name: 'Ananya', girl: true, char: 4, color: 1, temper: 1.5, revenge: 1.0, style: 'hot' },
  { name: 'Priya', girl: true, char: 5, color: 6, temper: 1.0, revenge: 0.8, style: 'cheeky' },
  { name: 'Meera', girl: true, char: 1, color: 0, temper: 0.6, revenge: 0.5, style: 'calm' },
  { name: 'Sanya', girl: true, char: 7, color: 4, temper: 1.2, revenge: 0.9, style: 'cheeky' },
  { name: 'Arjun', girl: false, char: 0, color: 3, temper: 1.4, revenge: 1.0, style: 'hot' },
  { name: 'Kabir', girl: false, char: 2, color: 2, temper: 1.0, revenge: 0.7, style: 'cheeky' },
  { name: 'Rohan', girl: false, char: 6, color: 5, temper: 0.7, revenge: 0.5, style: 'calm' },
];
// Pool of 30 bot names from India's communities. Each race draws n of them from n different communities (so the grid is always a mix),
// then gives each a distinct rider and colour. Rival memory is kept per name, so a bot you pinned keeps its grudge whenever it is drawn again.
const T = { hot: [1.4, 1.0], cheeky: [1.0, 0.75], calm: [0.65, 0.5] };
const P = (faith, girl, ...rows) => rows.map(([name, style]) => ({ name, faith, girl, style, temper: T[style][0], revenge: T[style][1] }));
export const POOL = [
  ...P('hindu', false, ['Arjun', 'hot'], ['Rohan', 'calm'], ['Vikram', 'cheeky']), ...P('hindu', true, ['Meera', 'calm'], ['Kavya', 'cheeky']),
  ...P('muslim', false, ['Imran', 'hot'], ['Aamir', 'cheeky'], ['Rehan', 'calm']), ...P('muslim', true, ['Zoya', 'hot'], ['Fatima', 'calm']),
  ...P('sikh', false, ['Harpreet', 'cheeky'], ['Gurdeep', 'hot'], ['Jaspal', 'calm'], ['Manpreet', 'cheeky']), ...P('sikh', true, ['Simran', 'hot']),
  ...P('christian', false, ['Joseph', 'calm'], ['Dominic', 'hot'], ['Neil', 'cheeky'], ['Peter', 'cheeky']), ...P('christian', true, ['Maria', 'calm']),
  ...P('jain', false, ['Mahavir', 'calm'], ['Rishabh', 'cheeky']), ...P('jain', true, ['Pooja', 'hot']),
  ...P('buddhist', false, ['Tenzin', 'calm'], ['Ananda', 'cheeky']), ...P('buddhist', true, ['Sujata', 'hot']),
  ...P('parsi', false, ['Cyrus', 'hot']), ...P('parsi', true, ['Dinaz', 'cheeky']),
  ...P('jewish', true, ['Esther', 'calm']), ...P('jewish', false, ['Samson', 'hot']),
];
const shuffle = (a, rng) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// n rivals (up to 7): one random name from each of n random communities, with distinct riders (0-7) and colours (0-6, never the player orange)
export function pickRivals(n, rng = Math.random) {
  const faiths = shuffle([...new Set(POOL.map((r) => r.faith))], rng), chars = shuffle([0, 1, 2, 3, 4, 5, 6, 7], rng), colors = shuffle([0, 1, 2, 3, 4, 5, 6], rng);
  return Array.from({ length: Math.max(0, Math.min(7, n | 0)) }, (_, i) => {
    const names = POOL.filter((r) => r.faith === faiths[i % faiths.length]);
    return { ...names[Math.floor(rng() * names.length)], char: chars[i], color: colors[i] };
  });
}
export const MEMORY_VERSION = 1;
export const emptyMemory = () => ({ v: MEMORY_VERSION, races: 0, bots: {} });
const blank = () => ({ grudge: 0, pins: 0, rams: 0, pinnedYou: 0, result: null, races: 0 });
export function cleanMemory(m) {
  if (!m || m.v !== MEMORY_VERSION || typeof m.bots !== 'object') return emptyMemory();
  const out = emptyMemory(); out.races = m.races | 0;
  for (const r of [...ROSTER, ...POOL]) { const b = m.bots[r.name]; if (b) out.bots[r.name] = { ...blank(), ...b, grudge: Math.max(0, Math.min(10, +b.grudge || 0)) }; }
  return out;
}
const mem = (M, name) => M.bots[name] || (M.bots[name] = blank());
// how hard a bot hunts you this race: nothing below a small grudge, full at about 5
export const aggroFor = (r, grudge) => Math.max(0, Math.min(1, (grudge - 1.2) / 4)) * r.revenge;

// ---------- lines ----------
// {n} is the player's name. Teasing, never nasty: no swearing, nothing about anyone's looks, family or background.
const L = {
  pinnedLast: { hot: ['{n}, last race you pinned me to the wall. Today it\'s your turn.', 'Remember the wall, {n}? I do. Every second of it.', 'You pinned me last time. I\'ve been waiting for this.'],
    cheeky: ['Last race you squeezed me into the wall. Cute. Let\'s see you try it today.', '{n}, I still have barrier paint on my kart because of you.'],
    calm: ['That wall last race was not fun, {n}. Keep it clean today, please.', 'You pinned me last time. I\'ll be watching my side today.'] },
  rammedLast: { hot: ['You kept ramming my back last race. Try that again and see what happens.', 'My bumper still remembers you, {n}.'],
    cheeky: ['{n}, the brakes are the other lever. Just saying, after last race.', 'Is my back bumper a magnet? You couldn\'t stay off it last time.'],
    calm: ['A bit less bumping today, {n}?', 'Last race was a little bumpy. Let\'s race clean.'] },
  beatYou: { hot: ['Same result as last time, {n}? I think so.', 'I beat you last race and I\'ll do it again.'],
    cheeky: ['Hope you enjoyed the view of my back last race, {n}.', 'Back for another lesson, {n}?'],
    calm: ['Good race last time. Ready for another?', 'Close one last time, {n}. Let\'s go again.'] },
  lostToYou: { hot: ['You got lucky last race. Not today.', 'Last race was a fluke, {n}.'],
    cheeky: ['You beat me last time? I let you win. Obviously.', 'Enjoy it, {n}. That was your last win over me.'],
    calm: ['You were quicker last time. Nice driving.', 'Well raced last time, {n}. Today I\'m ready.'] },
  hello: { hot: ['So you\'re {n}. Stay out of my way.', 'New racer? Don\'t cry when I pass you, {n}.'],
    cheeky: ['Hi {n}! Hope you like the view from behind.', 'Welcome, {n}. The finish line is downhill, in case you get lost.'],
    calm: ['Hi {n}, have a good race!', 'Welcome to the hill, {n}. Keep it clean.'] },
  grudge: { hot: ['I haven\'t forgotten, {n}. Watch your mirrors.', 'Every race, {n}. Every race until I get you back.'],
    cheeky: ['Still owe you one, {n}. I always pay back.', 'Revenge is a dish best served downhill.'],
    calm: ['I still remember what you did, {n}.', 'Let\'s settle the score today.'] },
  passYou: { hot: ['Out of my way, {n}!', 'Too slow, {n}!', 'See you at the finish. Oh wait, you won\'t.'],
    cheeky: ['Bye bye, {n} 👋', 'Beep beep, coming through!', 'Is your kart running on hopes, {n}?', 'Nice brakes, {n}. Use them a lot?'],
    calm: ['Passing on your left. Good luck!', 'Sorry, {n}, coming through.'] },
  revengePass: { hot: ['That\'s for last race, {n}!', 'Told you I\'d get you back!'], cheeky: ['Payback looks good on me.', 'Remember me, {n}?'], calm: ['Now we\'re even, {n}.'] },
  pinYou: { hot: ['How does the wall feel, {n}?', 'Now you know how it feels!'], cheeky: ['Oops 😇 Did I do that?', 'Say hi to the wall for me, {n}.'], calm: ['Now we\'re even.', 'Sorry, not sorry, {n}.'] },
  pinnedNow: { hot: ['Hey! You\'ll pay for that, {n}!', 'Pin me again and see what happens!'], cheeky: ['Rude! Very rude, {n}.', 'Wow, {n}. Wow.'], calm: ['Really, {n}? Give me some room.', 'Easy, {n}! There\'s space for both of us.'] },
  rammedNow: { hot: ['Stop pushing me!', 'Watch it, {n}!'], cheeky: ['Personal space, {n}!', 'My bumper is not a brake, {n}.'], calm: ['Careful behind!', 'Gentle, {n}.'] },
  youPass: { hot: ['Not for long, {n}!', 'Enjoy it while it lasts.'], cheeky: ['Fine, go. I\'ll catch your slipstream.', 'Show-off.'], calm: ['Nice move, {n}.', 'Good pass.'] },
  winOverYou: { hot: ['Told you, {n}! Revenge is sweet!', 'Who\'s laughing now, {n}?'], cheeky: ['GG {n}, better luck next time 😏', 'Was that your fastest, {n}?'], calm: ['Good race, {n}. Mine this time.', 'GG, {n}.'] },
  loseToYou: { hot: ['Next time, {n}. Next time.', 'This isn\'t over!'], cheeky: ['I was going easy on you.', 'Fine. You win. This time.'], calm: ['Well raced, {n}!', 'GG, you earned it.'] },
};
export const LINES = L;
// pick a line (rng() in 0..1), with the player's name filled in
// `used` (a Set) keeps one race from repeating itself: two bots never say the same line
export function line(kind, r, name, rng = Math.random, used = null) {
  const set = L[kind]?.[r.style] || L[kind]?.calm || ['...'];
  const fresh = used ? set.filter((t) => !used.has(t)) : set, pool = fresh.length ? fresh : set;
  const t = pool[Math.floor(rng() * pool.length) % pool.length]; used?.add(t);
  return t.replaceAll('{n}', name);
}

// Before the race: up to four bots speak, the ones with the most to say first.
export function preRaceTalk(M, bots, name, rng = Math.random, used = new Set()) {
  const said = [];
  for (const k of bots) {
    const r = k.rival; if (!r) continue; const b = M.bots[r.name];
    let kind = null, weight = 0;
    if (!b || !b.races) { kind = 'hello'; weight = 0.5 + rng(); }
    else if (b.pins > 0) { kind = 'pinnedLast'; weight = 10 + b.pins; }
    else if (b.rams > 1) { kind = 'rammedLast'; weight = 6 + b.rams; }
    else if (b.grudge > 2.5) { kind = 'grudge'; weight = 5 + b.grudge; }
    else if (b.result === 'beat') { kind = 'beatYou'; weight = 2 + rng(); }
    else if (b.result === 'lost') { kind = 'lostToYou'; weight = 2 + rng(); }
    if (kind) said.push({ k, weight, kind });
  }
  return said.sort((a, b) => b.weight - a.weight).slice(0, 4).map((x) => ({ ...x, text: line(x.kind, x.k.rival, name, rng, used) }));
}

// ---------- watching a race ----------
// Returns a watcher; call step(race, player, halfW, dt) every sim step. It returns events: { type, k } where type is
// pinnedBy (you pinned bot k), rammedBy (you rammed k from behind), pinnedYou (k pinned you), passedYou, youPassed.
const PIN_HOLD = 0.25, COOL = 2.0; // v1.68.1: karts touch at 1.45 m sideways and 2.3 m lengthwise (shared/core.js BUMP_WID, BUMP_LEN), so 'alongside' and 'behind you' use those
export function watchRace() {
  const st = new Map(); // per bot: { pinT, pinYouT, cool, side }
  const W = { live: new Map() };
  W.step = (race, p, halfW, dt) => {
    const ev = [];
    if (race.time < 0 || p.finished) return ev;
    for (const k of race.karts) {
      if (k === p || !k.isBot || k.finished) continue;
      let s = st.get(k); if (!s) { s = { pinT: 0, pinYouT: 0, cool: 0, side: Math.sign(k.s - p.s) }; st.set(k, s); }
      s.cool -= dt;
      const ds = k.s - p.s, dd = k.d - p.d, beside = Math.abs(ds) < 1.6 && Math.abs(dd) < 1.75, air = (k.h || 0) > 0.3 || (p.h || 0) > 0.3;
      const ok = !air && !(k.fallen > 0) && !(p.fallen > 0) && !(k.ghost > 0) && !(p.ghost > 0);
      // pinned: squeezed against the wall by a kart alongside on the road side
      const atWall = (q) => Math.abs(q.d) > halfW - 0.8 && q.wallHit > 0.05; // wall contact flickers tick to tick: the timers fade, not reset
      s.pinT = ok && beside && atWall(k) && Math.sign(k.d) === Math.sign(dd) ? s.pinT + dt : Math.max(0, s.pinT - dt * 2);
      s.pinYouT = ok && beside && atWall(p) && Math.sign(p.d) === -Math.sign(dd) ? s.pinYouT + dt : Math.max(0, s.pinYouT - dt * 2);
      if (s.cool <= 0) {
        if (s.pinT > PIN_HOLD) { ev.push({ type: 'pinnedBy', k }); s.cool = COOL; s.pinT = 0; }
        else if (s.pinYouT > PIN_HOLD) { ev.push({ type: 'pinnedYou', k }); s.cool = COOL; s.pinYouT = 0; }
        else if (ok && ds > 0.6 && ds < 2.6 && Math.abs(dd) < 1.3 && p.v - k.v > 1.2 && k.bump > 0.2) { ev.push({ type: 'rammedBy', k }); s.cool = COOL; }
      }
      const side = Math.sign(ds);
      if (side && s.side && side !== s.side && race.time > 3 && Math.abs(ds) < 8) ev.push({ type: side > 0 ? 'passedYou' : 'youPassed', k });
      if (side) s.side = side;
    }
    return ev;
  };
  return W;
}

// ---------- memory ----------
// During a race: what each bot has taken from you so far (for its line and its live temper)
export function tally(T, e) {
  const t = T[e.k.rival.name] || (T[e.k.rival.name] = { pins: 0, rams: 0, pinnedYou: 0 });
  if (e.type === 'pinnedBy') t.pins++; else if (e.type === 'rammedBy') t.rams++; else if (e.type === 'pinnedYou') t.pinnedYou++;
  return t;
}
// live grudge during the race: what was carried in plus what you just did
export const liveGrudge = (r, carried, t) => Math.min(10, carried + (t ? (t.pins * 2 + t.rams * 0.7) * r.temper - t.pinnedYou * 1.5 : 0));
// After the race: fold this race into memory. beat = the bot finished ahead of you.
export function remember(M, bots, T, results) {
  M.races++;
  for (const k of bots) {
    const r = k.rival; if (!r) continue;
    const b = mem(M, r.name), t = T[r.name] || { pins: 0, rams: 0, pinnedYou: 0 }, res = results.get(k) || null;
    let g = b.grudge * 0.7 + (t.pins * 2 + t.rams * 0.7) * r.temper; // old grudges fade; new ones bite
    g -= t.pinnedYou * 1.5 + (res === 'beat' ? 1 : 0); // getting you back, or beating you, cools it
    if (res === 'lost') g += 0.3 * r.temper;
    Object.assign(b, { grudge: Math.max(0, Math.min(10, g)), pins: t.pins, rams: t.rams, pinnedYou: t.pinnedYou, result: res, races: b.races + 1 });
  }
  return M;
}
