import { useRouter } from 'expo-router';
import { CodeBlock } from 'panelui-native/components/code-block';
import { Text } from 'panelui-native/primitives/text';
import { useMemo } from 'react';
import { View } from 'react-native';
import { TableView } from '@/components/answers.tsx';
import { TimeChart } from '@/components/charts.tsx';
import { shortId, useClock } from '@/components/events.tsx';
import { Bars, Figure } from '@/components/lists.tsx';
import { Actions, Answer, Columns, Nothing, Page, RangeTabs, Section } from '@/components/page.tsx';
import { useScope } from '@/components/scope.tsx';
import type { Table } from '@/lib/api.ts';
import { useSpan, useSql, useView } from '@/lib/data.tsx';
import { dollars, pointName, pretty, seconds, short } from '@/lib/format.ts';
import { t } from '@/lib/i18n.ts';
import { pageOf } from '@/lib/pages.ts';
import { fillPoints, periods, pointsSql } from '@/lib/sql.ts';

// The same questions as in ../src/ai.blood.
const CALL = "event IN ('$ai_generation', '$ai_embedding')";
const COST = 'sum(toFloat(properties.$ai_total_cost_usd))';

const SETUP = `import OpenAI from 'openai'
import { PostHog } from 'posthog-node'
import { wrapOpenAI } from '@posthog/ai/openai'

const posthog = new PostHog(token, { host })
const openai = wrapOpenAI(new OpenAI({ apiKey }), { posthog })`;

export default function Ai() {
  const span = useSpan();
  const { range } = useView();
  const clock = useClock();
  const scope = useScope();
  const router = useRouter();
  const where = `${CALL} AND ${periods(span, scope.sql).now}`;
  const sums = useSql(`SELECT ${COST}, count(), sum(toFloat(properties.$ai_input_tokens)), sum(toFloat(properties.$ai_output_tokens)), quantile(0.5)(toFloat(properties.$ai_latency)), countIf(toString(properties.$ai_is_error) = 'true'), countIf(properties.$ai_total_cost_usd IS NULL) FROM events WHERE ${where}`);
  const n = (i: number) => Number(sums.data?.rows[0]?.[i] ?? 0);
  const some = n(1) > 0;
  const points = useSql(pointsSql(span, COST, where), { enabled: some });
  const top = (column: string) => `SELECT ${column} AS name, ${COST} AS cost, count() AS calls FROM events WHERE ${where} GROUP BY name ORDER BY cost DESC, calls DESC LIMIT 8`;
  const models = useSql(top('properties.$ai_model'), { enabled: some });
  const people = useSql(top('distinct_id'), { enabled: some });
  const calls = useSql(`SELECT toUnixTimestamp64Milli(timestamp), person.properties.name, distinct_id, properties.$ai_model, properties.$ai_input_tokens, properties.$ai_output_tokens, properties.$ai_latency, properties.$ai_total_cost_usd, toString(properties.$ai_is_error), properties.$ai_trace_id, uuid FROM events WHERE ${where} ORDER BY timestamp DESC LIMIT 60`, { enabled: some });
  const times = useMemo(() => Array.from({ length: span.points }, (_, i) => span.start + i * span.step), [span]);
  const curves = useMemo(() => [{ key: 'cost', name: t('spent'), data: fillPoints(span, points.data?.rows ?? []), colour: 1 as const }], [span, points.data]);
  const bars = (answer: Table, column: string, nameOf: (s: string) => string) => answer.rows.map(([v, cost, times]) => {
    const id = v === null ? '' : String(v);
    return { id, name: nameOf(id) || t('(none)'), about: `${pretty(Number(times))}×`, value: Number(cost), shown: dollars(Number(cost)), on: scope.isOn(column, id || null) };
  });
  const list = useMemo<Table | null>(() => (calls.data ? {
    ...calls.data, columns: [t('When'), t('Person'), t('Model'), t('Tokens in'), t('Tokens out'), t('Wait'), t('Cost'), ''],
    rows: calls.data.rows.map((r) => [clock(Number(r[0])), r[1] ?? shortId(String(r[2])), r[3], r[4], r[5], r[6] === null ? null : seconds(Number(r[6])), r[7] === null ? null : dollars(Number(r[7])), r[8] === 'true' ? t('Failed') : '']),
  } : null), [calls.data]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Page title={t('AI costs')} about={t("What your app's calls to AI models cost")} actions={<Actions>{scope.button}<RangeTabs /></Actions>}>
      {scope.box}
      <Answer
        of={sums} height={400} isEmpty={(x) => Number(x.rows[0]?.[1] ?? 0) === 0}
        empty={range !== 'all' || scope.sql ? <Section><Nothing title={scope.sql ? t('Nothing fits') : t('No calls in this period')} /></Section> : (
          <Section title={t('No calls yet')} about={t("Let PostHog's library wrap the client that you use. There is one for Anthropic, Gemini, LangChain and the Vercel AI SDK too, and for Python.")}>
            <CodeBlock language="js" code={SETUP} />
          </Section>
        )}
      >
        {() => (
          <View className="gap-4">
            <Section>
              <View className="flex-row flex-wrap gap-x-10 gap-y-4">
                <Figure value={dollars(n(0))} name={t('spent')} /><Figure value={short(n(1))} name={t('calls')} /><Figure value={short(n(2))} name={t('tokens in')} />
                <Figure value={short(n(3))} name={t('tokens out')} /><Figure value={seconds(n(4))} name={t('usual wait')} /><Figure value={pretty(n(5))} name={t('failed')} />
              </View>
              {n(6) > 0 ? <Text size="sm" muted>{t('{n} calls came without a price, so they count as $0.', { n: pretty(n(6)) })}</Text> : null}
            </Section>
            <Section title={t('Spent')}>
              <Answer of={points} height={240}>{() => <TimeChart height={240} curves={curves} times={times} whole={false} format={dollars} nameOf={(at) => pointName(at, span.step)} open label={t('Cost over time')} />}</Answer>
            </Section>
            <Columns min={340}>
              <Section title={t('Models')}><Answer of={models} height={200}>{(x) => <Bars bars={bars(x, '$ai_model', (s) => s)} onPress={(b) => scope.toggle('$ai_model', b.id || null)} />}</Answer></Section>
              <Section title={t('People')}><Answer of={people} height={200}>{(x) => <Bars bars={bars(x, 'distinct_id', shortId)} onPress={(b) => scope.toggle('distinct_id', b.id || null)} />}</Answer></Section>
            </Columns>
            <Section title={t('Newest calls')}><Answer of={calls} height={400}>{(x) => (list ? <TableView table={list} onOpen={(i) => { const r = x.rows[i]!; router.push((r[9] ? pageOf('/trace', String(r[9])) : pageOf('/event', String(r[10]))) as never); }} /> : null)}</Answer></Section>
          </View>
        )}
      </Answer>
    </Page>
  );
}
