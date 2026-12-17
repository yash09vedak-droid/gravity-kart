// v1.67.0: the Garage. Karts bought with coins earned by racing and missions (never real money, nothing random).
// Looks only: every kart drives exactly the same, so races stay fair. Models: client/public/models/kart-<id>.glb (art/gk_karts.py);
// the toy kart (kart.glb) is free and the default.
export const KARTS = [
  { id: 'toy', name: 'Toy Kart', price: 0, tag: 'The original' },
  { id: 'cruiser', name: 'Classic Cruiser', price: 500, tag: 'Retro roadster' },
  { id: 'trailblazer', name: 'Trailblazer', price: 800, tag: 'Dune buggy' },
  { id: 'striker', name: 'Striker GT', price: 1200, tag: 'Sports racer' },
  { id: 'rhino', name: 'Jungle Rhino', price: 1500, tag: 'Off-road beast' },
  { id: 'comet', name: 'Comet X', price: 2000, tag: 'Neon future' },
];
export const KART_IDS = KARTS.map((k) => k.id);
export const DEFAULT_KART = 'toy';
export const kartById = (id) => KARTS.find((k) => k.id === id) || null;
export const cleanKart = (id) => (typeof id === 'string' && KART_IDS.includes(id) ? id : DEFAULT_KART);
// shop items are 'kart:<id>' (later: parts, paint, helmets)
export function shopItem(item) {
  if (typeof item !== 'string') return null;
  if (item.startsWith('kart:')) { const k = kartById(item.slice(5)); return k ? { slot: 'kart', id: k.id, price: k.price, name: k.name } : null; }
  return null;
}
// Bots drive karts from the whole catalogue (the shop window), picked from their name so every player in a room sees the same.
export function botKart(name) {
  let h = 7; for (const ch of String(name || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return KART_IDS[h % KART_IDS.length];
}
