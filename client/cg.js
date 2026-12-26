// v1.79.0: what only the CrazyGames build of Gravity Karts shows differently (called from game.js when CG is true, never on our own site).
// Typed chat, the phone controller, our fullscreen button and the tuning tools are off; texts say so. v1.81.0: friend rooms are on.
import { CHARACTERS, CHAR_BASE } from '../shared/protocol.js';

const OFF = ['mPad', 'bTune', 'bPhys', 'bFull', 'bChat']; // hidden, not removed: other code still refers to them

export function applyCG($) {
  document.body.classList.add('cg');
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  for (const id of OFF) $(id)?.classList.add('cg-off'); // phone.js may have removed one already
  const q = (s) => document.querySelector(s), text = (s, html) => { const e = q(s); if (e) e.innerHTML = html; };
  for (const s of ['#howBox .hbk', '#howBox .hwc']) { const h = q(s); h?.nextElementSibling?.remove(); h?.remove(); } // Bumpy Karts, Dunk Dash
  { const h = q('#howBox .hfr')?.nextElementSibling; if (h) h.innerHTML = '<b>Race with friends</b> makes a room. Press <b>Copy invite link</b> and send it to your friends: it opens your room on a phone or PC. The host picks the map. Bots fill the empty seats.'; }
  $('lCopy').lastChild.textContent = 'Copy invite link';
  for (const k of ['mouseInv', 'mouseSpd']) q(`#setBox .seg[data-k="${k}"]`)?.closest('.row').remove(); // for the other two games
  document.querySelectorAll('#menu .keys li').forEach((li) => { if (/Online modes/.test(li.textContent)) li.innerHTML = 'With friends: <b>Q</b> power-ups, <b>E</b> balloon or oil, <b>X</b> boost'; else if (/tuning/.test(li.textContent)) li.innerHTML = '<b>C</b> camera &middot; <b>R</b> restart &middot; <b>V</b> mirror &middot; <b>M</b> sound'; });
  text('#menu .kmore .note', 'Tuck in close behind another kart to slipstream. Bump them on the hairpins.');
  text('#menu .kpl p', '<b>1 &ndash; 8 Racers</b>You, your friends and bots');
  text('#menu .ktag', 'No engine.<br>Just gravity.');
  text('#misBox > .note', 'Coins come from racing. Finish all five in a tier to earn its title. Nothing is random and nothing costs real money.');
  text('label[for="mName"] small', 'Shown in your races'); text('#setBox .row[data-tab="you"] span.lbl small', 'Who drives your kart');
  // the ten characters are picked in the friends' room panel on our site; here they join the rider list in Settings
  const riders = q('#setBox .seg[data-k="char"]'); CHARACTERS.forEach(([, name], i) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.v = CHAR_BASE + i; b.textContent = name; riders.append(b); });
  const p = document.createElement('div'); p.className = 'row'; p.dataset.tab = 'you'; p.hidden = true; p.id = 'cgPriv'; // the You tab
  p.innerHTML = '<span class="lbl">Privacy<small>Your settings, coins and progress stay in this browser. While you are in a friends\' room, your player name, kart and driving go through our server to the others in the room; nothing is kept after the room closes. CrazyGames has its own privacy policy.</small></span>';
  riders.closest('.row').after(p);
}

// Small windows (CrazyGames shows games from 800 x 450 up) get a compact race screen on PC: a smaller mirror with the slipstream bar under
// it, smaller speed and emotes, the countdown below them. Their smallest text allowed is 11 px. Phones keep their own layout.
const CSS = `
.cg-off{display:none!important}
#setBox.pB #cgPriv{display:block}
#setBox.pB #cgPriv[hidden]{display:none}
#setBox.pB #cgPriv .lbl{display:block;width:auto;max-width:none}
#setBox.pB #cgPriv small{display:block;font-size:13px;margin-top:3px}
.lwho{display:flex;gap:6px;align-items:center;flex:1;min-width:0}#lobby .lwho #lName{flex:1 1 auto;width:auto;min-width:0}#lobby .lwho .btn{white-space:nowrap;padding:0 14px;font-size:14px;min-height:40px}.lwho [hidden]{display:none}
body.cg #phys .pt small,body.cg #dNote,body.cg #sNote,body.cg #emoBar small{font-size:11px}
body.cg.touch #phys{font-size:11px}
body.cg:not(.touch) #cd{padding-top:42vh}
@media (max-height:620px),(max-width:1100px){
  body.cg:not(.touch) #tools{top:6px}
  body.cg:not(.touch) #tools .btn{min-height:32px;padding:0 9px;font-size:13px}
  body.cg:not(.touch) #hpos{font-size:28px;padding:7px 14px 7px 10px;top:6px}
  body.cg:not(.touch) #hot{top:74px;padding:4px 10px;font-size:13px}
  body.cg:not(.touch) #hot b{font-size:17px}
  body.cg:not(.touch) #mirror{top:44px;width:min(27vw,250px)}
  body.cg:not(.touch) #phys{background:none;padding:0}
  body.cg:not(.touch) #phys>.pt,body.cg:not(.touch) #phys>.dr,body.cg:not(.touch) #dSt,body.cg:not(.touch) #dNote,body.cg:not(.touch) #sStrip,body.cg:not(.touch) #sNote{display:none}
  body.cg:not(.touch) #phys .slip{top:calc(44px + min(27vw,250px) / 3 + 10px);width:min(27vw,250px);box-sizing:border-box;padding:4px 10px 5px}
  body.cg:not(.touch) #phys .sb{height:7px;margin:0}
  body.cg:not(.touch) #gap{top:calc(44px + min(27vw,250px) / 3 + 58px)}
  body.cg:not(.touch) #emoBar{top:112px;gap:4px}
  body.cg:not(.touch) #emoBar button{width:34px;height:34px}
  body.cg:not(.touch) #emoBar button canvas{width:26px;height:26px}
  body.cg:not(.touch) #hspd{width:108px;height:108px;bottom:10px;right:10px}
  body.cg:not(.touch) #hspd b{margin-top:30px;font-size:31px}
  body.cg:not(.touch) #hspd span{font-size:11px}
  body.cg:not(.touch) #mini{display:none}
  body.cg:not(.touch) #board{top:10px;right:10px;font-size:12px;min-width:120px;padding:4px 6px}
  body.cg:not(.touch) #board li{padding:1px 2px}
  body.cg:not(.touch) #rchat{top:auto;bottom:54px;left:54px;transform:none;width:min(270px,34vw)}
  body.cg:not(.touch) #rchat div{font-size:12px;padding:4px 8px}
  body.cg:not(.touch) #toasts{top:56%}
}
`;
