// Filters, order and pages of a table, and how they stand in the address of a page so that a link keeps them. What the
// filters can do is what the advanced filters of tablecn (https://github.com/sadmann7/tablecn) can do.
import { dateName, dayName, keyName, pretty, show, valueName } from './format.ts';
import { m, t } from './i18n.ts';
import { toWall } from './time.ts';

/** What kind of thing a column has. `choice` is one of a few, and `yes` is yes or no. */
export type Kind = 'text' | 'number' | 'date' | 'choice' | 'yes';

export type Op = 'in' | 'notin' | 'is' | 'isnt' | 'has' | 'hasnt' | 'lt' | 'lte' | 'gt' | 'gte' | 'between' | 'last' | 'empty' | 'full';

/** One filter. Dates are written as 2026-12-31, and numbers with a point. */
export interface Rule { column: string; op: Op; values: string[] }

export interface Sort { column: string; down: boolean }

/** Something to filter by. */
export interface Field {
  id: string; title: string; kind: Kind;
  /** All there is to choose from. Without them the values that came in so far are offered. */
  options?: { id: string; label: string }[];
  /** The heading above it in a long list of fields. */
  group?: string;
  /** What a new filter on it asks first. */
  first?: Op;
}

export const OPS: Record<Kind, Op[]> = {
  text: ['in', 'notin', 'has', 'hasnt', 'is', 'isnt', 'empty', 'full'],
  choice: ['in', 'notin'],
  number: ['is', 'isnt', 'gt', 'gte', 'lt', 'lte', 'between', 'empty', 'full'],
  date: ['last', 'is', 'isnt', 'lt', 'lte', 'gt', 'gte', 'between', 'empty', 'full'],
  yes: ['is', 'isnt'],
};

const NAMES: Record<Op, string> = {
  in: m('is one of'), notin: m('is none of'), is: m('is'), isnt: m("isn't"), has: m('contains'), hasnt: m("doesn't contain"),
  lt: m('is less than'), lte: m('is at most'), gt: m('is more than'), gte: m('is at least'), between: m('is between'),
  last: m('in the last … days'), empty: m('is empty'), full: m("isn't empty"),
};
const DATE_NAMES: Partial<Record<Op, string>> = {
  is: m('is on'), isnt: m("isn't on"), lt: m('is before'), lte: m('is until'), gt: m('is after'), gte: m('is since'),
};

export const opName = (kind: Kind, op: Op): string => t((kind === 'date' ? DATE_NAMES[op] : undefined) ?? NAMES[op]);

/** What the values of a filter look like, and so what somebody types them into. */
export type Shape = 'none' | 'one' | 'many' | 'pair' | 'days';
export function shapeOf(op: Op): Shape {
  if (op === 'empty' || op === 'full') return 'none';
  if (op === 'in' || op === 'notin') return 'many';
  return op === 'between' ? 'pair' : op === 'last' ? 'days' : 'one';
}

const ORDER: Op[] = ['lt', 'lte', 'gt', 'gte', 'between', 'last'];

const DATE = /^\d{4}-\d\d-\d\d$/;
export const isDate = (text: string): boolean => DATE.test(text) && !Number.isNaN(Date.parse(`${text}T00:00:00Z`));
const isNumber = (text: string): boolean => text.trim() !== '' && Number.isFinite(Number(text));

/** What somebody typed as a number, with the comma that many languages have in place of the point. */
export const readNumber = (text: string): string => text.trim().replace(',', '.');

/** Whether a filter says enough to be asked. Until then it waits, and leaves everything in. */
export function isWhole(r: Rule): boolean {
  const given = r.values.filter((v) => v !== '');
  const shape = shapeOf(r.op);
  if (shape === 'none') return true;
  if (given.length < (shape === 'pair' ? 2 : 1)) return false;
  return !ORDER.includes(r.op) || given.every(isNumber) || (r.op !== 'last' && given.every(isDate));
}

export const newRule = (f: Field): Rule => ({ column: f.id, op: f.first ?? (f.kind === 'number' ? 'gte' : OPS[f.kind][0]!), values: f.kind === 'yes' ? ['true'] : [] });

/** The same filter with another question, and as much of its values as fit. */
export function withOp(r: Rule, op: Op): Rule {
  const from = shapeOf(r.op);
  const to = shapeOf(op);
  if (to === 'none') return { ...r, op, values: [] };
  if ((from === 'days') !== (to === 'days')) return { ...r, op, values: [] };
  return { ...r, op, values: to === 'many' ? r.values : r.values.slice(0, to === 'pair' ? 2 : 1) };
}

