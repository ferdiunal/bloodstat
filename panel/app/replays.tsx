import { useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { Text } from 'panelui-native/primitives/text';
import { useMemo } from 'react';
import { Pressable } from 'react-native';
import { useClassic } from '@/components/do.tsx';
import { shortId, useClock } from '@/components/events.tsx';
import { Row } from '@/components/lists.tsx';
import { Nothing, Page } from '@/components/page.tsx';
import { DataTable, type Col } from '@/components/table.tsx';
import type { Page as Answers, Recording } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { length, pretty } from '@/lib/format.ts';
import { t } from '@/lib/i18n.ts';
import { useTable } from '@/lib/params.ts';

// As many as Bloodstat gives at once.
const MOST = 1000;

const whoOf = (x: Recording): string => shortId(x.person?.name ?? x.distinct_id);
const pageOf = (x: Recording): string | null => x.start_url?.replace(/^https?:\/\//, '') ?? null;

export default function Replays() {
  const state = useTable();
  const play = useClassic();
  const router = useRouter();
  const clock = useClock();
  const answer = useAsk(['replays', MOST], (api, signal) => api.get<Answers<Recording> & { has_next?: boolean }>('session_recordings/', { limit: MOST, date_from: '-90d' }, signal));
  const open = (x: Recording) => play(`/replay?id=${encodeURIComponent(x.id)}`);
  const cols = useMemo<Col<Recording>[]>(() => [
    { id: 'start', title: t('Began'), kind: 'date', main: true, width: 150, value: (x) => x.start_time, cell: (x) => <Text size="sm" weight="medium" numberOfLines={1}>{clock(Date.parse(x.start_time))}</Text> },
    { id: 'person', title: t('Person'), kind: 'text', width: 220, control: true, value: whoOf, cell: (x) => (x.person?.id ? <Pressable accessibilityRole="link" onPress={() => router.push(`/people/${x.person!.id}` as never)} className="min-w-0 shrink active:opacity-60"><Text size="sm" numberOfLines={1} className="underline">{whoOf(x)}</Text></Pressable> : <Text size="sm" numberOfLines={1}>{whoOf(x)}</Text>) },
    { id: 'page', title: t('First page'), kind: 'text', value: pageOf },
    { id: 'length', title: t('Length in s'), kind: 'number', width: 130, right: true, value: (x) => Math.round(x.recording_duration), cell: (x) => <Text size="sm" className="tabular-nums">{length(x.recording_duration)}</Text> },
    { id: 'clicks', title: t('Clicks'), kind: 'number', width: 100, right: true, value: (x) => x.click_count },
    { id: 'keys', title: t('Keys'), kind: 'number', width: 90, right: true, off: true, value: (x) => x.keypress_count },
    { id: 'errors', title: t('Errors'), kind: 'number', width: 100, right: true, value: (x) => x.console_error_count },
    { id: 'now', title: t('Going on now'), kind: 'yes', width: 140, off: true, value: (x) => x.ongoing },
  ], []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Page title={t('Replays')} about={t("Visits as people saw them. They play in Bloodstat's own player.")}>
      <DataTable<Recording>
        name="replays" state={state} cols={cols} of={answer} rows={answer.data?.results} keyOf={(x) => x.id} onOpen={open} search={t('Person or page')}
        empty={<Nothing title={t('No replays yet')}>{t("PostHog's library records visits when session_recording isn't switched off where you start it.")}</Nothing>}
        card={(x, last) => (
          <Row
            title={whoOf(x)} last={last} onPress={() => open(x)} about={[clock(Date.parse(x.start_time)), length(x.recording_duration), pageOf(x)].filter(Boolean).join(', ')}
            control={x.person?.id ? <Button size="sm" variant="ghost" onPress={() => router.push(`/people/${x.person!.id}` as never)}>{t('Person')}</Button> : null}
          />
        )}
      />
      {answer.data && (answer.data.has_next || answer.data.next) ? <Text size="sm" muted>{t('These are the newest {n}. Filters only look among them.', { n: pretty(MOST) })}</Text> : null}
    </Page>
  );
}
