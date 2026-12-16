// Tests for the Secret Santa rules in supabase/schema.sql.
// Run with: npm test   (uses a throwaway local database, never Supabase)
import assert from 'node:assert/strict';
import { createLocalDb, rpc, TEST_PASS } from './local-db.mjs';

const db = await createLocalDb();
const admin = (action, data = {}) => rpc(db, 'ss_admin', { p_pass: TEST_PASS, p_action: action, p_data: data });
const state = (device = null) => rpc(db, 'ss_state', { p_device: device });
const reveal = (id, device) => rpc(db, 'ss_reveal', { p_participant: id, p_device: device });
const phone = (n) => `phone-${n}-0123456789abcdef`;

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`  ok  ${name}`);
}

/** The rules from the brief, checked against the admin list. */
function assertValidDraw(list) {
  const names = list.map((p) => p.name);
  const recipients = list.map((p) => p.gives_to);
  for (const p of list) {
    assert.ok(p.gives_to, `${p.name} has no recipient`);
    assert.notEqual(p.gives_to, p.name, `${p.name} got themselves`);
  }
  assert.equal(new Set(recipients).size, list.length, 'a recipient was assigned twice');
  assert.deepEqual([...recipients].sort(), [...names].sort(), 'someone receives no gift');
}

await test('wrong passcode is refused', async () => {
  const r = await rpc(db, 'ss_admin', { p_pass: 'nope', p_action: 'list', p_data: {} });
  assert.deepEqual(r, { ok: false, code: 'unauthorized' });
});

await test('add names: trims, skips blanks and duplicates', async () => {
  const r = await admin('add', { names: ['Nabin', ' Kanchan ', '', 'nabin', 'Khusbu'] });
  assert.equal(r.ok, true);
  assert.deepEqual(r.participants.map((p) => p.name), ['Kanchan', 'Khusbu', 'Nabin']);
});

await test('rename and remove before the draw', async () => {
  let r = await admin('add', { names: ['Abirl', 'Temp'] });
  const typo = r.participants.find((p) => p.name === 'Abirl');
  const temp = r.participants.find((p) => p.name === 'Temp');
  r = await admin('rename', { id: typo.id, name: 'Abiral' });
  assert.ok(r.participants.some((p) => p.name === 'Abiral'));
  r = await admin('rename', { id: typo.id, name: 'NABIN' });
  assert.equal(r.code, 'duplicate');
  r = await admin('remove', { id: temp.id });
  assert.equal(r.participants.length, 4);
});

await test('visitors see names only, and cannot reveal before the draw', async () => {
  const s = await state(phone(1));
  assert.equal(s.drawn, false);
  assert.equal(s.me, null);
  assert.deepEqual(Object.keys(s.participants[0]).sort(), ['id', 'name', 'opened']);
  const r = await reveal(s.participants[0].id, phone(1));
  assert.deepEqual(r, { ok: false, code: 'not_drawn' });
});

await test('draw needs at least 3 people', async () => {
  const list = (await admin('list')).participants;
  for (const p of list.slice(2)) await admin('remove', { id: p.id });
  assert.equal((await admin('draw')).code, 'too_few');
  await admin('add', { names: ['Nabin', 'Kanchan', 'Khusbu', 'Abiral', 'Paru'] });
});

let drawn;
await test('draw: nobody gets themselves, everyone gives once and receives once', async () => {
  const r = await admin('draw');
  assert.equal(r.ok, true);
  assert.ok(r.drawn_at);
  assert.equal(r.participants.length, 5);
  assertValidDraw(r.participants);
  drawn = r.participants;
});

await test('draw happens only once and never changes on its own', async () => {
  assert.equal((await admin('draw')).code, 'already_drawn');
  const again = (await admin('list')).participants;
  assert.deepEqual(again.map((p) => [p.name, p.gives_to]), drawn.map((p) => [p.name, p.gives_to]));
});

await test('names cannot be added or removed after the draw', async () => {
  assert.equal((await admin('add', { names: ['Late'] })).code, 'locked');
  assert.equal((await admin('remove', { id: drawn[0].id })).code, 'locked');
});

await test('reveal: right person, and the same answer on every revisit', async () => {
  const me = drawn.find((p) => p.name === 'Khusbu');
  const r1 = await reveal(me.id, phone(1));
  assert.deepEqual(r1, { ok: true, name: 'Khusbu', recipient: me.gives_to });
  const r2 = await reveal(me.id, phone(1));
  assert.deepEqual(r2, r1);
  const s = await state(phone(1));
  assert.deepEqual(s.me, { id: me.id, name: 'Khusbu', recipient: me.gives_to });
});

