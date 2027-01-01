// Filters as conditions in SQL. Each has to mean the same as `fits` in lib/table.ts.
import { m } from './i18n.ts';
import { fold, isDate, isWhole, type Field, type Kind, type Rule, type Sort } from './table.ts';
import { DAY, fromWall } from './time.ts';

/** A text in SQL. The same rules as `quote` in ../src/pages.blood. */
export const quote = (s: string): string => `'${s.replaceAll('\\', '\\\\').replaceAll("'", "''")}'`;

/** The columns that a table of Bloodstat has itself. Everything else is a property. */
export type Own = Record<string, Kind>;
export const EVENTS: Own = { event: 'text', timestamp: 'date', distinct_id: 'text' };
export const PEOPLE: Own = { distinct_id: 'text', created_at: 'date', last_seen: 'date', events: 'number' };

/** A column in SQL. `person.` stands before the properties of a person. */
export function columnSql(id: string, own: Own): string {
  if (Object.hasOwn(own, id)) return id;
  return id.startsWith('person.') ? `person.properties[${quote(id.slice(7))}]` : `properties[${quote(id)}]`;
}

const moment = (ms: number): string => `toDateTime(${Math.floor(ms / 1000)})`;

/** Whether a column has a text in it, whoever typed it in capitals or not. ILIKE takes ı and i for two letters, and so
 *  "ışık" would not find "Işık". */
function hasSql(col: string, text: string): string {
  const part = (s: string) => quote(`%${s.replace(/[\\%_]/g, '\\$&')}%`);
  const plain = fold(text);
  return plain.includes('i') ? `replaceAll(lower(${col}), 'ı', 'i') LIKE ${part(plain)}` : `${col} ILIKE ${part(text)}`;
}

export interface Where { own: Own; zone: string; kindOf?: (id: string) => Kind }

/** One filter as a condition. What has nothing there is not what somebody looks for, so "isn't" and "doesn't contain" fit. */
export function ruleSql(r: Rule, { own, zone, kindOf }: Where): string {
  const col = columnSql(r.column, own);
  const given = r.values.filter((v) => v !== '');
  const [a = '', b = ''] = given;
  const kind = own[r.column] ?? kindOf?.(r.column) ?? 'text';
  if (r.op === 'empty') return kind === 'text' ? `(${col} IS NULL OR ${col} = '')` : `${col} IS NULL`;
  if (r.op === 'full') return kind === 'text' ? `(${col} IS NOT NULL AND ${col} != '')` : `${col} IS NOT NULL`;
  if (r.op === 'in') return `${col} IN (${given.map(quote).join(', ')})`;
  if (r.op === 'notin') return `(${col} IS NULL OR ${col} NOT IN (${given.map(quote).join(', ')}))`;
  if (r.op === 'has') return hasSql(col, a);
  if (r.op === 'hasnt') return `(${col} IS NULL OR NOT (${hasSql(col, a)}))`;
  // The rest compares moments or numbers.
  const time = Object.hasOwn(own, r.column) ? col : `toDateTime(${col})`;
  if (r.op === 'last') return `${time} >= now() - INTERVAL ${Math.max(0, Math.round(Number(a)))} DAY`;
  // A date is a whole day, from one midnight to the next on the clock of the server.
  const from = (day: string) => moment(fromWall(Date.parse(`${day}T00:00:00Z`), zone));
  const next = (day: string) => moment(fromWall(Date.parse(`${day}T00:00:00Z`) + DAY, zone));
  if (r.op === 'is' || r.op === 'isnt') {
    if (kind === 'date' && isDate(a)) return r.op === 'is' ? `(${time} >= ${from(a)} AND ${time} < ${next(a)})` : `(${col} IS NULL OR ${time} < ${from(a)} OR ${time} >= ${next(a)})`;
    return r.op === 'is' ? `${col} = ${quote(a)}` : `(${col} IS NULL OR ${col} != ${quote(a)})`;
  }
  if (isDate(a)) {
    if (r.op === 'between') { const [x, y] = a < b ? [a, b] : [b, a]; return `(${time} >= ${from(x!)} AND ${time} < ${next(y!)})`; }
    return `${time} ${r.op === 'lt' ? `< ${from(a)}` : r.op === 'lte' ? `< ${next(a)}` : r.op === 'gt' ? `>= ${next(a)}` : `>= ${from(a)}`}`;
  }
  const n = `toFloat(${col})`;
  if (r.op === 'between') return `(${n} >= ${Math.min(Number(a), Number(b))} AND ${n} <= ${Math.max(Number(a), Number(b))})`;
  return `${n} ${{ lt: '<', lte: '<=', gt: '>', gte: '>=' }[r.op]} ${Number(a)}`;
}

