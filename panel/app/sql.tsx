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
import { m, said, t } from '@/lib/i18n.ts';
import { sqlInsight } from '@/lib/insights.ts';
import { useParams } from '@/lib/params.ts';

const EXAMPLES: { name: string; sql: string }[] = [
  { name: m('Visitors each day'), sql: "SELECT toDate(timestamp) AS day, uniq(person_id) AS visitors\nFROM events\nWHERE event = '$pageview' AND timestamp > now() - INTERVAL 30 DAY\nGROUP BY day\nORDER BY day" },
  { name: m('Events by name'), sql: 'SELECT event, count() AS times\nFROM events\nWHERE timestamp > now() - INTERVAL 7 DAY\nGROUP BY event\nORDER BY times DESC' },
  { name: m('Slowest pages'), sql: "SELECT properties.$pathname AS page, quantile(0.75)(properties.$web_vitals_LCP_value) AS ms, count() AS times\nFROM events\nWHERE event = '$web_vitals' AND properties.$web_vitals_LCP_value IS NOT NULL\nGROUP BY page\nORDER BY ms DESC\nLIMIT 20" },
  { name: m('Newest events'), sql: 'SELECT timestamp, event, distinct_id, properties.$pathname\nFROM events\nORDER BY timestamp DESC\nLIMIT 50' },
];
const LOOK_NAMES: { id: Look; label: string }[] = [{ id: 'table', label: m('Table') }, { id: 'line', label: m('Line') }, { id: 'bars', label: m('Bars') }, { id: 'number', label: m('Number') }];

const ALL = m('{n} rows from {events} events in {ms} ms');
const MORE = m('{n} or more rows from {events} events in {ms} ms');

export default function Sql() {
  const { one, set } = useParams();
  const asked = one('q');
  const wide = useWide();
  const [text, setText] = useState(asked || EXAMPLES[0]!.sql);
  const [last, setLast] = useState(asked);
  // Another link to this page while it is open.
  if (asked !== last) { setLast(asked); if (asked) setText(asked); }
  const [look, setLook] = useState<Look | null>(LOOK_NAMES.find((x) => x.id === one('as'))?.id ?? null);
  const answer = useSql(asked, { enabled: asked !== '', keep: false });
  const ask = (sql: string) => {
    setLook(null);
    setText(sql);
    if (sql.trim() === asked) void answer.refetch();
    else set({ q: sql.trim() });
  };
  const shown = look ?? (answer.data ? bestLook(answer.data) : 'table');
  return (
    <Page title="SQL" about={t('Ask anything about your events, in the same SQL as in PostHog')}>
      <View className={wide ? 'flex-row items-start gap-4' : 'gap-4'}>
        <View className={wide ? 'min-w-0 flex-1 gap-3' : 'gap-3'}>
          <Textarea
            value={text} onChangeText={setText} rows={8} autoGrow maxRows={24} accessibilityLabel={t('Question in SQL')} autoCapitalize="none" autoCorrect={false} spellCheck={false}
            style={{ fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, Menlo, Consolas, monospace' }), fontSize: 14 }}
            onKeyPress={(e) => { const k = e.nativeEvent as { key: string; metaKey?: boolean; ctrlKey?: boolean }; if (k.key === 'Enter' && (k.metaKey || k.ctrlKey)) ask(text); }}
          />
          <View className="flex-row items-center gap-3">
            <Button size="sm" loading={answer.isFetching} disabled={!text.trim()} onPress={() => ask(text)}>{t('Run')}</Button>
            {wide && Platform.OS === 'web' ? <Text size="sm" muted>{t('or Ctrl + Enter')}</Text> : null}
          </View>
        </View>
        <Section title={t('Examples')} className={wide ? 'w-64 grow-0' : ''}>
          <View className="-mx-2">
            {EXAMPLES.map((e) => <Item key={e.name} size="sm" onPress={() => ask(e.sql)}><Item.Content><Item.Title>{t(e.name)}</Item.Title></Item.Content></Item>)}
          </View>
        </Section>
      </View>
      {asked ? (
        <Section
          title={t('Answer')}
          about={answer.data ? t(answer.data.more ? MORE : ALL, { n: pretty(answer.data.rows.length), events: pretty(answer.data.read), ms: pretty(Math.max(1, answer.data.seconds * 1000)) }) : undefined}
          action={<Keep name={t('A question')} query={sqlInsight(asked, shown)} />}
        >
          <Answer of={answer} height={240}>
            {(x) => (
              <View className="gap-4">
                <Segments of={said(LOOK_NAMES)} value={shown} onPick={setLook} label={t('Show as')} width={320} />
                <SqlView table={x} look={shown} rows={500} height={300} />
              </View>
            )}
          </Answer>
        </Section>
      ) : null}
    </Page>
  );
}
