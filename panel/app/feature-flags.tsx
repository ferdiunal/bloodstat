import { useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { Switch } from 'panelui-native/components/switch';
import { Text } from 'panelui-native/primitives/text';
import { useMemo } from 'react';
import { useDo } from '@/components/do.tsx';
import { Row } from '@/components/lists.tsx';
import { Nothing, Page } from '@/components/page.tsx';
import { DataTable, type Col } from '@/components/table.tsx';
import type { Flag, Page as Answers } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { reachOf, shareOf } from '@/lib/flags.ts';
import { t } from '@/lib/i18n.ts';
import { pageOf } from '@/lib/pages.ts';
import { useTable } from '@/lib/params.ts';

export default function Flags() {
  const state = useTable();
  const router = useRouter();
  const { busy, act } = useDo();
  const flags = useAsk(['flags'], (api, signal) => api.get<Answers<Flag>>('feature_flags/', { limit: 1000 }, signal));
  const go = (x: Flag) => router.push(pageOf('/flag', x.id) as never);
  const turn = (x: Flag) => (
    <Switch
      value={x.active} disabled={busy} accessibilityLabel={t('{flag} is on', { flag: x.key })}
      onValueChange={(active) => void act((api) => api.patch(`feature_flags/${x.id}/`, { active }), active ? t('{flag} is on', { flag: x.key }) : t('{flag} is off', { flag: x.key }))}
    />
  );
  const cols = useMemo<Col<Flag>[]>(() => [
    { id: 'key', title: t('Key'), kind: 'text', first: 'has', main: true, width: 260, value: (x) => x.key, cell: (x) => <Text size="sm" weight="medium" numberOfLines={1}>{x.key}</Text> },
    { id: 'name', title: t('What it does'), kind: 'text', first: 'has', value: (x) => x.name },
    { id: 'reach', title: t('Who gets it'), kind: 'text', width: 200, value: reachOf },
    { id: 'share', title: t('Part in %'), kind: 'number', width: 110, right: true, off: true, value: shareOf },
    { id: 'variants', title: t('Variants'), kind: 'number', width: 110, right: true, off: true, value: (x) => x.filters.multivariate?.variants.length ?? 0 },
    { id: 'made', title: t('Made'), kind: 'date', width: 150, value: (x) => x.created_at },
    { id: 'from', title: t('Made for'), kind: 'choice', width: 150, off: true, value: (x) => (x.creation_context === 'experiments' ? 'experiment' : x.creation_context === 'surveys' ? 'survey' : 'flag'), options: [{ id: 'flag', label: t('Itself') }, { id: 'experiment', label: t('An experiment') }, { id: 'survey', label: t('A survey') }] },
    { id: 'on', title: t('On'), kind: 'yes', width: 90, right: true, control: true, value: (x) => x.active, cell: turn },
  ], [busy]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Page title={t('Flags')} about={t('Turn parts of your app on and off without a release')} actions={<Button size="sm" onPress={() => router.push('/flag' as never)}>{t('New flag')}</Button>}>
      <DataTable<Flag>
        name="flags" state={state} cols={cols} of={flags} rows={flags.data?.results} keyOf={(x) => String(x.id)} onOpen={go} search={t('Search flags')}
        empty={<Nothing title={t('No flags yet')}>{t('Your app asks for a flag by its key, and you decide here who gets it.')}</Nothing>}
        card={(x, last) => <Row title={x.key} about={x.name || undefined} last={last} onPress={() => go(x)} control={turn(x)} />}
      />
    </Page>
  );
}
