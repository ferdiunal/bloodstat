import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isName, loginLink, newId, wrongId } from '../lib/tenants.ts';

test('a new id is a good one, and different each time', () => {
  const ids = Array.from({ length: 1000 }, () => newId());
  assert.equal(new Set(ids).size, 1000);
  for (const id of [...ids, newId(() => 0), newId(() => 0.9999999)]) {
    assert.match(id, /^panel-[a-z2-9]{10}$/);
    assert.equal(wrongId(id, []), null);
  }
});

test('an id is checked like on the server', () => {
  for (const id of ['', '42', 'Shop.tr:1_a@b-c', 'x'.repeat(64)]) assert.equal(wrongId(id, ['43']), null, id);
  for (const id of ['a b', 'ş', 'a/b', 'x'.repeat(65), 'a\n']) assert.match(wrongId(id, [])!, /64/, id);
  assert.match(wrongId('42', ['41', '42'])!, /kimli/);
});

test('a name has something in it', () => {
  for (const name of ['Ayşe Butik', ' x ', 'x'.repeat(200)]) assert.ok(isName(name));
  for (const name of ['', '  ', 'x'.repeat(201), 'a\nb']) assert.ok(!isName(name));
});

test('a login link leads to the panel', () => {
  assert.equal(loginLink('https://stats.example.com', 'key_a&b'), 'https://stats.example.com/login?key=key_a%26b&next=/panel');
});
