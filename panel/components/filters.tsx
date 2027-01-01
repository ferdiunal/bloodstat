// The filters above a table or a chart. They can do what the advanced filters of tablecn can do
// (https://github.com/sadmann7/tablecn), made with what PanelUI has for phones and browsers.
import { Button } from 'panelui-native/components/button';
import { Card } from 'panelui-native/components/card';
import { DatePicker } from 'panelui-native/components/date-picker';
import { Input } from 'panelui-native/components/input';
import { Text } from 'panelui-native/primitives/text';
import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useSql } from '@/lib/data.tsx';
import { language, t } from '@/lib/i18n.ts';
import { choiceName, isDate, isWhole, newRule, opName, OPS, plainField, readNumber, say, shapeOf, withOp, type Field, type Rule } from '@/lib/table.ts';
import { columnSql, EVENTS, PEOPLE } from '@/lib/where.ts';
import { Choose, type Counted } from './choose.tsx';
import { useWide } from './page.tsx';
import { Pick } from './picker.tsx';
import { useInk } from './theme.ts';
import Calendar from 'lucide-react-native/icons/calendar';
import ListFilter from 'lucide-react-native/icons/list-filter';
import Plus from 'lucide-react-native/icons/plus';
import X from 'lucide-react-native/icons/x';

/** Where the values to choose from come from: what came in so far, or the rows that are in the browser already. */
export type Source = { table: 'events' | 'persons'; only?: string } | { of: (id: string) => { value: string; n: number }[] };

/** What people can choose from for a field, and how often each of it came up. */
function useValues(source: Source, field: Field, enabled: boolean): { list: Counted[]; waiting: boolean } {
  let sql = '';
  if ('table' in source) {
    const col = columnSql(field.id, source.table === 'events' ? EVENTS : PEOPLE);
    const only = source.only ?? (source.table === 'events' ? 'timestamp > now() - INTERVAL 90 DAY' : '');
    sql = `SELECT ${col} AS v, count() AS n FROM ${source.table} WHERE ${only ? `${only} AND ` : ''}${col} IS NOT NULL GROUP BY v ORDER BY n DESC LIMIT 200`;
  }
  const answer = useSql(sql, { enabled: enabled && sql !== '', keep: false });
  const rows = answer.data?.rows;
  const list = useMemo(() => {
    const counted = 'of' in source ? (enabled ? source.of(field.id) : []) : (rows ?? []).filter((r) => r[0] !== '').map((r) => ({ value: String(r[0]), n: Number(r[1]) }));
    // Those with a name of their own are all there, also if none of them came up.
    if (field.options) return field.options.map((o) => ({ value: o.id, label: o.label, n: counted.find((c) => c.value === o.id)?.n ?? 0 }));
    return counted.map((c) => ({ ...c, label: choiceName(field, c.value) }));
  }, [source, field, enabled, rows]);
  return { list, waiting: sql !== '' && enabled && answer.isLoading };
}

/** A field to type in. It waits for the end of a word before it asks. */
function Typed({ value, onDone, label, numeric, className }: { value: string; onDone: (v: string) => void; label: string; numeric?: boolean; className?: string }) {
  const comma = numeric && language() === 'tr';
  const shown = comma ? value.replace('.', ',') : value;
  const [text, setText] = useState(shown);
  const sent = useRef(value);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // It was changed elsewhere, such as by a press on "Clear".
  useEffect(() => { if (value !== sent.current) { sent.current = value; setText(shown); } }, [value, shown]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const send = (said: string) => {
    clearTimeout(timer.current);
    const v = numeric ? readNumber(said) : said.trim();
    if (v === sent.current) return;
    sent.current = v;
    onDone(v);
  };
  const wrong = !!numeric && text.trim() !== '' && !Number.isFinite(Number(readNumber(text)));
  return (
    <View className={className}>
      <Input
        size="sm" value={text} accessibilityLabel={label} placeholder={numeric ? '0' : t('Text')} keyboardType={numeric ? 'decimal-pad' : 'default'} autoCapitalize="none" autoCorrect={false}
        errorMessage={wrong ? t("This isn't a number") : undefined}
        onChangeText={(said) => { setText(said); clearTimeout(timer.current); timer.current = setTimeout(() => send(said), 400); }} onBlur={() => send(text)} onSubmitEditing={() => send(text)}
      />
    </View>
  );
}

// The calendar counts in the time of this device, and here only the day matters.
const toDate = (day: string | undefined): Date | undefined => (day && isDate(day) ? new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8))) : undefined);
const fromDate = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function Day({ field, values, pair, onDone }: { field: Field; values: string[]; pair: boolean; onDone: (v: string[]) => void }) {
  const wide = useWide();
  const ink = useInk();
  // The first of two days is there before the second one, and is no filter yet.
  const [half, setHalf] = useState<Date | undefined>(undefined);
  const name = (v: string | undefined) => (v && isDate(v) ? choiceName({ ...field, kind: 'date' }, v) : '…');
  const given = values.some(isDate);
  const common = { locale: language() === 'tr' ? 'tr-TR' : 'en-GB', weekStartsOn: 1, presentation: wide ? 'popover' : 'bottom-sheet' } as const;
  const trigger = (
    <Pressable accessibilityRole="button" accessibilityLabel={`${field.title}: ${given ? values.map(name).join(' – ') : t('Choose a day')}`} className="h-10 flex-row items-center gap-2 rounded-lg border border-border bg-background px-3 active:opacity-70">
      <Calendar size={15} color={ink['muted-foreground']} />
      <Text size="sm" weight="medium" muted={!given} numberOfLines={1}>{given ? (pair ? `${name(values[0])} – ${name(values[1])}` : name(values[0])) : t('Choose a day')}</Text>
    </Pressable>
  );
  if (!pair) return <DatePicker {...common} mode="single" selected={toDate(values[0])} onSelect={(d) => { if (d) onDone([fromDate(d)]); }}>{trigger}</DatePicker>;
  const from = half ?? toDate(values[0]);
  return (
    <DatePicker
      {...common} mode="range" selected={from ? { from, to: half ? undefined : toDate(values[1]) } : undefined}
      onSelect={(r) => { if (r?.from && r.to) { setHalf(undefined); onDone([fromDate(r.from), fromDate(r.to)]); } else setHalf(r?.from); }}
    >
      {trigger}
    </DatePicker>
  );
}

