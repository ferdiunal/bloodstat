import { Chip } from 'panelui-native/components/chip';
import { CodeBlock } from 'panelui-native/components/code-block';
import { Text } from 'panelui-native/primitives/text';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { TableView } from '@/components/answers.tsx';
import { TimeChart } from '@/components/charts.tsx';
import { shortId, useClock } from '@/components/events.tsx';
import { Bars, Figure } from '@/components/lists.tsx';
import { Answer, Columns, Nothing, Page, RangeTabs, Section } from '@/components/page.tsx';
import type { Table } from '@/lib/api.ts';
import { useSpan, useSql, useView } from '@/lib/data.tsx';
import { dollars, pointName, pretty, short } from '@/lib/format.ts';
import { fillPoints, periods, pointsSql, quote } from '@/lib/sql.ts';

// The same questions as in ../src/ai.blood.
const CALL = "event IN ('$ai_generation', '$ai_embedding')";
const COST = 'sum(toFloat(properties.$ai_total_cost_usd))';

const SETUP = `import OpenAI from 'openai'
import { PostHog } from 'posthog-node'
import { wrapOpenAI } from '@posthog/ai/openai'

const posthog = new PostHog(token, { host })
const openai = wrapOpenAI(new OpenAI({ apiKey }), { posthog })`;

const seconds = (s: number): string => (s < 10 ? `${Math.round(s * 10) / 10} s` : `${Math.round(s)} s`);

export default function Ai() {
  const span = useSpan();
  const { range } = useView();
  const clock = useClock();
  const [model, setModel] = useState<string | null>(null);
  const [who, setWho] = useState<string | null>(null);
  const where = `${CALL} AND ${periods(span, []).now}${model === null ? '' : ` AND properties.$ai_model = ${quote(model)}`}${who === null ? '' : ` AND distinct_id = ${quote(who)}`}`;
  const sums = useSql(`SELECT ${COST}, count(), sum(toFloat(properties.$ai_input_tokens)), sum(toFloat(properties.$ai_output_tokens)), quantile(0.5)(toFloat(properties.$ai_latency)), countIf(toString(properties.$ai_is_error) = 'true'), countIf(properties.$ai_total_cost_usd IS NULL) FROM events WHERE ${where}`);
  const n = (i: number) => Number(sums.data?.rows[0]?.[i] ?? 0);
  const some = n(1) > 0;
  const points = useSql(pointsSql(span, COST, where), { enabled: some });
  const top = (column: string) => `SELECT ${column} AS name, ${COST} AS cost, count() AS calls FROM events WHERE ${where} GROUP BY name ORDER BY cost DESC, calls DESC LIMIT 8`;
  const models = useSql(top('properties.$ai_model'), { enabled: some });
  const people = useSql(top('distinct_id'), { enabled: some });
  const calls = useSql(`SELECT toUnixTimestamp64Milli(timestamp), person.properties.name, distinct_id, properties.$ai_model, properties.$ai_input_tokens, properties.$ai_output_tokens, properties.$ai_latency, properties.$ai_total_cost_usd, toString(properties.$ai_is_error) FROM events WHERE ${where} ORDER BY timestamp DESC LIMIT 60`, { enabled: some });
  const times = useMemo(() => Array.from({ length: span.points }, (_, i) => span.start + i * span.step), [span]);
  const curves = useMemo(() => [{ key: 'cost', name: 'spent', data: fillPoints(span, points.data?.rows ?? []), colour: 1 as const }], [span, points.data]);
  const bars = (t: Table, chosen: string | null, nameOf: (s: string) => string) => t.rows.map(([v, cost, times]) => {
    const id = v === null ? '' : String(v);
    return { id, name: nameOf(id) || '(none)', about: `${pretty(Number(times))}×`, value: Number(cost), shown: dollars(Number(cost)), on: chosen === id };
  });
  const list = useMemo<Table | null>(() => (calls.data ? {
    ...calls.data, columns: ['When', 'Person', 'Model', 'Tokens in', 'Tokens out', 'Wait', 'Cost', ''],
    rows: calls.data.rows.map((r) => [clock(Number(r[0])), r[1] ?? shortId(String(r[2])), r[3], r[4], r[5], r[6] === null ? null : seconds(Number(r[6])), r[7] === null ? null : dollars(Number(r[7])), r[8] === 'true' ? 'Failed' : '']),
  } : null), [calls.data]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Page title="AI costs" about="What your app's calls to AI models cost" actions={<RangeTabs />}>
      {model !== null || who !== null ? (
        <View className="flex-row flex-wrap gap-2">
          {model !== null ? <Chip onClose={() => setModel(null)}>{`Model: ${model || '(none)'}`}</Chip> : null}
          {who !== null ? <Chip onClose={() => setWho(null)}>{`Person: ${shortId(who)}`}</Chip> : null}
        </View>
      ) : null}
      <Answer
        of={sums} height={400} isEmpty={(t) => Number(t.rows[0]?.[1] ?? 0) === 0}
        empty={range !== 'all' ? <Section><Nothing title="No calls in this period" /></Section> : (
          <Section title="No calls yet" about="Let PostHog's library wrap the client that you use. There is one for Anthropic, Gemini, LangChain and the Vercel AI SDK too, and for Python.">
            <CodeBlock language="js" code={SETUP} />
          </Section>
        )}
      >
        {() => (
          <View className="gap-4">
            <Section>
              <View className="flex-row flex-wrap gap-x-10 gap-y-4">
                <Figure value={dollars(n(0))} name="spent" /><Figure value={short(n(1))} name="calls" /><Figure value={short(n(2))} name="tokens in" />
                <Figure value={short(n(3))} name="tokens out" /><Figure value={seconds(n(4))} name="usual wait" /><Figure value={pretty(n(5))} name="failed" />
              </View>
              {n(6) > 0 ? <Text size="sm" muted>{`${pretty(n(6))} calls came without a price, so they count as $0.`}</Text> : null}
            </Section>
            <Section title="Spent">
              <Answer of={points} height={240}>{() => <TimeChart height={240} curves={curves} times={times} whole={false} format={dollars} nameOf={(t) => pointName(t, span.step)} open label="Cost over time" />}</Answer>
            </Section>
            <Columns min={340}>
              <Section title="Models"><Answer of={models} height={200}>{(t) => <Bars bars={bars(t, model, (s) => s)} onPress={(b) => setModel(model === b.id ? null : b.id)} />}</Answer></Section>
              <Section title="People"><Answer of={people} height={200}>{(t) => <Bars bars={bars(t, who, shortId)} onPress={(b) => setWho(who === b.id ? null : b.id)} />}</Answer></Section>
            </Columns>
            <Section title="Newest calls"><Answer of={calls} height={400}>{() => (list ? <TableView table={list} /> : null)}</Answer></Section>
          </View>
        )}
      </Answer>
    </Page>
  );
}
