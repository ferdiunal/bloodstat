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
import { LANGUAGES, m, t } from '@/lib/i18n.ts';
import { useLanguage } from '@/lib/language.tsx';
import { useBloodstat, useSession } from '@/lib/session.tsx';

// PanelUI's own look is called Panel, and here it wears the colours of Bloodstat.
const FAMILIES = PANEL_THEMES.map((t) => ({ id: t.id, label: t.id === 'panel' ? 'Blood' : t.name }));

const CLASSIC: { title: string; about: string; path: string }[] = [
  { title: m('Set up'), about: m('The code for your site, and the keys'), path: '/setup' },
  { title: m('Heatmaps'), about: m('Where people click and how far they scroll'), path: '/heatmaps' },
  { title: m("Bloodstat's own pages"), about: m('With forms to make cohorts, experiments and surveys'), path: '/' },
];

export default function SettingsPage() {
  const { api, project } = useBloodstat();
  const { signOut } = useSession();
  const { family, setFamily } = useThemeMode();
  const { toast } = useToast();
  const { language, choose } = useLanguage();
  const open = useClassic();
  const address = api.base || (Platform.OS === 'web' ? window.location.origin : '');
  return (
    <Page title={t('Settings')}>
      <Columns min={400}>
        <Section title={t('Language')}>
          <Segments of={LANGUAGES} value={language} onPick={choose} label={t('Language')} width={240} />
        </Section>
        <Section title={t('Look')}>
          <ThemeSelector size="sm">
            <ThemeSelector.Option value="system" label={t('Like the device')} />
            <ThemeSelector.Option value="light" label={t('Light')} />
            <ThemeSelector.Option value="dark" label={t('Dark')} />
          </ThemeSelector>
          <Segments of={FAMILIES} value={family.id} onPick={setFamily} label={t('Colours')} width={300} />
        </Section>
        <Section title="Bloodstat">
          <Facts of={[[t('Address'), address], [t('Project'), project.name], ...(project.tenant_id ? [[t('Tenant ID'), project.tenant_id] as [string, string]] : []), [t('Time zone'), project.timezone], [t('Token for your site'), project.api_token]]} />
          <View className="flex-row flex-wrap gap-2">
            <Button size="sm" variant="outline" onPress={() => void Clipboard.setStringAsync(project.api_token).then(() => toast.show({ variant: 'success', label: t('The token is copied') }))}>{t('Copy the token')}</Button>
            <Sure button={t('Sign out')} title={t('Sign out?')} yes={t('Sign out')} harmless onYes={async () => { await signOut(); return true; }}>{t('You need the key to come back.')}</Sure>
          </View>
        </Section>
        <Section title={t('More in Bloodstat')}>
          <View>{CLASSIC.map((c, i) => <Row key={c.path} title={t(c.title)} about={t(c.about)} last={i === CLASSIC.length - 1} onPress={() => open(c.path)} />)}</View>
        </Section>
      </Columns>
    </Page>
  );
}
