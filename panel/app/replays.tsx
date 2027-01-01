import { useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { Text } from 'panelui-native/primitives/text';
import { useState } from 'react';
import { View } from 'react-native';
import { useClassic } from '@/components/do.tsx';
import { shortId, useClock } from '@/components/events.tsx';
import { Row } from '@/components/lists.tsx';
import { Answer, Nothing, Page, Section, useWide } from '@/components/page.tsx';
import type { Page as Answers, Recording } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { length, pretty } from '@/lib/format.ts';

const STEP = 50;

export default function Replays() {
  const wide = useWide();
  const open = useClassic();
  const router = useRouter();
  const clock = useClock();
  const [limit, setLimit] = useState(STEP);
  const answer = useAsk(['replays', limit], (api, signal) => api.get<Answers<Recording> & { has_next?: boolean }>('session_recordings/', { limit, date_from: '-90d' }, signal));
  return (
    <Page title="Replays" about="Visits as people saw them. They play in Bloodstat's own player.">
      <Section>
        <Answer
          of={answer} height={400} isEmpty={(r) => r.results.length === 0}
          empty={<Nothing title="No replays yet">PostHog's library records visits when session_recording isn't switched off where you start it.</Nothing>}
        >
          {(r) => (
            <>
              {r.results.map((x, i) => (
                <Row
                  key={x.id} title={shortId(x.person?.name ?? x.distinct_id)} last={i === r.results.length - 1}
                  about={[clock(Date.parse(x.start_time)), length(x.recording_duration), x.start_url?.replace(/^https?:\/\//, '')].filter(Boolean).join(', ')}
                  onPress={() => open(`/replay?id=${encodeURIComponent(x.id)}`)}
                  end={wide ? <Text size="sm" muted>{`${pretty(x.click_count)} clicks${x.console_error_count > 0 ? `, ${pretty(x.console_error_count)} errors` : ''}${x.ongoing ? ', going on now' : ''}`}</Text> : null}
                  control={x.person?.id ? <Button size="sm" variant="ghost" onPress={() => router.push(`/people/${x.person!.id}` as never)}>Person</Button> : null}
                />
              ))}
              {(r.has_next || r.next) && limit < 1000 ? <View className="mt-4 items-center"><Button variant="outline" size="sm" loading={answer.isFetching} onPress={() => setLimit((n) => n + STEP)}>Show more</Button></View> : null}
            </>
          )}
        </Answer>
      </Section>
    </Page>
  );
}
