import { useIsFocused, useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { Spinner } from 'panelui-native/components/spinner';
import { Text } from 'panelui-native/primitives/text';
import { memo, useCallback, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import { Controls } from '@/components/controls.tsx';
import { shortId, useClock } from '@/components/events.tsx';
import { Figure } from '@/components/lists.tsx';
import { Answer, Gone, isGone, Nothing, Page, Section, useWide } from '@/components/page.tsx';
import Player, { type Played } from '@/components/player.dom.tsx';
import { useRecordingText } from '@/components/recorded.ts';
import type { Recording } from '@/lib/api.ts';
import { useAsk, useSql } from '@/lib/data.tsx';
import { eventName, length, pretty } from '@/lib/format.ts';
import { t } from '@/lib/i18n.ts';
import { pageOf } from '@/lib/pages.ts';
import { useParams } from '@/lib/params.ts';
import { playTime, withoutKnown } from '@/lib/recording.ts';
import { quote } from '@/lib/sql.ts';

/** Where the player shows what led to something that happened: a little before it. */
const BEFORE = 800;
const WEB = Platform.OS === 'web';
const Screen = memo(Player);

/** Something that happened in the visit. `at` is in milliseconds since 1970. */
interface Moment { key: string; at: number; what: string; more: string; bad: boolean; code: boolean }

const momentsSql = (id: string, from: number, to: number): string =>
  `SELECT uuid, toUnixTimestamp64Milli(timestamp), event, properties.$pathname, properties.$el_text, properties.$issue_message FROM events WHERE $session_id = ${quote(id)} AND event NOT IN ('$pageleave', '$web_vitals', '$set') AND timestamp >= toDateTime(${Math.floor(from / 1000) - 60}) AND timestamp <= toDateTime(${Math.ceil(to / 1000) + 60}) ORDER BY timestamp LIMIT 300`;

const Moments = memo(function Moments({ of, start, now, onPick }: { of: Moment[]; start: number | null; now: string | null; onPick: (m: Moment) => void }) {
  return (
    <View>
      {of.map((x) => (
        <Pressable
          key={x.key} accessibilityRole="button" aria-current={x.key === now} disabled={start === null} onPress={() => onPick(x)}
          className={`min-h-9 flex-row gap-3 rounded-md px-2 py-1.5 active:opacity-60 web:hover:bg-muted ${x.key === now ? 'bg-muted' : ''}`}
        >
          <Text size="sm" muted className="w-11 tabular-nums">{start === null ? '' : playTime(x.at - start)}</Text>
          <Text size="sm" numberOfLines={3} className={`min-w-0 flex-1 ${x.bad ? 'text-destructive-foreground' : ''}`} style={x.code ? { fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, monospace' }), fontSize: 12 } : undefined}>
            {x.what}{x.more ? <Text size="sm" muted={!x.bad} className={x.bad ? 'text-destructive-foreground' : ''}>{`  ${x.more}`}</Text> : null}
          </Text>
        </Pressable>
      ))}
    </View>
  );
});

function Watch({ recording, at }: { recording: Recording; at: number }) {
  const wide = useWide();
  const focused = useIsFocused();
  const textOf = useRecordingText();
  const { id } = recording;
  const read = useCallback(() => textOf(id), [textOf, id]);
  const [played, setPlayed] = useState<Played | undefined>();
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [time, setTime] = useState(0);
  const [jump, setJump] = useState({ to: 0, n: 0 });
  const box = useRef<ComponentRef<typeof View>>(null);
  const began = Date.parse(recording.start_time);
  const happened = useSql(momentsSql(id, began, began + recording.recording_duration * 1000));

  const start = played?.start ?? null;
  const total = played?.total ?? Math.max(1, recording.recording_duration * 1000);
  const moments = useMemo(() => {
    const text = (v: unknown) => (v === null || v === undefined ? '' : String(v));
    const events = (happened.data?.rows ?? []).map(([uuid, when, event, page, label, issue]): Moment => ({
      key: String(uuid), at: Number(when), what: eventName(String(event)), more: event === '$pageview' ? text(page) : text(issue) || text(label), bad: event === '$exception', code: false,
    }));
    const lines = withoutKnown(played?.lines ?? [], events.filter((e) => e.bad && e.more).map((e) => e.more)).map((l, i): Moment => ({ key: `c${i}`, at: l.at, what: l.text, more: '', bad: l.bad, code: true }));
    return [...events, ...lines].sort((a, b) => a.at - b.at);
  }, [happened.data, played]);
  const marks = useMemo(() => (start === null ? [] : moments.map((x) => ({ at: x.at - start, bad: x.bad }))), [moments, start]);
  const now = start === null ? null : moments.findLast((x) => x.at - start <= time + 400)?.key ?? null;

  const seek = useCallback((to: number, play?: boolean) => {
    const at = Math.max(0, Math.min(total - 1, to));
    setTime(at);
    setJump((j) => ({ to: at, n: j.n + 1 }));
    if (play !== undefined) setPlaying(play);
  }, [total]);
  const toggle = useCallback(() => {
    if (!played) return;
    // From the end it goes back to the start.
    if (!playing && time >= total - 50) seek(0, true);
    else setPlaying((p) => !p);
  }, [played, playing, time, total, seek]);
  const pressed = useRef(toggle);
  pressed.current = toggle;
  const pick = useCallback((x: Moment) => { if (start !== null) seek(x.at - start - BEFORE, true); }, [start, seek]);

  const onReady = useCallback(async (p: Played) => {
    setPlayed(p);
    if (!p) return;
    setJump((j) => ({ to: at ? Math.max(0, Math.min(p.total - 1, at - p.start - 2000)) : 0, n: j.n + 1 }));
    setPlaying(true);
  }, [at]);
  const onTime = useCallback(async (ms: number) => setTime(ms), []);
  const onEnd = useCallback(async () => setPlaying(false), []);
  const onPress = useCallback(async () => pressed.current(), []);
  const full = () => {
    const el = box.current as unknown as HTMLElement | null;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el?.requestFullscreen?.().catch(() => {});
  };
  const height = wide ? 560 : 320;
  return (
    <View className={wide ? 'flex-row items-start gap-4' : 'gap-4'}>
      <View ref={box} className={`overflow-hidden rounded-xl border border-border bg-card ${wide ? 'min-w-0 flex-1' : 'w-full'}`}>
        <View style={{ minHeight: height, flexGrow: 1 }} className="items-center justify-center bg-[#1d0a20]">
          {played === null ? (
            <Text className="max-w-96 px-6 text-center" style={{ color: '#fff' }}>{t("The start of this recording is missing, so it can't be played.")}</Text>
          ) : (
            <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}>
              <Screen
                id={id} read={read} playing={playing && focused} speed={speed} jump={jump} onReady={onReady} onTime={onTime} onEnd={onEnd} onPress={onPress} quiet={t('Skipping a quiet part')} alone={!WEB}
                dom={{ style: { flex: 1 }, scrollEnabled: false }}
              />
            </View>
          )}
          {played === undefined ? <View pointerEvents="none"><Spinner color="#fff" /></View> : null}
        </View>
        <Controls time={time} total={total} playing={playing} speed={speed} ready={!!played} marks={marks} onPlay={toggle} onSeek={seek} onSpeed={setSpeed} onFull={WEB ? full : undefined} keys={focused} />
      </View>
      <View style={{ width: wide ? 340 : '100%' }}>
        <Section title={t('What happened')} about={t('Press something to see it')}>
          <Answer of={happened} height={300}>
            {() => (moments.length
              ? <ScrollView style={{ maxHeight: wide ? 500 : 320 }} nestedScrollEnabled className="-mx-2"><Moments of={moments} start={start} now={now} onPick={pick} /></ScrollView>
              : <Nothing title={t('Nothing else came in from this visit')} />)}
          </Answer>
        </Section>
      </View>
    </View>
  );
}

/** A visit as somebody saw it. */
export default function ReplayPage() {
  const { one } = useParams();
  const id = one('id');
  const router = useRouter();
  const clock = useClock();
  const answer = useAsk(['recording', id], (api, signal) => api.get<Recording>(`session_recordings/${encodeURIComponent(id)}/`, undefined, signal), { enabled: !!id, keep: false });
  const back = { title: t('Replays'), href: '/replays' };
  if (!id || isGone(answer.error)) return <Gone title={t("This recording isn't here")} back={back} />;
  const r = answer.data;
  return (
    <Page
      title={r ? shortId(r.person?.name ?? r.distinct_id) : t('Replay')} about={r ? [clock(Date.parse(r.start_time)), r.start_url?.replace(/^https?:\/\//, '')].filter(Boolean).join(', ') : ' '} back={back}
      actions={r ? <Button size="sm" variant="outline" onPress={() => router.push(pageOf('/person', r.distinct_id) as never)}>{t('About this person')}</Button> : null}
    >
      <Answer of={answer} height={600}>
        {(x) => (
          <View className="gap-4">
            <Watch key={x.id} recording={x} at={Number(one('at')) || 0} />
            <Section>
              <View className="flex-row flex-wrap gap-x-10 gap-y-4">
                <Figure value={length(x.recording_duration)} name={t('long')} /><Figure value={pretty(x.click_count)} name={t('clicks')} />
                <Figure value={pretty(x.keypress_count)} name={t('keys')} /><Figure value={pretty(x.console_error_count)} name={t('errors in the console')} />
              </View>
            </Section>
          </View>
        )}
      </Answer>
    </Page>
  );
}
