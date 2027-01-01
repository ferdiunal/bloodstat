import assert from 'node:assert/strict';
import test from 'node:test';
import { setLanguage } from '../lib/i18n.ts';
import { askWith, filtersIn, isAskable } from '../lib/insights.ts';
import { filterParams, fits, fold, isWhole, newRule, pageOf, readNumber, readQuery, readRule, readSort, say, turnSort, valuesIn, withOp, writeRule, writeSort, type Column, type Kind, type Op, type Query, type Rule } from '../lib/table.ts';
import { columnSql, EVENTS, eventFields, findPeopleSql, PEOPLE, peopleSql, personFields, ruleSql, rulesSql } from '../lib/where.ts';

const now = Date.parse('2027-01-01T06:40:00Z');
const clock = { zone: 'UTC', now };
const rule = (column: string, op: Op, ...values: string[]): Rule => ({ column, op, values });

test('a filter goes into an address and comes back', () => {
  for (const r of [rule('$browser', 'in', 'Chrome', 'Safari'), rule('a~b', 'is', '~!~', ''), rule('x', 'empty'), rule('title', 'has', 'ğüşıöç & 100% + #1')]) assert.deepEqual(readRule(writeRule(r)), r);
  assert.equal(writeRule(rule('$browser', 'in', 'Chrome')), '$browser~in~Chrome');
  assert.equal(readRule('x~destroy~1'), null);
  assert.equal(readRule(''), null);
  assert.deepEqual(readSort(writeSort({ column: 'n', down: true })), { column: 'n', down: true });
});

test('an address with nonsense is a table without it', () => {
  const read = (given: Record<string, string>, f: string[] = []) => readQuery((name) => given[name] ?? '', (name) => (name === 'f' ? f : []), 25);
  assert.deepEqual(read({ page: '-3', size: '7000' }, ['bad']), { rules: [], any: false, sort: [], page: 1, size: 25, find: '' });
  assert.deepEqual([read({ page: '4', size: '50' }).page, read({ size: '50' }).size], [4, 50]);
  assert.deepEqual(filterParams([rule('a', 'is', '1')], true), { f: ['a~is~1'], join: undefined });
  assert.deepEqual(filterParams([], false), { f: undefined, join: undefined });
});

test('a filter that isn\'t finished waits', () => {
  assert.deepEqual([rule('a', 'in'), rule('a', 'is', ''), rule('a', 'between', '1', ''), rule('a', 'gt', 'x'), rule('a', 'last', '2026-01-01'), rule('a', 'between', '2026-01-01', '5')].map(isWhole), Array(6).fill(false));
  assert.deepEqual([rule('a', 'empty'), rule('a', 'in', 'x'), rule('a', 'between', '1', '2'), rule('a', 'lt', '2026-01-01'), rule('a', 'last', '7')].map(isWhole), Array(5).fill(true));
  assert.equal(rulesSql([rule('a', 'in')], false, { own: {}, zone: 'UTC' }), '');
  assert.equal(readNumber(' 3,5 '), '3.5');
});

test('another question keeps the values that fit', () => {
  assert.deepEqual(withOp(rule('a', 'in', 'x', 'y'), 'is').values, ['x']);
  assert.deepEqual(withOp(rule('a', 'in', 'x', 'y'), 'notin').values, ['x', 'y']);
  assert.deepEqual(withOp(rule('a', 'last', '7'), 'lt').values, []);
  assert.deepEqual(withOp(rule('a', 'gt', '7'), 'empty').values, []);
  assert.deepEqual(newRule({ id: 'n', title: 'N', kind: 'number' }), rule('n', 'gte'));
});

test('what fits in the browser', () => {
  const yes = (r: Rule, kind: Kind, value: unknown) => assert.equal(fits(r, kind, value, clock), true, writeRule(r));
  const no = (r: Rule, kind: Kind, value: unknown) => assert.equal(fits(r, kind, value, clock), false, writeRule(r));
  yes(rule('a', 'has', 'ISTANBUL'), 'text', 'İstanbul'); yes(rule('a', 'has', 'ışık'), 'text', 'IŞIK'); no(rule('a', 'has', 'x'), 'text', null);
  yes(rule('a', 'in', 'x', 'y'), 'text', 'y'); no(rule('a', 'notin', 'x', 'y'), 'text', 'y');
  // Who has nothing there isn't x, and doesn't contain it.
  for (const op of ['isnt', 'notin', 'hasnt'] as const) { yes(rule('a', op, 'x'), 'text', null); yes(rule('a', op, 'x'), 'text', 'b'); no(rule('a', op, 'x'), 'text', 'x'); }
  yes(rule('a', 'empty'), 'text', ''); no(rule('a', 'full'), 'text', ''); yes(rule('a', 'full'), 'number', 0);
  yes(rule('a', 'gte', '9'), 'number', 10); no(rule('a', 'lt', '9'), 'number', 10); yes(rule('a', 'between', '10', '1'), 'number', 10);
  yes(rule('a', 'is', 'true'), 'yes', true); no(rule('a', 'is', 'false'), 'yes', true);
  yes(rule('a', 'last', '7'), 'date', '2026-12-26T00:00:00Z'); no(rule('a', 'last', '7'), 'date', '2026-12-24T00:00:00Z');
  // A day is one on the clock of the server.
  yes(rule('a', 'is', '2027-01-01'), 'date', now); no(rule('a', 'is', '2027-01-02'), 'date', now);
  assert.equal(fits(rule('a', 'is', '2026-12-31'), 'date', now, { zone: 'America/Los_Angeles', now }), true);
  no(rule('a', 'gt', '2027-01-01'), 'date', now); yes(rule('a', 'lte', '2027-01-01'), 'date', now); yes(rule('a', 'between', '2027-01-03', '2026-12-30'), 'date', now);
  assert.equal(fold('İıI'), 'iii');
});

