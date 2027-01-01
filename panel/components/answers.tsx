// What an answer looks like, on its own page and on a card of the overview.
import { Badge } from 'panelui-native/components/badge';
import { Text } from 'panelui-native/primitives/text';
import { useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { dayName, eventName, length, percent, pointName, pretty, show } from '@/lib/format.ts';
import { t } from '@/lib/i18n.ts';
import { averageRetention, type Every, type FunnelPart, type Interval, type KeptRow, type Line } from '@/lib/insights.ts';
import type { Table } from '@/lib/api.ts';
import { HOUR, readWall } from '@/lib/time.ts';
import { TimeChart, type Colour } from './charts.tsx';
import { Bars } from './lists.tsx';
import { Nothing } from './page.tsx';

export const stepName = (s: string): string => (s.startsWith('/') ? s : eventName(s));

/** One bar for each step, as wide as the part of the people who came that far. */
export function FunnelView({ parts, steps }: { parts: FunnelPart[]; steps: string[] }) {
  return (
    <View className="gap-6">
      {parts.map((part, p) => (
        <View key={part.name || p} className="gap-3">
          {parts.length > 1 || part.name ? <Text weight="semibold">{part.name || t('(none)')}</Text> : null}
          {part.steps.map((s, i) => {
            const lost = (part.steps[i - 1]?.people ?? s.people) - s.people;
            return (
              <View key={i} className="gap-1.5">
                <View className="flex-row items-baseline justify-between gap-3">
                  <Text weight="medium" numberOfLines={1} className="shrink"><Text muted>{i + 1}  </Text>{stepName(steps[i] ?? '')}</Text>
                  <Text weight="semibold" className="tabular-nums">{pretty(s.people)}<Text muted>{`  ${percent(s.share)}`}</Text></Text>
                </View>
                <View className="h-7 overflow-hidden rounded-md bg-muted" accessibilityLabel={t('{share} came this far', { share: percent(s.share) })}>
                  <View className="h-full rounded-md bg-chart-1" style={{ width: `${s.people > 0 ? Math.max(0.5, s.share * 100) : 0}%` }} />
                </View>
                {i > 0 ? (
                  <Text size="sm" muted>
                    {`${s.median !== null ? t('{share} went on, usually within {time}.', { share: percent(s.stepShare), time: length(s.median) }) : t('{share} went on.', { share: percent(s.stepShare) })} ${t('{n} stopped here.', { n: pretty(lost) })}`}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** From here on, white is easier to read on the colour of a cell. */
const DARK = 0.55;

export function RetentionView({ rows, every }: { rows: KeptRow[]; every: Every }) {
  const average = useMemo(() => averageRetention(rows), [rows]);
  const width = rows[0]?.shares.length ?? 0;
  // Nearly everybody is there in the beginning, so that column says nothing and would make all others pale.
  const top = Math.max(0.01, ...rows.flatMap((r) => r.shares.slice(1).map((s) => s ?? 0)));
  const cell = (share: number | null, k: number, key: string, going = false) => {
    if (share === null) return <View key={key} className="h-9 w-14" />;
    const strong = k === 0 ? 0 : 0.08 + 0.92 * (share / top);
    return (
      <View key={key} className="h-9 w-14 items-center justify-center overflow-hidden rounded-md bg-muted">
        <View className="absolute inset-0 bg-chart-1" style={{ opacity: strong * (going ? 0.6 : 1) }} />
        <Text size="sm" weight="medium" className={`tabular-nums ${strong * (going ? 0.6 : 1) > DARK ? 'text-primary-foreground' : ''}`}>{percent(share)}</Text>
      </View>
    );
  };
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View className="gap-0.5">
        <View className="flex-row items-center gap-0.5">
          <Text size="sm" muted className="w-20">{every === 'Month' ? t('Month of') : every === 'Week' ? t('Week of') : t('Day')}</Text>
          <Text size="sm" muted className="w-16 pr-3 text-right">{t('People')}</Text>
          {Array.from({ length: width }, (_, k) => <Text key={k} size="sm" muted className="w-14 text-center">{k === 0 ? t('First') : `+${k}`}</Text>)}
        </View>
        <View className="flex-row items-center gap-0.5">
          <Text size="sm" weight="semibold" className="w-20">{t('All')}</Text>
          <Text size="sm" weight="semibold" className="w-16 pr-3 text-right tabular-nums">{pretty(rows.reduce((n, r) => n + r.people, 0))}</Text>
          {average.map((s, k) => cell(s, k, `a${k}`))}
        </View>
        {rows.map((r, i) => (
          <View key={r.start} className="flex-row items-center gap-0.5">
            <Text size="sm" className="w-20">{dayName(r.start)}</Text>
            <Text size="sm" muted className="w-16 pr-3 text-right tabular-nums">{pretty(r.people)}</Text>
            {r.shares.map((s, k) => cell(s, k, `${i} ${k}`, k > 0 && k === rows.length - i - 1))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

export function TrendsView({ days, lines, interval, height }: { days: string[]; lines: Line[]; interval: Interval; height?: number }) {
  const times = useMemo(() => days.map(readWall), [days]);
  const curves = useMemo(() => lines.map((l, i) => ({ key: l.key, name: l.name, data: l.data, colour: (i + 1) as Colour })), [lines]);
  if (!lines.length || !days.length) return <Nothing title={t('Nothing in this period')} />;
  const nameOf = (at: number) => (interval === 'hour' ? pointName(at, HOUR) : interval === 'day' ? dayName(at) : interval === 'week' ? t('Week of {day}', { day: dayName(at) }) : t('Month of {day}', { day: dayName(at) }));
  return <TimeChart curves={curves} times={times} nameOf={nameOf} height={height} label={t('Trend')} />;
}

export type Look = 'table' | 'line' | 'bars' | 'number';

/** `2027-01-01`, `2027-01-01 05:00:00`, and the same with a T. */
const isTime = (x: unknown): boolean => typeof x === 'string' && /^\d{4}-\d\d-\d\d([T ]\d\d:\d\d(:\d\d)?(\.\d+)?)?$/.test(x);
const isNumber = (x: unknown): boolean => x === null || typeof x === 'number' || (typeof x === 'string' && x !== '' && Number.isFinite(Number(x)));

/** The form that fits an answer best, for somebody who didn't choose one. */
export function bestLook(t: Table): Look {
  const first = t.rows[0];
  if (!first) return 'table';
  if (t.rows.length === 1 && first.length === 1 && isNumber(first[0])) return 'number';
  const numbers = first.slice(1).every((_, i) => t.rows.every((r) => isNumber(r[i + 1])));
  if (first.length < 2 || first.length > 6 || !numbers) return 'table';
  if (t.rows.length > 1 && t.rows.every((r) => isTime(r[0]))) return 'line';
  return first.length === 2 && t.rows.length <= 30 ? 'bars' : 'table';
}

/** `onOpen` is for a table where each row leads somewhere. */
export function TableView({ table, rows = 100, onOpen }: { table: Table; rows?: number; onOpen?: (row: number) => void }) {
  const widths = table.columns.map((c, i) => Math.max(90, Math.min(320, 24 + 8 * Math.max(c.length, ...table.rows.slice(0, 50).map((r) => show(r[i]).length)))));
  const right = table.columns.map((_, i) => table.rows.length > 0 && table.rows.every((r) => r[i] === null || typeof r[i] === 'number'));
  return (
    <ScrollView horizontal contentContainerStyle={{ minWidth: '100%' }}>
      <View className="min-w-full">
        <View className="flex-row border-b border-border">
          {table.columns.map((c, i) => <Text key={i} size="sm" weight="semibold" numberOfLines={1} className={`grow px-2 py-2 ${right[i] ? 'text-right' : ''}`} style={{ width: widths[i] }}>{c}</Text>)}
        </View>
        {table.rows.slice(0, rows).map((r, k) => {
          const cells = r.map((v, i) => (
              <Text key={i} size="sm" selectable={!onOpen} numberOfLines={2} muted={v === null} className={`grow px-2 py-2 ${right[i] ? 'text-right tabular-nums' : ''}`} style={{ width: widths[i] }}>
                {v === null ? t('none') : show(v)}
              </Text>
          ));
          return onOpen
            ? <Pressable key={k} accessibilityRole="link" onPress={() => onOpen(k)} className="flex-row border-b border-border active:opacity-60 web:hover:bg-muted">{cells}</Pressable>
            : <View key={k} className="flex-row border-b border-border">{cells}</View>;
        })}
      </View>
    </ScrollView>
  );
}

export function SqlView({ table, look, rows, height = 240 }: { table: Table; look: Look; rows?: number; height?: number }) {
  // Times in order, whatever the question said.
  const byTime = useMemo(() => (look === 'line' && table.rows.every((r) => isTime(r[0])) ? [...table.rows].sort((a, b) => readWall(String(a[0])) - readWall(String(b[0]))) : null), [table, look]);
  const chart = useMemo(() => (byTime ? {
    times: byTime.map((r) => readWall(String(r[0]))),
    curves: table.columns.slice(1, 6).map((name, i) => ({ key: `c${i}`, name, data: byTime.map((r) => Number(r[i + 1]) || 0), colour: (i + 1) as Colour })),
  } : null), [byTime, table]);
  if (!table.rows.length) return <Nothing title={t('No rows')} />;
  if (look === 'number') return <Text size="3xl" weight="bold" className="tabular-nums">{show(table.rows[0]![0])}</Text>;
  if (look === 'bars') {
    return <Bars bars={table.rows.slice(0, 30).map((r, i) => ({ id: String(i), name: show(r[0]) || t('(none)'), value: Number(r[1]) || 0, shown: show(r[1]) }))} />;
  }
  if (look === 'line') {
    if (!chart || !chart.curves.length) return <Nothing title={t('No times to draw')}>{t('A line needs a time in the first column and numbers in the others.')}</Nothing>;
    const whole = chart.curves.every((c) => c.data.every(Number.isInteger));
    return <TimeChart curves={chart.curves} times={chart.times} whole={whole} format={show} height={height} nameOf={(at) => new Date(at).toISOString().slice(0, 16).replace('T', ', ').replace(', 00:00', '')} label={table.columns.slice(1).join(', ')} />;
  }
  return <TableView table={table} rows={rows} />;
}

export function StatusBadge({ tone, children }: { tone: 'good' | 'bad' | 'plain' | 'warn'; children: string }) {
  const variant = ({ good: 'success', bad: 'destructive', plain: 'secondary', warn: 'warning' } as const)[tone];
  // On its own, a badge goes to the top of its row.
  return <View className="justify-center"><Badge variant={variant}>{children}</Badge></View>;
}