/** What a filter compares with. */
function Values({ field, rule, source, onDone }: { field: Field; rule: Rule; source: Source; onDone: (values: string[]) => void }) {
  const shape = shapeOf(rule.op);
  const listed = shape === 'many' || (shape === 'one' && (field.kind === 'choice' || (field.kind === 'text' && (rule.op === 'is' || rule.op === 'isnt'))));
  const values = useValues(source, field, listed);
  const label = t('Value for {field}', { field: field.title });
  if (shape === 'none') return null;
  if (listed) return <Choose of={values.list} waiting={values.waiting} chosen={rule.values} onChoose={onDone} many={shape === 'many'} free={!field.options} label={label} />;
  if (field.kind === 'yes') return <Pick of={[{ id: 'true', label: t('Yes') }, { id: 'false', label: t('No') }]} value={rule.values[0] ?? ''} label={label} onPick={(v) => onDone([v])} />;
  if (shape === 'days') return <View className="flex-row items-center gap-2"><Typed className="w-24" numeric value={rule.values[0] ?? ''} label={t('Days')} onDone={(v) => onDone([v])} /><Text size="sm" muted>{t('days')}</Text></View>;
  if (field.kind === 'date') return <View className="flex-row"><Day field={field} values={rule.values} pair={shape === 'pair'} onDone={onDone} /></View>;
  const numeric = field.kind === 'number';
  if (shape === 'pair') {
    return (
      <View className="flex-row items-center gap-2">
        <Typed className="min-w-0 flex-1" numeric value={rule.values[0] ?? ''} label={t('From')} onDone={(v) => onDone([v, rule.values[1] ?? ''])} />
        <Text size="sm" muted>–</Text>
        <Typed className="min-w-0 flex-1" numeric value={rule.values[1] ?? ''} label={t('To')} onDone={(v) => onDone([rule.values[0] ?? '', v])} />
      </View>
    );
  }
  return <Typed numeric={numeric} value={rule.values[0] ?? ''} label={label} onDone={(v) => onDone([v])} />;
}

interface FiltersProps { fields: Field[]; rules: Rule[]; any: boolean; source: Source; onChange: (rules: Rule[], any: boolean) => void }

export const fieldOf = (fields: Field[], id: string): Field => fields.find((f) => f.id === id) ?? plainField(id);