// In an address `~` stands between the parts, because browsers leave it as it is. `!` goes before a `~` that is a part of
// the text.
const wrap = (s: string): string => s.replace(/[!~]/g, '!$&');

function split(text: string): string[] {
  const parts = [''];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '!' && i + 1 < text.length) parts[parts.length - 1] += text[++i]!;
    else if (text[i] === '~') parts.push('');
    else parts[parts.length - 1] += text[i]!;
  }
  return parts;
}

export const writeRule = (r: Rule): string => [r.column, r.op, ...r.values].map(wrap).join('~');

export function readRule(text: string): Rule | null {
  const [column, op, ...values] = split(text);
  return column && op && op in NAMES ? { column, op: op as Op, values } : null;
}

export const writeSort = (s: Sort): string => `${s.down ? '-' : ''}${s.column}`;
export const readSort = (text: string): Sort => (text.startsWith('-') ? { column: text.slice(1), down: true } : { column: text, down: false });

export const SIZES = [10, 25, 50, 100];

export interface Query { rules: Rule[]; /** One filter is enough, and not all of them have to fit. */ any: boolean; sort: Sort[]; page: number; size: number; find: string }

export function readQuery(one: (name: string) => string, many: (name: string) => string[], size = 25): Query {
  const page = Number(one('page'));
  return {
    rules: many('f').map(readRule).filter((r) => r !== null), any: one('join') === 'or', sort: many('sort').map(readSort), find: one('q'),
    page: Number.isInteger(page) && page > 0 ? page : 1, size: SIZES.find((s) => String(s) === one('size')) ?? size,
  };
}

export type Params = Record<string, string | string[] | undefined>;

export const filterParams = (rules: Rule[], any: boolean): Params => ({ f: rules.length ? rules.map(writeRule) : undefined, join: any && rules.length > 1 ? 'or' : undefined });

// What is in the browser already is filtered there, in the same way as Bloodstat does it in lib/where.ts.

/** For searching: ı, İ and I are all an i, whoever types them. */
export const fold = (s: string): string => s.replace(/[İIı]/g, 'i').toLowerCase();

/** The day on a clock in `zone`. */
const dayOf = (ms: number, zone: string): string => new Date(toWall(ms, zone)).toISOString().slice(0, 10);

const momentOf = (value: unknown): number => (typeof value === 'number' ? value : Date.parse(String(value)));

export interface Clock { zone: string; now: number }

export function fits(r: Rule, kind: Kind, value: unknown, { zone, now }: Clock): boolean {
  const none = value === null || value === undefined || value === '';
  const [a = '', b = ''] = r.values;
  switch (r.op) {
    case 'empty': return none;
    case 'full': return !none;
    case 'isnt': return none || !fits({ ...r, op: 'is' }, kind, value, { zone, now });
    case 'notin': return none || !fits({ ...r, op: 'in' }, kind, value, { zone, now });
    case 'hasnt': return none || !fits({ ...r, op: 'has' }, kind, value, { zone, now });
    default: if (none) return false;
  }
  if (r.op === 'in') return r.values.includes(String(value));
  if (r.op === 'has') return fold(String(value)).includes(fold(a));
  if (r.op === 'last') return momentOf(value) >= now - Number(a) * 86_400_000;
  if (kind === 'text' || kind === 'choice' || kind === 'yes') return String(value) === a;
  const x = kind === 'date' ? dayOf(momentOf(value), zone) : Number(value);
  const of = (v: string) => (kind === 'date' ? v : Number(v));
  if (r.op === 'is') return x === of(a);
  if (r.op === 'between') return x >= (of(a) < of(b) ? of(a) : of(b)) && x <= (of(a) < of(b) ? of(b) : of(a));
  return r.op === 'lt' ? x < of(a) : r.op === 'lte' ? x <= of(a) : r.op === 'gt' ? x > of(a) : x >= of(a);
}

function compare(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'boolean' || typeof b === 'boolean') return Number(a) - Number(b);
  return String(a).localeCompare(String(b), undefined, { numeric: true });
}

/** A field of something that is in the browser already. */
export interface Column<R> extends Field { value?: (row: R) => unknown }

