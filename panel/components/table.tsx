import type { UseQueryResult } from '@tanstack/react-query';
import { Button } from 'panelui-native/components/button';
import { Card } from 'panelui-native/components/card';
import { Chip } from 'panelui-native/components/chip';
import { Pagination } from 'panelui-native/components/pagination';
import { SearchBar } from 'panelui-native/components/search-bar';
import { Table } from 'panelui-native/components/table';
import { Text } from 'panelui-native/primitives/text';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useView } from '@/lib/data.tsx';
import { ago, pretty, show } from '@/lib/format.ts';
import { t } from '@/lib/i18n.ts';
import type { TableState } from '@/lib/params.ts';
import { useBloodstat } from '@/lib/session.tsx';
import { load, save } from '@/lib/storage.ts';
import { isWhole, pageOf, pagesOf, SIZES, turnSort, valuesIn, type Column, type Field, type Sort } from '@/lib/table.ts';
import { useClock } from './events.tsx';
import { fieldOf, FilterChips, FilterRows, Tool, type Source } from './filters.tsx';
import { Answer, Nothing, useWide } from './page.tsx';
import { Pick } from './picker.tsx';
import { useInk } from './theme.ts';
import ArrowUpDown from 'lucide-react-native/icons/arrow-up-down';
import Columns3 from 'lucide-react-native/icons/columns-3';
import ListFilter from 'lucide-react-native/icons/list-filter';
import Plus from 'lucide-react-native/icons/plus';
import X from 'lucide-react-native/icons/x';

export interface Col<R> extends Column<R> {
  /** How wide it is. Without it the column takes what is left. */
  width?: number;
  /** What stands in it, if that isn't simply the value. */
  cell?: (row: R) => ReactNode;
  right?: boolean;
  /** Only there if somebody adds it. */
  off?: boolean;
  /** The one that says what a row is about, so it always stays. */
  main?: boolean;
  /** Has something to press in its own right. */
  control?: boolean;
  /** Nobody can look for it or sort by it. */
  plain?: boolean;
}

interface DataTableProps<R> {
  /** Under this name the columns that somebody chose are kept. */
  name: string;
  state: TableState;
  cols: Col<R>[];
  /** More to filter and sort by than the columns. Each of them can become a column too. */
  more?: Field[];
  /** Makes a column of one of `more`. */
  colOf?: (f: Field) => Col<R>;
  /** What the columns are that are shown, for a question that asks only for those. */
  onColumns?: (ids: string[]) => void;
  of: UseQueryResult<unknown>;
  rows: readonly R[] | undefined;
  /** How many there are altogether, if `rows` is only the page that is shown, sorted and filtered by Bloodstat. */
  served?: { total: number | undefined };
  source?: Source;
  keyOf: (row: R) => string;
  /** What a row opens. */
  onOpen?: (row: R) => void;
  /** A row on a phone, where a table has no room. */
  card: (row: R, last: boolean) => ReactNode;
  /** What to say if there is nothing at all yet. */
  empty: ReactNode;
  search?: string;
  /** The page has the filters itself, for everything on it. */
  bare?: boolean;
  /** Next to the buttons. */
  extra?: ReactNode;
}

/** Which columns are shown. They are kept on this device. */
function useColumns<R>(name: string, cols: Col<R>[]): [string[], (ids: string[] | null) => void] {
  const [chosen, setChosen] = useState<string[] | null>(null);
  useEffect(() => { void load(`columns.${name}`).then((kept) => { if (kept) setChosen(kept.split('\n')); }); }, [name]);
  const usual = cols.filter((c) => !c.off).map((c) => c.id);
  const main = cols.filter((c) => c.main).map((c) => c.id);
  const ids = chosen ? [...main.filter((id) => !chosen.includes(id)), ...chosen] : usual;
  return [ids, (next) => { setChosen(next); void save(`columns.${name}`, next ? next.join('\n') : null); }];
}