/** A row for each filter: what it is about, how it compares, and with what. */
export function FilterRows({ fields, rules, any, source, onChange }: FiltersProps) {
  const wide = useWide();
  const ink = useInk();
  const choices = useMemo(() => fields.map((f) => ({ id: f.id, label: f.title, group: f.group })), [fields]);
  const put = (i: number, r: Rule) => onChange(rules.map((x, k) => (k === i ? r : x)), any);
  const joins = [{ id: 'and', label: t('and') }, { id: 'or', label: t('or') }];
  return (
    <Card>
      <View className="gap-3 p-4">
        {rules.length ? rules.map((r, i) => {
          const f = fieldOf(fields, r.column);
          // A kind that was still unknown when somebody made the link.
          const ops = OPS[f.kind].includes(r.op) ? OPS[f.kind] : [r.op, ...OPS[f.kind]];
          const join = i === 0 ? <Text size="sm" muted className={wide ? 'px-3' : ''}>{t('Where')}</Text>
            : i === 1 ? <Pick of={joins} value={any ? 'or' : 'and'} label={t('How the filters go together')} onPick={(id) => onChange(rules, id === 'or')} />
              : <Text size="sm" muted className={wide ? 'px-3' : ''}>{any ? t('or') : t('and')}</Text>;
          const what = (
            <Pick
              search of={choices} value={r.column} label={t('What to filter by')}
              onPick={(id) => { const next = fieldOf(fields, id); put(i, next.kind === f.kind && !f.options && !next.options ? { ...r, column: id, values: shapeOf(r.op) === 'many' || f.kind === 'text' ? [] : r.values } : newRule(next)); }}
            />
          );
          const how = <Pick of={ops.map((o) => ({ id: o, label: opName(f.kind, o) }))} value={r.op} label={t('How to compare')} onPick={(o) => put(i, withOp(r, o as Rule['op']))} />;
          const value = <Values key={`${r.column} ${shapeOf(r.op)}`} field={f} rule={r} source={source} onDone={(values) => put(i, { ...r, values })} />;
          const remove = <Button size="icon" variant="ghost" accessibilityLabel={t('Remove this filter')} onPress={() => onChange(rules.filter((_, k) => k !== i), any)}><X size={16} color={ink['muted-foreground']} /></Button>;
          return wide ? (
            <View key={i} className="flex-row items-start gap-2">
              <View className="min-h-10 w-24 justify-center">{join}</View>
              <View className="w-56">{what}</View>
              <View className="w-48">{how}</View>
              <View className="min-w-0 max-w-[420px] flex-1">{value}</View>
              {remove}
            </View>
          ) : (
            <View key={i} className={`gap-2 ${i > 0 ? 'border-t border-border pt-3' : ''}`}>
              <View className="flex-row items-center justify-between"><View className="w-24">{join}</View>{remove}</View>
              {what}{how}{value}
            </View>
          );
        }) : <Text size="sm" muted>{t('No filters yet. Everything is shown.')}</Text>}
        <View className="flex-row flex-wrap gap-2">
          <Button size="sm" variant="outline" startContent={<Plus size={15} color={ink.foreground} />} onPress={() => { const f = fields.find((x) => !rules.some((r) => r.column === x.id)) ?? fields[0]; if (f) onChange([...rules, newRule(f)], any); }}>{t('Add a filter')}</Button>
          {rules.length ? <Button size="sm" variant="ghost" onPress={() => onChange([], false)}>{t('Remove all')}</Button> : null}
        </View>
      </View>
    </Card>
  );
}

/** The filters that are on, in words. */
export function FilterChips({ fields, rules, any, onChange, onOpen }: Omit<FiltersProps, 'source'> & { onOpen: () => void }) {
  const ink = useInk();
  const on = rules.map((r, i) => ({ r, i })).filter(({ r }) => isWhole(r));
  if (!on.length) return null;
  return (
    <View className="flex-row flex-wrap items-center gap-2">
      {on.map(({ r, i }, k) => (
        <View key={i} className="max-w-full flex-row items-center gap-2">
          {k > 0 && any ? <Text size="sm" muted>{t('or')}</Text> : null}
          <View className="max-w-full shrink flex-row items-center rounded-full border border-border bg-card">
            <Pressable accessibilityRole="button" onPress={onOpen} className="min-w-0 shrink justify-center py-1.5 pl-3 pr-1 active:opacity-70"><Text size="sm" weight="medium" numberOfLines={1}>{say(r, fieldOf(fields, r.column))}</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={t('Remove this filter')} hitSlop={6} onPress={() => onChange(rules.filter((_, x) => x !== i), any)} className="rounded-full p-1.5 pr-2.5 active:opacity-70"><X size={14} color={ink['muted-foreground']} /></Pressable>
          </View>
        </View>
      ))}
    </View>
  );
}

interface ToolProps { icon: ComponentType<{ size?: number; color?: string }>; label: string; n?: number; on: boolean; onPress: () => void }

/** A button that opens something below it, and says how much of it is on. */
export function Tool({ icon: Icon, label, n = 0, on, onPress }: ToolProps) {
  const ink = useInk();
  return (
    <Pressable
      accessibilityRole="button" aria-expanded={on} accessibilityLabel={n ? `${label}, ${n}` : label} onPress={onPress}
      className={`h-10 flex-row items-center gap-2 rounded-lg border px-3 active:opacity-70 web:hover:bg-muted ${on ? 'border-primary bg-card' : 'border-border bg-card'}`}
    >
      <Icon size={15} color={ink['muted-foreground']} />
      <Text size="sm" weight="medium">{label}</Text>
      {n ? <View className="min-w-5 items-center rounded bg-primary px-1.5 py-0.5"><Text size="xs" weight="semibold" className="text-primary-foreground tabular-nums">{n}</Text></View> : null}
    </Pressable>
  );
}

/** The filters of a page with charts: a button for next to its title, and what comes below. */
export function useFilterBox(props: FiltersProps & { note?: ReactNode }): { button: ReactNode; box: ReactNode } {
  const [open, setOpen] = useState(false);
  const n = props.rules.filter(isWhole).length;
  return {
    button: <Tool icon={ListFilter} label={t('Filter')} n={n} on={open} onPress={() => setOpen((o) => !o)} />,
    box: open || n || props.note ? <View className="gap-3">{open ? <FilterRows {...props} /> : <FilterChips {...props} onOpen={() => setOpen(true)} />}{props.note}</View> : null,
  };
}