/** All filters as one condition, or nothing if there are none. */
export function rulesSql(rules: Rule[], any: boolean, where: Where): string {
  const parts = rules.filter(isWhole).map((r) => ruleSql(r, where));
  return parts.length > 1 ? `(${parts.join(any ? ' OR ' : ' AND ')})` : parts[0] ?? '';
}

/** The order, and `last` after it, so that rows which are the same there don't change places between two pages. */
export const sortSql = (sort: Sort[], own: Own, last: string): string =>
  ` ORDER BY ${[...sort.map((s) => `${columnSql(s.column, own)} ${s.down ? 'DESC' : 'ASC'}`), last].join(', ')}`;

/** People by a part of their name, their email or their ID. Somebody can have several IDs, and then a whole one is found too. */
export function findPeopleSql(text: string): string {
  if (!text) return '';
  return `(${['person.name', 'person.email', 'distinct_id'].map((id) => hasSql(columnSql(id, PEOPLE), text)).join(' OR ')} OR id IN (SELECT person_id FROM events WHERE distinct_id = ${quote(text)}))`;
}

/** One page of people in any order, with more of their properties. */
export const peopleSql = ({ where, sort, more, size, page }: { where: string; sort: Sort[]; more: string[]; size: number; page: number }): string =>
  `SELECT ${['id', 'distinct_id', columnSql('person.name', PEOPLE), columnSql('person.email', PEOPLE), 'events', 'toUnixTimestamp64Milli(created_at)', 'toUnixTimestamp64Milli(last_seen)', ...more.map((id) => columnSql(id, PEOPLE))].join(', ')} FROM persons${where ? ` WHERE ${where}` : ''}${sortSql(sort.length ? sort : [{ column: 'last_seen', down: true }], PEOPLE, 'id')} LIMIT ${size} OFFSET ${(page - 1) * size}`;

/** What people look for most. The other properties come in the order of the alphabet. */
const USUAL = ['event', '$pathname', '$referring_domain', 'utm_source', '$browser', '$os', '$device_type', '$timezone', 'person.name', 'person.email', 'distinct_id', 'timestamp'];
/** These are long lists of something else, where no filter makes sense. */
const ODD = ['$set', '$set_once', '$elements_chain', '$exception_list', '$ai_input', '$ai_output_choices'];
const KINDS: Record<string, Kind> = { Numeric: 'number', Boolean: 'yes', DateTime: 'date' };

/** Everything that events can be filtered by. `people`: a few people, for the properties that they have. */
export function eventFields(properties: { name: string; property_type?: string | null }[], people: { properties: Record<string, unknown> }[], titleOf: (id: string) => string, titles: { usual: string; event: string; person: string }, without: string[] = []): Field[] {
  const all = new Map<string, Field>();
  const put = (id: string, kind: Kind, group: string) => { if (!all.has(id)) all.set(id, { id, kind, title: titleOf(id), group: USUAL.includes(id) ? titles.usual : group }); };
  for (const [id, kind] of Object.entries(EVENTS)) put(id, kind, titles.usual);
  for (const p of properties) if (!ODD.includes(p.name)) put(p.name, KINDS[p.property_type ?? ''] ?? 'text', titles.event);
  for (const f of personFields(people, titleOf, titles.person)) put(f.id, f.kind, titles.person);
  const at = (f: Field) => (USUAL.includes(f.id) ? USUAL.indexOf(f.id) : USUAL.length);
  const rank = (f: Field) => (f.group === titles.usual ? 0 : f.group === titles.event ? 1 : 2);
  return [...all.values()].filter((f) => !without.includes(f.id)).sort((a, b) => rank(a) - rank(b) || at(a) - at(b) || Number(a.title.startsWith('$')) - Number(b.title.startsWith('$')) || a.title.localeCompare(b.title));
}

/** What a few people have as properties. A value of theirs says of which kind it is. */
export function personFields(people: { properties: Record<string, unknown> }[], titleOf: (id: string) => string, group?: string): Field[] {
  const kinds = new Map<string, Kind>();
  for (const p of people) {
    for (const [k, v] of Object.entries(p.properties)) {
      if (v === null || typeof v === 'object') continue;
      const kind: Kind = typeof v === 'number' ? 'number' : typeof v === 'boolean' ? 'yes' : 'text';
      // Somebody may have a text where the others have a number.
      kinds.set(`person.${k}`, kinds.has(`person.${k}`) && kinds.get(`person.${k}`) !== kind ? 'text' : kind);
    }
  }
  return [...kinds].map(([id, kind]) => ({ id, kind, title: titleOf(id), group }));
}

export const GROUPS = { usual: m('Often used'), event: m('Properties of events'), person: m('Properties of people') };
