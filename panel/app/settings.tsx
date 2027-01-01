import * as Clipboard from 'expo-clipboard';
import { Button } from 'panelui-native/components/button';
import { ThemeSelector } from 'panelui-native/components/theme-selector';
import { useToast } from 'panelui-native/components/toast';
import { PANEL_THEMES, useThemeMode } from 'panelui-native/theme';
import { Platform, View } from 'react-native';
import { Sure, useClassic } from '@/components/do.tsx';
import { Facts, Row } from '@/components/lists.tsx';
import { Columns, Page, Section } from '@/components/page.tsx';
import { Segments } from '@/components/segments.tsx';
import { useBloodstat, useSession } from '@/lib/session.tsx';

// PanelUI's own look is called Panel, and here it wears the colours of Bloodstat.
const FAMILIES = PANEL_THEMES.map((t) => ({ id: t.id, label: t.id === 'panel' ? 'Blood' : t.name }));

const CLASSIC: { title: string; about: string; path: string }[] = [
  { title: 'Set up', about: 'The code for your site, and the keys', path: '/setup' },
  { title: 'Heatmaps', about: 'Where people click and how far they scroll', path: '/heatmaps' },
  { title: "Bloodstat's own pages", about: 'With forms to make cohorts, experiments and surveys', path: '/' },
];

export default function SettingsPage() {
  const { api, project } = useBloodstat();
  const { signOut } = useSession();
  const { family, setFamily } = useThemeMode();
  const { toast } = useToast();
  const open = useClassic();
  const address = api.base || (Platform.OS === 'web' ? window.location.origin : '');
  return (
    <Page title="Settings">
      <Columns min={400}>
        <Section title="Look">
          <ThemeSelector size="sm" />
          <Segments of={FAMILIES} value={family.id} onPick={setFamily} label="Colours" width={300} />
        </Section>
        <Section title="Bloodstat">
          <Facts of={[['Address', address], ['Project', project.name], ['Time zone', project.timezone], ['Token for your site', project.api_token]]} />
          <View className="flex-row flex-wrap gap-2">
            <Button size="sm" variant="outline" onPress={() => void Clipboard.setStringAsync(project.api_token).then(() => toast.show({ variant: 'success', label: 'The token is copied' }))}>Copy the token</Button>
            <Sure button="Sign out" title="Sign out?" yes="Sign out" harmless onYes={async () => { await signOut(); return true; }}>You need the key to come back.</Sure>
          </View>
        </Section>
        <Section title="More in Bloodstat">
          <View>{CLASSIC.map((c, i) => <Row key={c.path} title={c.title} about={c.about} last={i === CLASSIC.length - 1} onPress={() => open(c.path)} />)}</View>
        </Section>
      </Columns>
    </Page>
  );
}
