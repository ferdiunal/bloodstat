import { useRouter } from 'expo-router';
import { Card } from 'panelui-native/components/card';
import { Kpi } from 'panelui-native/components/kpi';
import { Text } from 'panelui-native/primitives/text';
import { useMemo, useState } from 'react';
import { Pressable } from 'react-native';
import { TimeChart, WeekChart } from '@/components/charts.tsx';
import { Bars } from '@/components/lists.tsx';
import { Actions, Answer, Columns, Page, RangeTabs, Section, useWide } from '@/components/page.tsx';
import { SavedCard, useSaved } from '@/components/saved.tsx';
import { useScope, type Scope } from '@/components/scope.tsx';
import { useSpan, useSql, useView } from '@/lib/data.tsx';
import { length, percent, pointName, pretty, short, valueName } from '@/lib/format.ts';
import { t } from '@/lib/i18n.ts';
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
        {moved === null ? <Text size="sm" muted>{' '}</Text> : <Kpi.Trend className="self-start" value={moved} format={(v) => `${v > 0 ? '+' : ''}${percent(v / 100)}`} accessibilityLabel={moved > 0 ? t('{share} more than before', { share: percent(moved / 100) }) : t('{share} less than before', { share: percent(-moved / 100) })} threshold={0.05} />}
      </Kpi>
    </Card>
  );
  return onPress ? <Pressable accessibilityRole="button" aria-selected={!!on} onPress={onPress} className="active:opacity-70">{body}</Pressable> : body;
}

function Top({ name, title, only, where, scope }: { name: string; title: string; only: string; where: string; scope: Scope }) {
  const answer = useSql(topSql(name, where + only));
  return (
    <Section title={title} action={<Text size="sm" muted>{t('Visitors')}</Text>}>
      <Answer of={answer} height={276} isEmpty={(x) => x.rows.length === 0}>
        {(x) => (
          <Bars
            bars={x.rows.map(([v, n]) => {
              const value = v === null ? null : String(v);
              return { id: String(value), name: valueName(name, value), value: Number(n), shown: pretty(Number(n)), on: scope.isOn(name, value) };
            })}
            onPress={(b) => scope.toggle(name, b.id === 'null' ? null : b.id)}
          />
        )}
      </Answer>
    </Section>
  );
}

function Chart({ metric, span, now, before }: { metric: Metric; span: Span; now: string; before: string | null }) {
  const { sql } = METRICS[metric];
  const label = t(METRICS[metric].label);
  const these = useSql(pointsSql(span, sql, now));
  const those = useSql(pointsSql(span, sql, before ?? 'false'), { enabled: before !== null });
  const times = useMemo(() => Array.from({ length: span.points }, (_, i) => span.start + i * span.step), [span]);
  const curves = useMemo(() => {
    const out = [{ key: 'now', name: label, data: fillPoints(span, these.data?.rows ?? []), colour: 1 as const, quiet: false }];
    if (before !== null && those.data) {
      // Measured on the clock, so that a midnight stays a midnight when the clocks changed in between.
      const back = toWall(span.from, span.zone) - toWall(span.from - (span.now - span.from), span.zone);
      out.push({ key: 'before', name: t('The time before'), data: fillPoints(span, those.data.rows, 1, Math.round(back / span.step) * span.step), colour: 1 as const, quiet: true });
    }
    return out;
  }, [span, these.data, those.data, before, label]);
  return (
    <Answer of={these} height={284}>
      {() => <TimeChart curves={curves} times={times} nameOf={(at) => pointName(at, span.step)} open label={t('{number} over time', { number: label })} />}
    </Answer>
  );
}

export default function Overview() {
  const { range } = useView();
  const scope = useScope();
  const span = useSpan();
  const [metric, setMetric] = useState<Metric>('visitors');
  const wide = useWide();
  const router = useRouter();
  const saved = useSaved();
  const where = useMemo(() => periods(span, scope.sql), [span, scope.sql]);
  const has = where.before !== null;

  const totals = useSql(totalsSql(where.now));
  const totalsBefore = useSql(totalsSql(where.before ?? 'false'), { enabled: has });
  const visits = useSql(visitsSql(where.time, scope.sql));
  const visitsBefore = useSql(visitsSql(where.timeBefore ?? 'false', scope.sql), { enabled: has });
  const clock = useSql(clockSql(where.now));

  const n = (of: typeof totals, i: number): number => Number(of.data?.rows[0]?.[i] ?? 0);
  const old = (of: typeof totals, i: number): number | undefined => (has && of.data ? n(of, i) : undefined);
  const metrics = Object.keys(METRICS) as Metric[];

  return (
    <Page title={t('Overview')} about={t(RANGES.find((r) => r.id === range)!.label)} actions={<Actions>{scope.button}<RangeTabs /></Actions>}>
      {scope.box}
      <Answer of={totals} height={wide ? 124 : 400}>
        {() => (
          <Columns min={wide ? 168 : 150}>
            {metrics.map((id, i) => (
              <Tile key={id} title={t(METRICS[id].label)} value={short(n(totals, i))} moved={change(n(totals, i), old(totalsBefore, i))} on={metric === id} onPress={() => setMetric(id)} />
            ))}
            <Tile title={t('Per visit')} value={visits.data ? length(n(visits, 1)) : ' '} moved={change(n(visits, 1), old(visitsBefore, 1))} />
            <Tile title={t('Left at once')} value={visits.data ? percent(n(visits, 2)) : ' '} moved={change(n(visits, 2), old(visitsBefore, 2))} good="down" />
          </Columns>
        )}
      </Answer>
      <Section title={t(METRICS[metric].label)}>
        <Chart metric={metric} span={span} now={where.now} before={where.before} />
      </Section>
      <Columns min={320}>
        {TOP_LISTS.map((l) => <Top key={l.key} name={l.key} title={t(l.title)} only={l.only} where={where.now} scope={scope} />)}
      </Columns>
      <Columns min={480}>
        <Section title={t('Hours of the week')} about={t('Visitors, in {zone}', { zone: span.zone.replaceAll('_', ' ') })}>
          <Answer of={clock} height={220} isEmpty={(x) => x.rows.length === 0}>{(x) => <WeekChart rows={x.rows} unit={t('visitors')} />}</Answer>
        </Section>
        {saved.map((c) => <SavedCard key={c.id} chart={c} onOpen={(href) => router.navigate(href as never)} />)}
      </Columns>
    </Page>
  );
}