function SortRows({ fields, sort, onChange }: { fields: Field[]; sort: Sort[]; onChange: (s: Sort[]) => void }) {
  const ink = useInk();
  const choices = useMemo(() => fields.map((f) => ({ id: f.id, label: f.title, group: f.group })), [fields]);
  const ways = [{ id: 'up', label: t('Ascending') }, { id: 'down', label: t('Descending') }];
  const put = (i: number, s: Sort) => onChange(sort.map((x, k) => (k === i ? s : x)));
  const free = fields.find((f) => !sort.some((s) => s.column === f.id));
  return (
    <Card>
      <View className="gap-3 p-4">
        {sort.length ? sort.map((s, i) => (
          <View key={s.column} className="flex-row items-center gap-2">
            <Pick className="min-w-0 max-w-64 flex-1" search of={choices.filter((c) => c.id === s.column || !sort.some((x) => x.column === c.id))} value={s.column} label={t('What to sort by')} onPick={(id) => put(i, { ...s, column: id })} />
            <Pick className="w-36" of={ways} value={s.down ? 'down' : 'up'} label={t('Which way')} onPick={(id) => put(i, { ...s, down: id === 'down' })} />
            <Button size="icon" variant="ghost" accessibilityLabel={t('Remove this order')} onPress={() => onChange(sort.filter((_, k) => k !== i))}><X size={16} color={ink['muted-foreground']} /></Button>
          </View>
        )) : <Text size="sm" muted>{t('The usual order. Add a column to sort by, and another one for rows that are the same there.')}</Text>}
        <View className="flex-row flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={!free} startContent={<Plus size={15} color={ink.foreground} />} onPress={() => { if (free) onChange([...sort, { column: free.id, down: free.kind === 'number' || free.kind === 'date' }]); }}>{t('Add a column')}</Button>
          {sort.length ? <Button size="sm" variant="ghost" onPress={() => onChange([])}>{t('The usual order')}</Button> : null}
        </View>
      </View>
    </Card>
  );
}