interface Cat { name: string; lives: number | null; born: string }
const cats: Cat[] = [{ name: 'Minnoş', lives: 9, born: '2026-12-31T12:00:00Z' }, { name: 'Duman', lives: null, born: '2020-01-01T00:00:00Z' }, { name: 'Pamuk', lives: 3, born: '2026-01-01T00:00:00Z' }, { name: 'duman', lives: 9, born: '2024-01-01T00:00:00Z' }];
const columns: Column<Cat>[] = [{ id: 'name', title: 'Name', kind: 'text', value: (c) => c.name }, { id: 'lives', title: 'Lives', kind: 'number', value: (c) => c.lives }, { id: 'born', title: 'Born', kind: 'date', value: (c) => c.born }];
const query: Query = { rules: [], any: false, sort: [], page: 1, size: 25, find: '' };
const names = (q: Partial<Query>) => pageOf(cats, columns, { ...query, ...q }, clock).rows.map((c) => c.name);

test('rows in the browser: filtered, searched, sorted and in pages', () => {
  assert.deepEqual(names({}), ['Minnoş', 'Duman', 'Pamuk', 'duman']);
  assert.deepEqual(names({ find: 'DUMAN' }), ['Duman', 'duman']);
  assert.deepEqual(names({ rules: [rule('lives', 'gte', '5'), rule('name', 'has', 'du')] }), ['duman']);
  assert.deepEqual(names({ rules: [rule('lives', 'gte', '5'), rule('name', 'has', 'du')], any: true }), ['Minnoş', 'Duman', 'duman']);
  assert.deepEqual(names({ rules: [rule('lives', 'gte', '')] }).length, 4);
  // Duman has no number, and so it is the last one both ways.
  assert.deepEqual(names({ sort: [{ column: 'lives', down: true }, { column: 'born', down: false }] }), ['duman', 'Minnoş', 'Pamuk', 'Duman']);
  assert.deepEqual(names({ sort: [{ column: 'lives', down: false }] }), ['Pamuk', 'Minnoş', 'duman', 'Duman']);
  const last = pageOf(cats, columns, { ...query, size: 3, page: 9 }, clock);
  assert.deepEqual([last.page, last.total, last.rows.length], [2, 4, 1]);
  assert.deepEqual(valuesIn(cats, columns[1]!), [{ value: '9', n: 2 }, { value: '3', n: 1 }]);
});

test('a press on a column: one way, the other way, and back', () => {
  const a = turnSort([], 'n', true);
  assert.deepEqual(a, [{ column: 'n', down: true }]);
  const b = turnSort(a, 'n', true);
  assert.deepEqual(b, [{ column: 'n', down: false }]);
  assert.deepEqual(turnSort(b, 'n', true), []);
  assert.deepEqual(turnSort(a, 'x', false), [{ column: 'x', down: false }]);
  assert.deepEqual(turnSort(a, 'x', false, true).map((s) => s.column), ['n', 'x']);
});

