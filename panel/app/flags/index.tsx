import { useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { Dialog } from 'panelui-native/components/dialog';
import { Input } from 'panelui-native/components/input';
import { Slider } from 'panelui-native/components/slider';
import { Switch } from 'panelui-native/components/switch';
import { Text } from 'panelui-native/primitives/text';
import { useState } from 'react';
import { View } from 'react-native';
import { useDo } from '@/components/do.tsx';
import { Row } from '@/components/lists.tsx';
import { Answer, Nothing, Page, Section, useWide } from '@/components/page.tsx';
import type { Flag, Page as Answers } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { reachOf } from '@/lib/flags.ts';

function NewFlag() {
  const { busy, act } = useDo();
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [share, setShare] = useState(100);
  const fine = /^[\w-]+$/.test(key);
  const make = async () => {
    const body = { key, name, active: true, filters: { groups: [{ properties: [], rollout_percentage: share }] } };
    if (!(await act((api) => api.post('feature_flags/', body), `${key} is there`))) return;
    setOpen(false); setKey(''); setName(''); setShare(100);
  };
  return (
    <>
      <Button size="sm" onPress={() => setOpen(true)}>New flag</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <Dialog.Content>
          <Dialog.Title>New flag</Dialog.Title>
          <View className="gap-4">
            <Input label="Key, the name in your code" placeholder="new-checkout" value={key} onChangeText={setKey} autoCapitalize="none" autoCorrect={false} errorMessage={key && !fine ? 'Letters, digits, - and _ only' : undefined} />
            <Input label="What it does" value={name} onChangeText={setName} />
            <Slider label="Who gets it" min={0} max={100} step={1} value={share} onValueChange={setShare} showValue formatValue={(v) => `${v}% of people`} />
          </View>
          <Dialog.Footer>
            <Button variant="outline" onPress={() => setOpen(false)}>Cancel</Button>
            <Button loading={busy} disabled={!fine} onPress={() => void make()}>Make it</Button>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog>
    </>
  );
}

export default function Flags() {
  const router = useRouter();
  const wide = useWide();
  const { busy, act } = useDo();
  const flags = useAsk(['flags'], (api, signal) => api.get<Answers<Flag>>('feature_flags/', { limit: 500 }, signal));
  return (
    <Page title="Flags" about="Turn parts of your app on and off without a release" actions={<NewFlag />}>
      <Section>
        <Answer of={flags} height={260} isEmpty={(f) => f.results.length === 0} empty={<Nothing title="No flags yet">Your app asks for a flag by its key, and you decide here who gets it.</Nothing>}>
          {(f) => f.results.map((x, i) => (
            <Row
              key={x.id} title={x.key} about={x.name || undefined} last={i === f.results.length - 1} onPress={() => router.push(`/flags/${x.id}` as never)}
              end={wide ? <Text size="sm" muted>{reachOf(x)}</Text> : null}
              control={<Switch value={x.active} disabled={busy} accessibilityLabel={`${x.key} is on`} onValueChange={(active) => void act((api) => api.patch(`feature_flags/${x.id}/`, { active }), `${x.key} is ${active ? 'on' : 'off'}`)} />}
            />
          ))}
        </Answer>
      </Section>
    </Page>
  );
}
