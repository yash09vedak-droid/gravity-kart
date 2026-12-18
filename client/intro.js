// v1.65.3: Gravity Karts lessons, each opening and closing with the 3 s title sting (public/intro/<id>.mp4 + <id>.jpg; Kokoro voice, captions in a strip under the picture).
// First visit: "The basics" opens by itself. Its end screen (and every lesson's) offers the other lessons; How to Play lists all four.
// Videos download only when played (no preload). No player controls: Esc or "Skip" closes it; while it is open, keys don't reach the game.
export const LESSONS = [
  { id: 'basics', title: 'The basics', sub: 'No engine, gravity and the three controls', dur: '0:49' },
  { id: 'drag', title: 'Air drag & tuck', sub: 'Why sitting up slows you, and what tucking costs', dur: '0:54' },
  { id: 'corners', title: 'Corners & tipping', sub: 'Centrifugal force and why karts tip over', dur: '0:40' },
  { id: 'slipstream', title: 'Slipstream & the slingshot', sub: 'Draft, build momentum, then overtake', dur: '1:10' },
  { id: 'jumps', title: 'Jumps & landing', sub: 'Tuck and sit up in the air to land flat', dur: '1:00' }, // v1.66
  { id: 'lines', title: 'Racing lines', sub: 'One smooth curve, and keep your momentum', dur: '1:14' }, // v1.67 (v1.67.6: simpler pictures)
];
const DONE = 'gk-lessons'; // lessons watched to the end. v1.67.1: the basics opens on every visit until it has been watched to the end (Skip does not count; the old 'gk-basics-shown' key is no longer used)
const url = (id, ext) => `${import.meta.env?.BASE_URL || '/'}intro/${id}.${ext}`;
let box = null, hooks = {}, lists = [];

function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const watched = () => new Set(store.get(DONE, []));
function markWatched(id) { const w = watched(); w.add(id); store.set(DONE, [...w]); lists.forEach((f) => f()); }

function card(L, onPick) {
  const b = el('button', 'gkl-card'); b.type = 'button'; const done = watched().has(L.id);
  b.innerHTML = `<span class="gkl-thumb" style="background-image:url('${url(L.id, 'jpg')}')"><i>${L.dur}</i>${done ? '<em>&#10003;</em>' : ''}</span><b>${L.title}</b><small>${L.sub}</small>`;
  b.addEventListener('click', () => onPick(L.id)); return b;
}

// a list of lesson cards inside `root` (How to Play); it refreshes when a lesson is watched
export function fillLessons(root, onPick) {
  if (!root) return; const draw = () => { root.replaceChildren(...LESSONS.map((L) => card(L, onPick))); }; draw(); lists.push(draw);
}

export function playLesson(id = 'basics') {
  const L = LESSONS.find((x) => x.id === id) || LESSONS[0];
  if (box) closeIntro(true);
  box = el('div', 'gkintro'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', `Lesson: ${L.title}`);
  const v = el('video'); v.src = url(L.id, 'mp4'); v.poster = url(L.id, 'jpg'); v.controls = false; v.playsInline = true; v.preload = 'auto'; v.disablePictureInPicture = true; v.setAttribute('controlsList', 'nodownload nofullscreen noremoteplayback'); // v1.66.2: an intro, not a video player: no pause, timeline or volume, only Skip
  v.addEventListener('contextmenu', (e) => e.preventDefault());
  const skip = el('button', 'gkintro-skip', 'Skip &times;'); skip.type = 'button';
  const big = el('button', 'gkintro-big', '&#9654;'); big.type = 'button'; big.hidden = true; big.setAttribute('aria-label', 'Play');
  const snd = el('button', 'gkintro-snd', '&#128266; Tap for sound'); snd.type = 'button'; snd.hidden = true;
  box.append(v, big, snd, skip); document.body.append(box); hooks.onOpen?.();
  const unmute = () => { v.muted = false; snd.hidden = true; v.play().catch(() => {}); };
  // v1.66.1: browsers only allow sound after a first tap. Try with sound; if that is refused, play muted at once (the captions carry it)
  // with a "Tap for sound" button; if even muted play is refused, show the big play button.
  v.play().catch(() => { v.muted = true; v.play().then(() => { snd.hidden = false; }).catch(() => { v.muted = false; big.hidden = false; }); });
  snd.addEventListener('click', unmute);
  v.addEventListener('pointerdown', () => { if (v.muted && !snd.hidden) unmute(); });
  big.addEventListener('click', () => { big.hidden = true; v.play().catch(() => {}); });
  v.addEventListener('play', () => { big.hidden = true; });
  v.addEventListener('ended', () => { markWatched(L.id); endScreen(L); });
  skip.addEventListener('click', () => closeIntro());
  v.addEventListener('error', () => { closeIntro(); hooks.onError?.(); });
}

function endScreen(L) {
  if (!box) return; const others = LESSONS.filter((x) => x.id !== L.id), first = L.id === 'basics';
  const end = el('div', 'gkintro-end', `<h3>${first ? 'Ready to race!' : 'Lesson done!'}</h3><p>${first ? 'Want the pro tips? Pick a lesson, or jump straight in.' : 'Pick another lesson, or go race.'}</p>`);
  const row = el('div', 'gkl-list'); others.forEach((x) => row.append(card(x, playLesson)));
  const go = el('button', 'gkintro-go', '&#9654; Start racing'); go.type = 'button'; go.addEventListener('click', () => closeIntro());
  end.append(row, go); box.append(end);
}

export function closeIntro(quiet) {
  if (!box) return; const v = box.querySelector('video'); v.pause(); v.removeAttribute('src'); v.load(); box.remove(); box = null; if (!quiet) hooks.onClose?.();
}
// Opening Gravity Karts: show the basics until it has been watched to the end once
export function offerIntro() { if (!watched().has('basics') && !box) playLesson('basics'); }
export const introOpen = () => !!box;
export function setupIntro(h) {
  hooks = h || {};
  window.addEventListener('keydown', (e) => {
    if (!box) return;
    if (e.code === 'Escape') { e.preventDefault(); closeIntro(); }
    e.stopImmediatePropagation();
  }, true);
}