await test('another phone cannot open a name that is already opened', async () => {
  const me = drawn.find((p) => p.name === 'Khusbu');
  const r = await reveal(me.id, phone(2));
  assert.deepEqual(r, { ok: false, code: 'taken', name: 'Khusbu' });
  assert.equal((await state(phone(2))).me, null);
});

await test('one phone cannot open a second name', async () => {
  const other = drawn.find((p) => p.name === 'Paru');
  const r = await reveal(other.id, phone(1));
  assert.deepEqual(r, { ok: false, code: 'device_used', name: 'Khusbu' });
  const list = (await admin('list')).participants;
  assert.equal(list.find((p) => p.name === 'Paru').revealed_at, null);
});

await test('admin sees who has revealed and who has not', async () => {
  const list = (await admin('list')).participants;
  const revealed = list.filter((p) => p.revealed_at).map((p) => p.name);
  assert.deepEqual(revealed, ['Khusbu']);
});

await test('unlock lets a person open on a new phone with the same person', async () => {
  const me = drawn.find((p) => p.name === 'Khusbu');
  await admin('unlock', { id: me.id });
  const r = await reveal(me.id, phone(3));
  assert.deepEqual(r, { ok: true, name: 'Khusbu', recipient: me.gives_to });
  const list = (await admin('list')).participants;
  assert.ok(list.find((p) => p.name === 'Khusbu').revealed_at, 'still counted as revealed');
});

await test('rename after the draw keeps every assignment', async () => {
  const paru = drawn.find((p) => p.name === 'Paru');
  const r = await admin('rename', { id: paru.id, name: 'Paru Didi' });
  assertValidDraw(r.participants);
  await admin('rename', { id: paru.id, name: 'Paru' });
});

await test('reset clears the game and allows a fresh draw', async () => {
  let r = await admin('reset');
  assert.equal(r.drawn_at, null);
  assert.ok(r.participants.every((p) => !p.gives_to && !p.revealed_at && !p.locked));
  assert.equal((await state(phone(3))).me, null);
  r = await admin('draw');
  assertValidDraw(r.participants);
});

await test('1,000 draws across group sizes 3 to 30 are all valid', async () => {
  await admin('reset');
  for (const p of (await admin('list')).participants) await admin('remove', { id: p.id });
  let size = 0;
  let runs = 0;
  for (const target of [3, 4, 5, 8, 13, 20, 30]) {
    const names = [];
    while (size < target) names.push(`Person ${++size}`);
    await admin('add', { names });
    const perSize = target <= 5 ? 250 : 70;
    for (let i = 0; i < perSize; i += 1) {
      const r = await admin('draw');
      assert.equal(r.participants.length, target);
      assertValidDraw(r.participants);
      await admin('reset');
      runs += 1;
    }
  }
  assert.ok(runs >= 1000);
});

await test('the draw is random: with 4 people every possible circle shows up evenly', async () => {
  for (const p of (await admin('list')).participants) await admin('remove', { id: p.id });
  await admin('add', { names: ['A', 'B', 'C', 'D'] });
  const seen = new Map();
  const total = 1800;
  for (let i = 0; i < total; i += 1) {
    const r = await admin('draw');
    const key = r.participants.map((p) => `${p.name}>${p.gives_to}`).join(' ');
    seen.set(key, (seen.get(key) ?? 0) + 1);
    await admin('reset');
  }
  assert.equal(seen.size, 6, '4 people can form exactly 6 different circles');
  for (const count of seen.values()) {
    assert.ok(count > 230 && count < 370, `uneven draw: ${[...seen.values()]}`); // expected 300 each
  }
});

await test('the public website key cannot read the tables directly', async () => {
  await db.exec('set role anon');
  try {
    await assert.rejects(db.query('select * from ss_participants'), /permission denied/);
    await assert.rejects(db.query('select * from ss_event'), /permission denied/);
    await assert.rejects(db.query("update ss_participants set name = 'x'"), /permission denied/);
    const s = await db.query('select public.ss_state(null) as r');
    assert.equal(s.rows[0].r.drawn, false);
  } finally {
    await db.exec('reset role');
  }
});

console.log(`\n${passed} tests passed`);
await db.close();
