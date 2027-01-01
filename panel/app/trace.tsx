import { useRouter } from 'expo-router';
import { Alert } from 'panelui-native/components/alert';
import { Button } from 'panelui-native/components/button';
import { Text } from 'panelui-native/primitives/text';
import { useMemo } from 'react';
import { View } from 'react-native';
import { shortId, useClock } from '@/components/events.tsx';
import { Answer, Gone, Page, Section } from '@/components/page.tsx';
import { useRecorded } from '@/components/recorded.ts';
import { useSql } from '@/lib/data.tsx';
import { counted, dollars, eventName, pretty, seconds } from '@/lib/format.ts';
import { m, t } from '@/lib/i18n.ts';
import { pageOf } from '@/lib/pages.ts';
import { useParams } from '@/lib/params.ts';
import { quote } from '@/lib/sql.ts';
import { nameIn, stepOf, type Turn } from '@/lib/trace.ts';

const MOST = 200;
/** A prompt can be a whole book. */
const LONG = 6000;
const ROLES: Record<string, string> = { user: m('Person'), assistant: m('Model'), system: m('Instructions'), developer: m('Instructions'), tool: m('Tool') };

function Said({ turn }: { turn: Turn }) {
  const out = turn.role === 'assistant';
  return (
    <View className={`gap-1 rounded-lg p-3 ${out ? 'bg-primary/10' : 'bg-muted'}`}>
      <Text size="sm" weight="semibold">{turn.role in ROLES ? t(ROLES[turn.role]!) : turn.role}</Text>
      <Text size="sm" selectable>{turn.words.length > LONG ? `${turn.words.slice(0, LONG)}…` : turn.words}</Text>
    </View>
  );
}

/** What somebody and an AI model said to each other, step by step. */
export default function TracePage() {
  const id = useParams().one('id');
  const router = useRouter();
  const clock = useClock();
  const answer = useSql(`SELECT event, uuid, properties, distinct_id, $session_id, toUnixTimestamp64Milli(timestamp) FROM events WHERE properties.$ai_trace_id = ${quote(id)} ORDER BY timestamp, uuid LIMIT ${MOST}`, { keep: false, enabled: !!id });
  const rows = answer.data?.rows;
  const steps = useMemo(() => (rows ?? []).map((r) => stepOf(String(r[0]), String(r[1]), r[2])).filter((s) => s !== null), [rows]);
  const first = rows?.[0];
  const who = first ? String(first[3]) : '';
  const visit = first?.[4] ? String(first[4]) : null;
  const recorded = useRecorded([visit]);
  const back = { title: t('AI costs'), href: '/ai' };
  if (!id || (rows && !rows.length)) return <Gone title={t("This conversation isn't here")} back={back} />;
  const calls = steps.filter((s) => s.event !== '$ai_span').length;
  const cost = steps.reduce((sum, s) => sum + (s.cost ?? 0), 0);
  return (
    <Page
      title={(rows && nameIn(rows.map((r) => [String(r[0]), r[2]]))) || t('Conversation')} back={back}
      about={first ? [clock(Number(first[5])), shortId(who), counted(calls, m('{n} call'), m('{n} calls')), dollars(cost)].join(', ') : ' '}
      actions={first ? (
        <View className="flex-row flex-wrap gap-2">
          {visit && recorded.has(visit) ? <Button size="sm" onPress={() => router.push(pageOf('/replay', visit, { at: String(Number(first[5])) }) as never)}>{t('Watch the visit')}</Button> : null}
          <Button size="sm" variant="outline" onPress={() => router.push(pageOf('/person', who) as never)}>{t('About this person')}</Button>
        </View>
      ) : null}
    >
      <Answer of={answer} height={500}>
        {(x) => (
          <View className="max-w-[900px] gap-4">
            {steps.map((s) => (
              <Section
                key={s.id} title={s.name ?? eventName(s.event)}
                about={[
                  s.input === null ? '' : t('{n} tokens in', { n: pretty(s.input) }), s.output === null ? '' : t('{n} tokens out', { n: pretty(s.output) }),
                  s.seconds === null ? '' : seconds(s.seconds), s.cost === null ? '' : dollars(s.cost),
                ].filter(Boolean).join(', ')}
                action={<Button size="sm" variant="ghost" onPress={() => router.push(pageOf('/event', s.id) as never)}>{t('All of it')}</Button>}
              >
                {s.turns.length ? <View className="gap-2">{s.turns.map((turn, i) => <Said key={i} turn={turn} />)}</View> : null}
                {s.error === null ? null : <Alert variant="destructive"><Alert.Indicator /><Alert.Content><Alert.Title>{t('Failed')}</Alert.Title>{s.error ? <Alert.Description>{s.error.slice(0, 2000)}</Alert.Description> : null}</Alert.Content></Alert>}
              </Section>
            ))}
            {x.rows.length >= MOST ? <Text size="sm" muted>{t('These are the first {n} steps.', { n: MOST })}</Text> : null}
          </View>
        )}
      </Answer>
    </Page>
  );
}
