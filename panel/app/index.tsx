import { useRouter } from 'expo-router';
import { Card } from 'panelui-native/components/card';
import { Chip } from 'panelui-native/components/chip';
import { Kpi } from 'panelui-native/components/kpi';
import { Text } from 'panelui-native/primitives/text';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { TimeChart, WeekChart } from '@/components/charts.tsx';
import { Bars } from '@/components/lists.tsx';
import { Answer, Columns, Page, RangeTabs, Section, useWide } from '@/components/page.tsx';
import { SavedCard, useSaved } from '@/components/saved.tsx';
import { useSpan, useSql, useView } from '@/lib/data.tsx';
import { keyName, length, percent, pointName, pretty, short, valueName } from '@/lib/format.ts';
import { useParams } from '@/lib/params.ts';
import { clockSql, fillPoints, METRICS, periods, pointsSql, TOP_LISTS, topSql, totalsSql, visitsSql, type Metric } from '@/lib/sql.ts';
import { RANGES, toWall, type Span } from '@/lib/time.ts';

/** How much a number moved, in percent. Null where there is nothing to compare with. */
const change = (now: number, before: number | undefined): number | null => (before ? ((now - before) / before) * 100 : null);

interface TileProps { title: string; value: string; moved: number | null; good?: 'up' | 'down'; on?: boolean; onPress?: () => void }

function Tile({ title, value, moved, good = 'up', on, onPress }: TileProps) {
  const body = (
    <Card className={`grow ${on ? 'border-primary' : ''}`}>
      <Kpi surface={false} className="gap-1 p-4" goodDirection={good}>
        <Kpi.Title>{title}</Kpi.Title>
        <Kpi.Value>{value}</Kpi.Value>
        {moved === null ? <Text size="sm" muted>{' '}</Text> : <Kpi.Trend className="self-start" value={moved} format={(v) => `${v > 0 ? '+' : ''}${Math.abs(v) < 10 ? v.toFixed(1) : Math.round(v)}%`} threshold={0.05} />}
      </Kpi>
    </Card>
  );
  return onPress ? <Pressable accessibilityRole="button" aria-selected={!!on} onPress={onPress} className="active:opacity-70">{body}</Pressable> : body;
}

function Top({ name, title, only, where }: { name: string; title: string; only: string; where: string }) {
  const { filters, toggleFilter } = useView();
  const answer = useSql(topSql(name, where + only));
  return (
    <Section title={title} action={<Text size="sm" muted>Visitors</Text>}>
      <Answer of={answer} height={276} isEmpty={(t) => t.rows.length === 0}>
        {(t) => (
          <Bars
            bars={t.rows.map(([v, n]) => {
              const value = v === null ? null : String(v);
              return { id: String(value), name: valueName(name, value), value: Number(n), shown: pretty(Number(n)), on: filters.some((f) => f.key === name && f.value === value) };
            })}
            onPress={(b) => toggleFilter({ key: name, value: b.id === 'null' ? null : b.id })}
          />
        )}
      </Answer>
    </Section>
  );
}

function Chart({ metric, span, now, before }: { metric: Metric; span: Span; now: string; before: string | null }) {
  const { label, sql } = METRICS[metric];
  const these = useSql(pointsSql(span, sql, now));
  const those = useSql(pointsSql(span, sql, before ?? 'false'), { enabled: before !== null });
  const times = useMemo(() => Array.from({ length: span.points }, (_, i) => span.start + i * span.step), [span]);
  const curves = useMemo(() => {
    const out = [{ key: 'now', name: label, data: fillPoints(span, these.data?.rows ?? []), colour: 1 as const, quiet: false }];
    if (before !== null && those.data) {
      // Measured on the clock, so that a midnight stays a midnight when the clocks changed in between.
      const back = toWall(span.from, span.zone) - toWall(span.from - (span.now - span.from), span.zone);
      out.push({ key: 'before', name: 'The time before', data: fillPoints(span, those.data.rows, 1, Math.round(back / span.step) * span.step), colour: 1 as const, quiet: true });
    }
    return out;
  }, [span, these.data, those.data, before, label]);
  return (
    <Answer of={these} height={284}>
      {() => <TimeChart curves={curves} times={times} nameOf={(t) => pointName(t, span.step)} open label={`${label} over time`} />}
    </Answer>
  );
}

export default function Overview() {
  useParams();
  const { filters, toggleFilter, range } = useView();
  const span = useSpan();
  const [metric, setMetric] = useState<Metric>('visitors');
  const wide = useWide();
  const router = useRouter();
  const saved = useSaved();
  const where = useMemo(() => periods(span, filters), [span, filters]);
  const has = where.before !== null;

  const totals = useSql(totalsSql(where.now));
  const totalsBefore = useSql(totalsSql(where.before ?? 'false'), { enabled: has });
  const visits = useSql(visitsSql(where.now, filters));
  const visitsBefore = useSql(visitsSql(where.before ?? 'false', filters), { enabled: has });
  const clock = useSql(clockSql(where.now));

  const n = (t: typeof totals, i: number): number => Number(t.data?.rows[0]?.[i] ?? 0);
  const old = (t: typeof totals, i: number): number | undefined => (has && t.data ? n(t, i) : undefined);
  const metrics = Object.keys(METRICS) as Metric[];

  return (
    <Page title="Overview" about={RANGES.find((r) => r.id === range)?.label} actions={<RangeTabs />}>
      {filters.length ? (
        <View className="flex-row flex-wrap gap-2">
          {filters.map((f) => <Chip key={f.key} variant="default" onClose={() => toggleFilter(f)}>{`${keyName(f.key)}: ${valueName(f.key, f.value)}`}</Chip>)}
        </View>
      ) : null}
      <Answer of={totals} height={wide ? 124 : 400}>
        {() => (
          <Columns min={wide ? 168 : 150}>
            {metrics.map((m, i) => (
              <Tile key={m} title={METRICS[m].label} value={short(n(totals, i))} moved={change(n(totals, i), old(totalsBefore, i))} on={metric === m} onPress={() => setMetric(m)} />
            ))}
            <Tile title="Per visit" value={visits.data ? length(n(visits, 1)) : ' '} moved={change(n(visits, 1), old(visitsBefore, 1))} />
            <Tile title="Left at once" value={visits.data ? percent(n(visits, 2)) : ' '} moved={change(n(visits, 2), old(visitsBefore, 2))} good="down" />
          </Columns>
        )}
      </Answer>
      <Section title={METRICS[metric].label}>
        <Chart metric={metric} span={span} now={where.now} before={where.before} />
      </Section>
      <Columns min={320}>
        {TOP_LISTS.map((l) => <Top key={l.key} name={l.key} title={l.title} only={l.only} where={where.now} />)}
      </Columns>
      <Columns min={480}>
        <Section title="Hours of the week" about={`Visitors, in ${span.zone.replaceAll('_', ' ')}`}>
          <Answer of={clock} height={220} isEmpty={(t) => t.rows.length === 0}>{(t) => <WeekChart rows={t.rows} unit="visitors" />}</Answer>
        </Section>
        {saved.map((c) => <SavedCard key={c.id} chart={c} onOpen={(href) => router.navigate(href as never)} />)}
      </Columns>
    </Page>
  );
}
