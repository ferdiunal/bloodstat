import { useRouter } from 'expo-router';
import { Text } from 'panelui-native/primitives/text';
import { Pressable, View } from 'react-native';
import { millis } from '@/lib/format.ts';
import { t } from '@/lib/i18n.ts';
import { pageOf } from '@/lib/pages.ts';
import { barOf, type Run, type Step } from '@/lib/runs.ts';
import { useWide } from './page.tsx';

function Line({ step, whole, onOpen }: { step: Step; whole: number; onOpen?: () => void }) {
  const wide = useWide();
  const { left, width } = barOf(step, whole);
  const about = [step.times > 1 ? t('{n} times in a row', { n: step.times }) : '', step.failed ? t('Failed') : '', step.source ?? ''].filter(Boolean).join(', ');
  const inside = (
    <>
      <View className={wide ? 'w-96 gap-0.5' : 'gap-0.5'}>
        <Text size="sm" weight={step.times > 1 || step.failed ? 'semibold' : 'normal'} numberOfLines={1}>{step.times > 1 ? `${step.times}× ` : ''}{step.name || '–'}</Text>
        {about ? <Text size="sm" muted numberOfLines={1}>{about}</Text> : null}
      </View>
      <View className={wide ? 'min-w-0 flex-1 flex-row items-center gap-3' : 'flex-row items-center gap-3'}>
        <View className="h-2.5 min-w-0 flex-1 rounded-sm bg-muted">
          <View className={`absolute bottom-0 top-0 rounded-sm ${step.failed ? 'bg-destructive' : step.kind === 'query' ? 'bg-primary' : 'bg-primary/40'}`} style={{ left: `${left}%`, width: `${width}%`, minWidth: 2 }} />
        </View>
        <Text size="sm" className="w-20 text-right tabular-nums">{millis(step.ms)}</Text>
      </View>
    </>
  );
  const look = `${wide ? 'flex-row items-center gap-4' : 'gap-1.5'} min-h-10 border-b border-border py-1.5`;
  return onOpen
    ? <Pressable accessibilityRole="link" accessibilityLabel={[step.name, millis(step.ms), about].filter(Boolean).join(', ')} onPress={onOpen} className={`${look} active:opacity-60 web:hover:bg-muted`}>{inside}</Pressable>
    : <View className={look}>{inside}</View>;
}

/** What a request or a job did, one step after another, each where it stands in the whole time. */
export function Steps({ run, since }: { run: Run; since: string }) {
  const router = useRouter();
  return (
    <View>
      {run.steps.map((s, i) => <Line key={i} step={s} whole={run.ms} onOpen={s.query ? () => router.push(pageOf('/query', s.query!, { since }) as never) : undefined} />)}
      {run.cut > 0 ? <Text size="sm" muted className="pt-2">{t('{n} more steps were not sent.', { n: run.cut })}</Text> : null}
    </View>
  );
}
