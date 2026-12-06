// Room text chat: relayed to everyone in the room, cleaned, rate limited, and the last few lines shown to a late joiner.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../server/room.js';
import { cleanChat, CHAT_MAX, CHAT_KEEP, S2C } from '../shared/protocol.js';

const mk = (id) => { const c = { id, name: `P${id}`, color: id, device: 'pc', got: [] }; c.send = (s) => c.got.push(JSON.parse(s)); return c; };
const chats = (c) => c.got.filter((m) => m.t === S2C.CHAT);

test('cleanChat trims, caps the length and strips control and direction-override characters', () => {
  assert.equal(cleanChat('  hi   there \n'), 'hi there');
  assert.equal(cleanChat('a‮b\u0007c'), 'abc');
  assert.equal(cleanChat('x'.repeat(200)).length, CHAT_MAX);
  assert.equal(cleanChat(42), ''); assert.equal(cleanChat('   '), '');
});
test('a message reaches everyone in the room, with the sender\'s name and colour', () => {
  const a = mk(1), b = mk(2), room = new Room('ABCD'); room.add(a); room.add(b);
  assert.equal(room.chat(a, { text: ' gg wp ' }, 1000), null);
  for (const c of [a, b]) assert.deepEqual(chats(c).map(({ id, name, color, text }) => ({ id, name, color, text })), [{ id: 1, name: 'P1', color: 1, text: 'gg wp' }]);
  room.chat(a, { text: '   ' }, 5000); assert.equal(chats(b).length, 1, 'empty messages are dropped');
});
test('rate limit: too-quick messages are dropped, and a burst over 5 in 10 s is refused', () => {
  const a = mk(1), b = mk(2), room = new Room('ABCD'); room.add(a); room.add(b);
  room.chat(a, { text: 'one' }, 0); room.chat(a, { text: 'too quick' }, 300);
  assert.equal(chats(b).length, 1);
  let err = null; for (let i = 1; i <= 6; i++) err = room.chat(a, { text: `m${i}` }, i * 1000) || err;
  assert.equal(chats(b).length, 5); assert.match(err, /Slow down/);
  room.chat(a, { text: 'later' }, 20000); assert.equal(chats(b).at(-1).text, 'later', 'fine again after the window');
});
test('a late joiner sees the last few messages', () => {
  const a = mk(1), room = new Room('ABCD'); room.add(a);
  for (let i = 0; i < CHAT_KEEP + 5; i++) room.chat(a, { text: `m${i}` }, i * 3000);
  const c = mk(3); room.add(c);
  const got = chats(c); assert.equal(got.length, CHAT_KEEP); assert.equal(got.at(-1).text, `m${CHAT_KEEP + 4}`);
});
