import assert from 'node:assert/strict';
import test from 'node:test';
import { sourceLink } from '../lib/source.ts';

const AT = 'https://example.com/app/blob/{version}/{file}#L{line}';

test('a source becomes a link to its own version', () => {
  assert.equal(sourceLink(AT, 'src/orders/list.rs:42', '1f2e3d4c'), 'https://example.com/app/blob/1f2e3d4c/src/orders/list.rs#L42');
  assert.equal(sourceLink('https://example.com/{file}', 'main.go:7', null), 'https://example.com/main.go');
});

test('what is not a place in a file is no link', () => {
  for (const odd of ['../secrets:1', 'src/../../x:1', './x:1', 'src/a b.rs:1', 'javascript:1/x', 'src/a.rs', 'src/a.rs:x', '/etc/passwd:1', 'src/a.rs#x:1', 'a?b:1']) assert.equal(sourceLink(AT, odd, 'v1'), null, odd);
});

test('without a setting, a source or a version that it needs there is nothing to open', () => {
  assert.equal(sourceLink(null, 'src/a.rs:1', 'v1'), null);
  assert.equal(sourceLink(AT, null, 'v1'), null);
  assert.equal(sourceLink(AT, 'src/a.rs:1', null), null);
  assert.equal(sourceLink(AT, 'src/a.rs:1', '../x'), null);
  assert.equal(sourceLink(AT, 'src/a.rs:1', '..'), null);
});
