import { Button } from 'panelui-native/components/button';
import { Item } from 'panelui-native/components/item';
import { Text } from 'panelui-native/primitives/text';
import { Textarea } from 'panelui-native/components/textarea';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { bestLook, SqlView, type Look } from '@/components/answers.tsx';
import { Answer, Page, Section, useWide } from '@/components/page.tsx';
import { Keep } from '@/components/saved.tsx';
import { Segments } from '@/components/segments.tsx';
import { useSql } from '@/lib/data.tsx';
import { pretty } from '@/lib/format.ts';
import { sqlInsight } from '@/lib/insights.ts';
import { useParams } from '@/lib/params.ts';

const EXAMPLES: { name: string; sql: string }[] = [
  { name: 'Visitors each day', sql: "SELECT toDate(timestamp) AS day, uniq(person_id) AS visitors\nFROM events\nWHERE event = '$pageview' AND timestamp > now() - INTERVAL 30 DAY\nGROUP BY day\nORDER BY day" },
  { name: 'Events by name', sql: 'SELECT event, count() AS times\nFROM events\nWHERE timestamp > now() - INTERVAL 7 DAY\nGROUP BY event\nORDER BY times DESC' },
  { name: 'Slowest pages', sql: "SELECT properties.$pathname AS page, quantile(0.75)(properties.$web_vitals_LCP_value) AS ms, count() AS times\nFROM events\nWHERE event = '$web_vitals' AND properties.$web_vitals_LCP_value IS NOT NULL\nGROUP BY page\nORDER BY ms DESC\nLIMIT 20" },
  { name: 'Newest events', sql: 'SELECT timestamp, event, distinct_id, properties.$pathname\nFROM events\nORDER BY timestamp DESC\nLIMIT 50' },
];
const LOOK_NAMES: { id: Look; label: string }[] = [{ id: 'table', label: 'Table' }, { id: 'line', label: 'Line' }, { id: 'bars', label: 'Bars' }, { id: 'number', label: 'Number' }];

export default function Sql() {
  const { one, set } = useParams();
  const asked = one('q');
  const wide = useWide();
  const [text, setText] = useState(asked || EXAMPLES[0]!.sql);
  const [last, setLast] = useState(asked);
  // Another link to this page while it is open.
  if (asked !== last) { setLast(asked); if (asked) setText(asked); }
  const [look, setLook] = useState<Look | null>(null);
  const answer = useSql(asked, { enabled: asked !== '', keep: false });
  const ask = (sql: string) => {
    setLook(null);
    setText(sql);
    if (sql.trim() === asked) void answer.refetch();
    else set({ q: sql.trim() });
  };
  const shown = look ?? (answer.data ? bestLook(answer.data) : 'table');
  return (
    <Page title="SQL" about="Ask anything about your events, in the same SQL as in PostHog">
      <View className={wide ? 'flex-row items-start gap-4' : 'gap-4'}>
        <View className={wide ? 'min-w-0 flex-1 gap-3' : 'gap-3'}>
          <Textarea
            value={text} onChangeText={setText} rows={8} autoGrow maxRows={24} accessibilityLabel="Question in SQL" autoCapitalize="none" autoCorrect={false} spellCheck={false}
            style={{ fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, Menlo, Consolas, monospace' }), fontSize: 14 }}
            onKeyPress={(e) => { const k = e.nativeEvent as { key: string; metaKey?: boolean; ctrlKey?: boolean }; if (k.key === 'Enter' && (k.metaKey || k.ctrlKey)) ask(text); }}
          />
          <View className="flex-row items-center gap-3">
            <Button size="sm" loading={answer.isFetching} disabled={!text.trim()} onPress={() => ask(text)}>Run</Button>
            {wide && Platform.OS === 'web' ? <Text size="sm" muted>or Ctrl + Enter</Text> : null}
          </View>
        </View>
        <Section title="Examples" className={wide ? 'w-64 grow-0' : ''}>
          <View className="-mx-2">
            {EXAMPLES.map((e) => <Item key={e.name} size="sm" onPress={() => ask(e.sql)}><Item.Content><Item.Title>{e.name}</Item.Title></Item.Content></Item>)}
          </View>
        </Section>
      </View>
      {asked ? (
        <Section
          title="Answer"
          about={answer.data ? `${pretty(answer.data.rows.length)}${answer.data.more ? ' or more' : ''} rows from ${pretty(answer.data.read)} events in ${Math.max(1, Math.round(answer.data.seconds * 1000))} ms` : undefined}
          action={<Keep name="A question" query={sqlInsight(asked, shown)} />}
        >
          <Answer of={answer} height={240}>
            {(t) => (
              <View className="gap-4">
                <Segments of={LOOK_NAMES} value={shown} onPick={setLook} label="Show as" width={320} />
                <SqlView table={t} look={shown} rows={500} height={300} />
              </View>
            )}
          </Answer>
        </Section>
      ) : null}
    </Page>
  );
}