function ColumnRows<R>({ cols, more, ids, onChange }: { cols: Col<R>[]; more: Field[]; ids: string[]; onChange: (ids: string[] | null) => void }) {
  const all: Field[] = [...cols.filter((c) => !c.main), ...ids.filter((id) => !cols.some((c) => c.id === id)).map((id) => fieldOf(more, id))];
  // Those that are on keep their order, and a new one comes last.
  const turn = (id: string) => onChange(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
  const rest = more.filter((f) => !all.some((x) => x.id === f.id) && !cols.some((c) => c.id === f.id));
  return (
    <Card>
      <View className="gap-3 p-4">
        <View className="flex-row flex-wrap gap-2">
          {all.map((c) => <Chip key={c.id} variant={ids.includes(c.id) ? 'primary' : 'outline'} accessibilityRole="checkbox" aria-checked={ids.includes(c.id)} onPress={() => turn(c.id)}>{c.title}</Chip>)}
        </View>
        <View className="flex-row flex-wrap items-center gap-2">
          {rest.length ? <Pick className="w-64" search of={rest.map((f) => ({ id: f.id, label: f.title, group: f.group }))} value="" label={t('Add a property')} onPick={turn} /> : null}
          <Button size="sm" variant="ghost" onPress={() => onChange(null)}>{t('The usual columns')}</Button>
        </View>
      </View>
    </Card>
  );
}

/** A list that people can search, filter by several things at once, sort and leaf through. On a phone each row is a card. */
export function DataTable<R>({ name, state, cols, more = [], colOf, onColumns, of, rows, served, source, keyOf, onOpen, card, empty, search, bare, extra }: DataTableProps<R>) {
  const { query, setRules, setSort, setFind, setPage, setSize } = state;
  const { now } = useView();
  const { project } = useBloodstat();
  const wide = useWide();
  const clock = useClock();
  const [open, setOpen] = useState<'filter' | 'sort' | 'columns' | null>(null);
  const [find, setText] = useState(query.find);
  const [width, setWidth] = useState(0);
  const [ids, setIds] = useColumns(name, cols);
  const fields = useMemo<Field[]>(() => [...more, ...cols.filter((c) => !c.plain && !more.some((f) => f.id === c.id))], [cols, more]);
  const shown = ids.map((id) => cols.find((c) => c.id === id) ?? colOf?.(fieldOf(more, id))).filter((c): c is Col<R> => !!c);
  const list = ids.join('\n');
  useEffect(() => { onColumns?.(list.split('\n')); }, [list, onColumns]);

  const mine = useMemo(() => (served || !rows ? null : pageOf(rows, cols, query, { zone: project.timezone, now })), [served, rows, cols, query, project.timezone, now]);
  const here = mine?.rows ?? rows ?? [];
  const total = served ? served.total : mine?.total;
  const page = mine?.page ?? query.page;
  const values = useMemo<Source>(() => source ?? { of: (id) => { const c = cols.find((x) => x.id === id); return c && rows ? valuesIn(rows, c) : []; } }, [source, cols, rows]);
  const on = query.rules.filter(isWhole).length;
  const asked = on > 0 || query.find !== '';
  const turn = (what: typeof open) => setOpen((o) => (o === what ? null : what));
  const clear = () => { setText(''); setRules([], false); setFind(''); };

  const cell = (c: Col<R>, row: R): ReactNode => {
    if (c.cell) return c.cell(row);
    const v = c.value?.(row);
    if (v === null || v === undefined || v === '') return <Text size="sm" muted>–</Text>;
    const option = c.options?.find((o) => o.id === String(v))?.label;
    const text = option ?? (c.kind === 'date' ? clock(typeof v === 'number' ? v : Date.parse(String(v))) : typeof v === 'number' ? show(v) : c.kind === 'yes' ? (String(v) === 'true' ? t('Yes') : t('No')) : show(v));
    return <Text size="sm" numberOfLines={1} className={c.right ? 'tabular-nums' : ''}>{text}</Text>;
  };
  // A row with a switch in it can't be one big button, so there everything but the switch opens it.
  const whole = !!onOpen && !shown.some((c) => c.control);
  const room = shown.reduce((sum, c) => sum + (c.width ?? 220), 0);

  // Numbers stand on the right, and need some room to the text of the next column.
  const gap = (c: Col<R>): string => (c.right && c !== shown.at(-1) ? 'pr-6' : '');

  const table = () => (
    <ScrollView horizontal showsHorizontalScrollIndicator={room > width} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Table size="sm" style={{ width: Math.max(room, width) }} columns={shown.map((c) => ({ ...(c.width ? { width: c.width } : { flex: 1 }), align: c.right ? 'end' as const : 'start' as const }))}>
        <Table.Header>
          <Table.Row className="px-3">
            {shown.map((c) => {
              const way = query.sort.find((s) => s.column === c.id);
              if (c.plain) return <Table.Head key={c.id} className={gap(c)}>{c.title}</Table.Head>;
              return (
                <Table.Head
                  key={c.id} className={gap(c)} sortable sortDirection={way ? (way.down ? 'desc' : 'asc') : undefined}
                  accessibilityLabel={way ? (way.down ? t('{column}, descending', { column: c.title }) : t('{column}, ascending', { column: c.title })) : t('Sort by {column}', { column: c.title })} accessibilityHint=""
                  // With Shift a press adds a column to sort by.
                  onPress={(e) => setSort(turnSort(query.sort, c.id, c.kind === 'number' || c.kind === 'date', !!(e.nativeEvent as unknown as { shiftKey?: boolean }).shiftKey))}
                >
                  {c.title}
                </Table.Head>
              );
            })}
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {here.map((row) => (
            <Table.Row key={keyOf(row)} className={`px-3 ${onOpen ? 'web:hover:bg-muted' : ''}`} onPress={whole ? () => onOpen(row) : undefined}>
              {shown.map((c) => (
                <Table.Cell key={c.id} className={`min-w-0 ${gap(c)}`}>
                  {!onOpen || whole || c.control ? cell(c, row)
                    : c.main ? <Pressable accessibilityRole="link" onPress={() => onOpen(row)} className="min-w-0 flex-1 active:opacity-60">{cell(c, row)}</Pressable>
                    // Only for a mouse or a finger. For everybody else there is the name.
                    : <Pressable tabIndex={-1} onPress={() => onOpen(row)} className={`min-w-0 flex-1 active:opacity-60 ${c.right ? 'items-end' : ''}`}>{cell(c, row)}</Pressable>}
                </Table.Cell>
              ))}
            </Table.Row>
          ))}
        </Table.Body>
      </Table>
    </ScrollView>
  );

  const pages = total === undefined ? 1 : pagesOf(total, query.size);
  return (
    <View className="gap-3">
      <View className="flex-row flex-wrap items-center gap-2">
        {search ? (
          <View className={wide ? 'w-72' : 'w-full'}>
            <SearchBar
              size="sm"
              value={find} onChangeText={setText} debounce={250} onDebouncedChange={(text) => { if (text.trim() !== query.find) setFind(text.trim()); }}
              placeholder={search} clearLabel={t('Clear the search')} cancelLabel={t('Cancel')}
            />
          </View>
        ) : null}
        {bare ? null : <Tool icon={ListFilter} label={t('Filter')} n={on} on={open === 'filter'} onPress={() => turn('filter')} />}
        <Tool icon={ArrowUpDown} label={t('Sort')} n={query.sort.length} on={open === 'sort'} onPress={() => turn('sort')} />
        {wide ? <Tool icon={Columns3} label={t('Columns')} on={open === 'columns'} onPress={() => turn('columns')} /> : null}
        {extra}
      </View>
      {open === 'filter' ? <FilterRows fields={fields} rules={query.rules} any={query.any} source={values} onChange={setRules} />
        : <FilterChips fields={fields} rules={query.rules} any={query.any} onChange={setRules} onOpen={() => setOpen('filter')} />}
      {open === 'sort' ? <SortRows fields={fields} sort={query.sort} onChange={setSort} /> : null}
      {open === 'columns' ? <ColumnRows cols={cols} more={colOf ? more : []} ids={ids} onChange={setIds} /> : null}
      <Card>
        <View className={wide ? 'py-1' : 'px-4 py-1'}>
          <Answer
            of={of} height={420} isEmpty={() => here.length === 0}
            empty={<View className="p-4">{asked ? <Nothing title={t('Nothing fits')} action={<Button size="sm" variant="outline" onPress={clear}>{t('Remove all filters')}</Button>} /> : empty}</View>}
          >
            {() => (wide ? table() : <View>{here.map((row, i) => <View key={keyOf(row)}>{card(row, i === here.length - 1)}</View>)}</View>)}
          </Answer>
        </View>
      </Card>
      {total ? (
        <View className={wide ? 'flex-row items-center justify-between gap-4' : 'items-center gap-3'}>
          <Text size="sm" muted className="tabular-nums">{t('{from} to {to} of {total}', { from: pretty(Math.min((page - 1) * query.size + 1, total)), to: pretty(Math.min(page * query.size, total)), total: pretty(total) })}</Text>
          <View className={wide ? 'flex-row items-center gap-4' : 'items-center gap-3'}>
            {total > SIZES[0]! ? <Pick className="w-44" of={SIZES.map((s) => ({ id: String(s), label: t('{n} on a page', { n: s }) }))} value={String(query.size)} label={t('Rows on a page')} onPick={(id) => setSize(Number(id))} /> : null}
            {pages > 1 ? <Pagination count={pages} page={Math.min(page, pages)} onPageChange={setPage} variant={wide ? 'numbers' : 'compact'} size="sm" accessibilityLabel={t('Pages')} /> : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** When something happened, as how long ago that is. */
export function Ago({ at }: { at: string | number | null | undefined }) {
  const { now } = useView();
  if (!at) return <Text size="sm" muted>–</Text>;
  return <Text size="sm" muted numberOfLines={1}>{ago(typeof at === 'number' ? at : Date.parse(at), now)}</Text>;
}