/** The rows that fit, in order, and the page of them that is shown. */
export function pageOf<R>(rows: readonly R[], columns: readonly Column<R>[], q: Query, clock: Clock): { rows: R[]; total: number; page: number } {
  const of = new Map(columns.map((c) => [c.id, c]));
  const rules = q.rules.filter((r) => isWhole(r) && of.get(r.column)?.value);
  const texts = columns.filter((c) => c.value && c.kind === 'text');
  const find = fold(q.find.trim());
  const left = rows.filter((row) => {
    if (find && !texts.some((c) => fold(String(c.value!(row) ?? '')).includes(find))) return false;
    if (!rules.length) return true;
    const one = (r: Rule) => fits(r, of.get(r.column)!.kind, of.get(r.column)!.value!(row), clock);
    return q.any ? rules.some(one) : rules.every(one);
  });
  const order = q.sort.filter((s) => of.get(s.column)?.value);
  if (order.length) {
    left.sort((x, y) => {
      for (const s of order) {
        const value = of.get(s.column)!.value!;
        const [a, b] = [value(x), value(y)];
        const [noA, noB] = [a === null || a === undefined || a === '', b === null || b === undefined || b === ''];
        // What has nothing there comes last, whichever way the order goes.
        if (noA || noB) { if (noA && noB) continue; return noA ? 1 : -1; }
        const d = compare(a, b);
        if (d) return s.down ? -d : d;
      }
      return 0;
    });
  }
  const page = Math.min(q.page, pagesOf(left.length, q.size));
  return { rows: left.slice((page - 1) * q.size, page * q.size), total: left.length, page };
}

export const pagesOf = (total: number, size: number): number => Math.max(1, Math.ceil(total / size));

/** What is there to choose from in a column, the most frequent first. */
export function valuesIn<R>(rows: readonly R[], column: Column<R>): { value: string; n: number }[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const v = column.value?.(row);
    if (v !== null && v !== undefined && v !== '') counts.set(String(v), (counts.get(String(v)) ?? 0) + 1);
  }
  return [...counts].map(([value, n]) => ({ value, n })).sort((a, b) => b.n - a.n || a.value.localeCompare(b.value));
}

/** A press on a column: first one way, then the other, then not at all. `add` keeps the other columns. */
export function turnSort(all: Sort[], column: string, downFirst: boolean, add = false): Sort[] {
  const was = all.find((s) => s.column === column);
  const next = !was ? { column, down: downFirst } : was.down === downFirst ? { column, down: !downFirst } : null;
  if (!add) return next ? [next] : [];
  return was ? all.flatMap((s) => (s === was ? (next ? [next] : []) : [s])) : [...all, next!];
}

/** One value of a field the way people read it. */
export function choiceName(f: Field, value: string): string {
  const known = f.options?.find((o) => o.id === value)?.label;
  if (known !== undefined) return known;
  if (f.kind === 'yes') return value === 'true' ? t('Yes') : t('No');
  if (isDate(value) && f.kind === 'date') {
    const wall = Date.parse(`${value}T00:00:00Z`);
    return new Date(wall).getUTCFullYear() === new Date().getUTCFullYear() ? dayName(wall) : dateName(wall);
  }
  if (f.kind === 'number' && isNumber(value)) return show(Number(value));
  return valueName(f.id, value);
}

/** A filter in words, such as `Browser: Firefox, Safari` or `Amount is at least 50`. */
export function say(r: Rule, f: Field): string {
  const names = r.values.map((v) => choiceName(f, v));
  if (r.op === 'in' || (r.op === 'is' && f.kind !== 'number' && f.kind !== 'date')) return `${f.title}: ${names.length > 3 ? t('{names} and {n} more', { names: names.slice(0, 3).join(', '), n: names.length - 3 }) : names.join(', ')}`;
  if (r.op === 'last') return t('{field} in the last {n} days', { field: f.title, n: pretty(Number(r.values[0])) });
  if (r.op === 'between') return t('{field} between {a} and {b}', { field: f.title, a: names[0] ?? '', b: names[1] ?? '' });
  const what = r.op === 'has' || r.op === 'hasnt' ? [`“${r.values[0] ?? ''}”`] : names;
  return what.length ? t('{field} {how} {value}', { field: f.title, how: opName(f.kind, r.op), value: what.join(', ') }) : `${f.title} ${opName(f.kind, r.op)}`;
}

/** For a filter on something that isn't known yet, or no longer. */
export const plainField = (id: string): Field => ({ id, title: keyName(id), kind: 'text' });