test('filters in SQL', () => {
  const where = { own: EVENTS, zone: 'Europe/Istanbul' };
  assert.equal(columnSql('event', EVENTS), 'event');
  assert.equal(columnSql("it's", EVENTS), "properties['it''s']");
  assert.equal(columnSql('person.email', EVENTS), "person.properties['email']");
  assert.equal(columnSql('constructor', EVENTS), "properties['constructor']");
  assert.equal(ruleSql(rule('event', 'in', "a'b", 'c'), where), "event IN ('a''b', 'c')");
  assert.equal(ruleSql(rule('$os', 'isnt', 'iOS'), where), "(properties['$os'] IS NULL OR properties['$os'] != 'iOS')");
  assert.equal(ruleSql(rule('$os', 'has', '50%_\\'), where), "properties['$os'] ILIKE '%50\\\\%\\\\_\\\\\\\\%'");
  assert.equal(ruleSql(rule('name', 'has', 'IŞIK'), where), "replaceAll(lower(properties['name']), 'ı', 'i') LIKE '%işik%'");
  assert.equal(ruleSql(rule('name', 'hasnt', 'o'), where), "(properties['name'] IS NULL OR NOT (properties['name'] ILIKE '%o%'))");
  assert.equal(ruleSql(rule('n', 'between', '9', '-2'), where), "(toFloat(properties['n']) >= -2 AND toFloat(properties['n']) <= 9)");
  assert.equal(ruleSql(rule('events', 'gte', '10'), { own: PEOPLE, zone: 'UTC' }), 'toFloat(events) >= 10');
  const midnight = Date.parse('2026-12-31T21:00:00Z') / 1000;
  assert.equal(ruleSql(rule('timestamp', 'is', '2027-01-01'), where), `(timestamp >= toDateTime(${midnight}) AND timestamp < toDateTime(${midnight + 86_400}))`);
  assert.equal(ruleSql(rule('timestamp', 'gt', '2027-01-01'), where), `timestamp >= toDateTime(${midnight + 86_400})`);
  assert.equal(ruleSql(rule('seen', 'last', '7'), where), "toDateTime(properties['seen']) >= now() - INTERVAL 7 DAY");
  const two = [rule('a', 'is', '1'), rule('b', 'is', '2')];
  assert.equal(rulesSql(two, false, where), "(properties['a'] = '1' AND properties['b'] = '2')");
  assert.equal(rulesSql(two, true, where), "(properties['a'] = '1' OR properties['b'] = '2')");
});

test('people in SQL', () => {
  assert.equal(findPeopleSql(''), '');
  assert.match(findPeopleSql("o'b"), /ILIKE '%o''b%'.* OR id IN \(SELECT person_id FROM events WHERE distinct_id = 'o''b'\)\)$/);
  assert.match(peopleSql({ where: '', sort: [], more: ['person.plan'], size: 10, page: 2 }), /person\.properties\['plan'\] FROM persons ORDER BY last_seen DESC, id LIMIT 10 OFFSET 10$/);
});

test('what there is to filter by', () => {
  const people = [{ properties: { plan: 'pro', age: 4, tags: [1] } }, { properties: { age: 'four', vip: true } }];
  assert.deepEqual(personFields(people, (id) => id).map((f) => [f.id, f.kind]), [['person.plan', 'text'], ['person.age', 'text'], ['person.vip', 'yes']]);
  const fields = eventFields([{ name: 'zoo' }, { name: 'amount', property_type: 'Numeric' }, { name: '$browser', property_type: 'String' }, { name: '$exception_list' }], people, (id) => id, { usual: 'u', event: 'e', person: 'p' }, ['distinct_id']);
  assert.deepEqual(fields.map((f) => f.id), ['event', '$browser', 'timestamp', 'amount', 'zoo', 'person.age', 'person.plan', 'person.vip']);
  assert.equal(fields[3]!.kind, 'number');
});

test('filters as a part of a question, and back', () => {
  const rules = [rule('$browser', 'in', 'Chrome', 'Safari'), rule('person.email', 'has', '@x'), rule('amount', 'gte', '5'), rule('$os', 'empty'), rule('seen', 'last', '7')];
  const asked = askWith(rules, true);
  assert.deepEqual(asked.properties?.values[1], { key: 'email', type: 'person', operator: 'icontains', value: '@x' });
  assert.deepEqual(filtersIn(asked.properties), { rules, any: true });
  assert.deepEqual(askWith([rule('event', 'is', 'x')], false), {});
  assert.equal(isAskable(rule('distinct_id', 'is', 'x')), false);
  assert.equal(filtersIn({ type: 'AND', values: [{ key: 'id', type: 'cohort', value: 1, operator: 'exclude' }] }), null);
  assert.deepEqual(askWith([rule('seen', 'is', '2026-12-31')], false, () => 'date').properties?.values[0], { type: 'AND', values: [{ key: 'seen', type: 'event', operator: 'is_date_after', value: '2026-12-31' }, { key: 'seen', type: 'event', operator: 'is_date_before', value: '2027-01-01' }] });
});

test('a filter in words', () => {
  const browser = { id: '$browser', title: 'Browser', kind: 'text' as const };
  const amount = { id: 'amount', title: 'Amount', kind: 'number' as const };
  setLanguage('en');
  assert.equal(say(rule('$browser', 'in', 'a', 'b', 'c', 'd'), browser), 'Browser: a, b, c and 1 more');
  assert.equal(say(rule('amount', 'gte', '1000'), amount), 'Amount is at least 1,000');
  assert.equal(say(rule('amount', 'empty'), amount), 'Amount is empty');
  setLanguage('tr');
  assert.equal(say(rule('amount', 'gte', '1000'), { ...amount, title: 'Tutar' }), 'Tutar en az: 1.000');
  assert.equal(say(rule('amount', 'between', '1', '2'), { ...amount, title: 'Tutar' }), 'Tutar: 1 – 2');
  assert.equal(say(rule('x', 'last', '7'), { id: 'x', title: 'Zaman', kind: 'date' }), 'Zaman: son 7 gün');
});
