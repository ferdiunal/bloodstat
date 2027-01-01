import { Button } from 'panelui-native/components/button';
import { Text } from 'panelui-native/primitives/text';
import { Linking, Platform, View } from 'react-native';
import { useAsk } from '@/lib/data.tsx';
import { t } from '@/lib/i18n.ts';
import { sourceLink } from '@/lib/source.ts';
import { useCopy } from './copy.ts';
import { Section, useWide } from './page.tsx';
import { Ago } from './table.tsx';

const CODE = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, monospace' });

/** Where the code can be read, as the server of the panel was told. Without that, a source can only be copied. */
export function useSourceTemplate(): string | null {
  return useAsk(['panel settings'], (api, signal) => api.send<{ source_url: string | null }>('GET', '/panel-settings.json', undefined, signal)).data?.source_url ?? null;
}

/** Where in the code a query stands. The same text can stand in several places. */
export function SourceCard({ name, sources }: { name: string | null; sources: { source: string; version: string | null; last: number }[] }) {
  const template = useSourceTemplate();
  const copy = useCopy();
  const wide = useWide();
  return (
    <Section title={t('Source')} about={sources.length > 1 ? t('The same query stands in several places') : undefined}>
      {name ? <Text weight="semibold" selectable>{name}</Text> : null}
      {sources.length ? sources.map((s) => {
        const link = sourceLink(template, s.source, s.version);
        return (
          <View key={s.source} className={wide ? 'flex-row items-center justify-between gap-4' : 'gap-2'}>
            <View className="min-w-0 shrink gap-0.5">
              <Text size="sm" selectable style={{ fontFamily: CODE }}>{s.source}</Text>
              <View className="flex-row gap-1"><Text size="sm" muted>{t('Last seen')}</Text><Ago at={s.last} /></View>
            </View>
            <View className="flex-row flex-wrap gap-2">
              {link ? <Button size="sm" accessibilityRole="link" onPress={() => void Linking.openURL(link)}>{t('Open in the code')}</Button> : null}
              <Button size="sm" variant="outline" onPress={() => copy(s.source, t('The source is copied'))}>{t('Copy the source')}</Button>
            </View>
          </View>
        );
      }) : <Text size="sm" muted>{t('Nobody said where it stands. Your server can send that as source with every db query.')}</Text>}
    </Section>
  );
}
