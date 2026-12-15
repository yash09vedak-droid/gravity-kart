// v1.63: little pictures for the "Pick your hat" buttons (Dunk Dash menu), in the same order as HAT_NAMES. Plain SVG, no download.
const s = (body) => `<svg class="hico" viewBox="0 0 48 40" aria-hidden="true">${body}</svg>`;
export const HAT_ICONS = [
  // Cap: white crown, red front panel and peak
  s('<path d="M8 26a16 15 0 0 1 32 0z" fill="#f4f4f4"/><path d="M8 26a16 15 0 0 1 16-15v15z" fill="#e8403a"/><path d="M22 26h24a3 3 0 0 1-3 4H22z" fill="#e8403a"/><path d="M6 26h36v3H6z" fill="#c22f2a"/><circle cx="24" cy="11" r="2" fill="#c22f2a"/>'),
  // Beanie: blue dome, ribbed band, pom-pom
  s('<circle cx="24" cy="7" r="4.5" fill="#cfe3ff"/><path d="M9 28a15 16 0 0 1 30 0z" fill="#2f7cf0"/><path d="M8 26h32v8H8z" rx="2" fill="#1f5fc8"/><path d="M12 26v8M17 26v8M22 26v8M27 26v8M32 26v8M37 26v8" stroke="#174a9c" stroke-width="1.6"/>'),
  // Crown: gold with three gems
  s('<path d="M7 30l3-18 8 9 6-12 6 12 8-9 3 18z" fill="#ffc21a" stroke="#d98a00" stroke-width="1.5" stroke-linejoin="round"/><path d="M7 30h34v4H7z" fill="#e8a200"/><circle cx="24" cy="24" r="2.6" fill="#e8403a"/><circle cx="15" cy="25" r="2" fill="#2f7cf0"/><circle cx="33" cy="25" r="2" fill="#34c759"/>'),
  // Propeller cap: four-colour dome with a propeller on top
  s('<path d="M10 30a14 14 0 0 1 14-14v14z" fill="#e8403a"/><path d="M24 16a14 14 0 0 1 14 14H24z" fill="#2f7cf0"/><path d="M8 30h32v3H8z" fill="#ffc21a"/><path d="M24 16V9" stroke="#555" stroke-width="2"/><ellipse cx="17" cy="8" rx="7" ry="2.2" fill="#ffc21a"/><ellipse cx="31" cy="8" rx="7" ry="2.2" fill="#34c759"/><circle cx="24" cy="8" r="2" fill="#e8403a"/>'),
  // Bunny ears
  s('<path d="M14 36c-4-10-5-24 1-30 5 6 5 20 3 30z" fill="#fff" stroke="#f3a6c8" stroke-width="1.5"/><path d="M15 32c-2-8-2-18 1-22 2 4 2 14 1 22z" fill="#ff8fc0"/><path d="M34 36c4-10 5-24-1-30-5 6-5 20-3 30z" fill="#fff" stroke="#f3a6c8" stroke-width="1.5"/><path d="M33 32c2-8 2-18-1-22-2 4-2 14-1 22z" fill="#ff8fc0"/><path d="M10 36h28v3H10z" rx="1.5" fill="#ff8fc0"/>'),
  // Curly wig: rainbow puffs
  s('<circle cx="11" cy="26" r="7" fill="#ff5a4f"/><circle cx="17" cy="15" r="7.5" fill="#ffb020"/><circle cx="27" cy="11" r="8" fill="#ffe14d"/><circle cx="36" cy="17" r="7.5" fill="#34c759"/><circle cx="39" cy="27" r="6.5" fill="#2f7cf0"/><circle cx="24" cy="24" r="8" fill="#b05cff"/>'),
  // Pigtails: orange hair with two bunches
  s('<path d="M12 22a12 13 0 0 1 24 0v4H12z" fill="#ff8a1f"/><path d="M14 22c3-6 7-8 10-8s7 2 10 8" stroke="#d96a00" stroke-width="1.8" fill="none"/><ellipse cx="7" cy="27" rx="5" ry="8" fill="#ff8a1f" transform="rotate(20 7 27)"/><ellipse cx="41" cy="27" rx="5" ry="8" fill="#ff8a1f" transform="rotate(-20 41 27)"/><circle cx="11.5" cy="20" r="2.4" fill="#2f7cf0"/><circle cx="36.5" cy="20" r="2.4" fill="#2f7cf0"/>'),
  // Afro: big round dark hair
  s('<circle cx="24" cy="20" r="16" fill="#2a1c14"/><circle cx="12" cy="14" r="6" fill="#3a281d"/><circle cx="24" cy="8" r="6.5" fill="#3a281d"/><circle cx="36" cy="14" r="6" fill="#3a281d"/><circle cx="17" cy="22" r="4" fill="#2a1c14"/><circle cx="31" cy="22" r="4" fill="#2a1c14"/>'),
];
