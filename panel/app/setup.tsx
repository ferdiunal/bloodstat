import { Button } from 'panelui-native/components/button';
import { CodeBlock } from 'panelui-native/components/code-block';
import { Input } from 'panelui-native/components/input';
import { Switch } from 'panelui-native/components/switch';
import { Text } from 'panelui-native/primitives/text';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { useCopy } from '@/components/copy.ts';
import { Sure, useDo } from '@/components/do.tsx';
import { CODE } from '@/components/form.tsx';
import { Row } from '@/components/lists.tsx';
import { Answer, Page, Section, useWide } from '@/components/page.tsx';
import type { Project } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { t } from '@/lib/i18n.ts';
import { useBloodstat } from '@/lib/session.tsx';
import { agentCode, changeCode, readSetup, tagCode } from '@/lib/setup.ts';

/** Code to put somewhere else. */
function Snippet({ code, language, copied = code }: { code: string; language: string; copied?: string }) {
  const copy = useCopy();
  return (
    <>
      <CodeBlock language={language} code={code} />
      <Button size="sm" variant="outline" className="self-start" onPress={() => copy(copied, t('The code is copied'))}>{t('Copy')}</Button>
    </>
  );
}

export default function SetupPage() {
  const { api, project } = useBloodstat();
  const { busy, act } = useDo();
  const wide = useWide();
  const [shown, setShown] = useState(false);
  const [token, setToken] = useState('');
  const address = api.base || (Platform.OS === 'web' ? window.location.origin : '');
  const now = useAsk(['project'], (a, signal) => a.get<Project>('', undefined, signal));
  const setup = useAsk(['setup'], async (a, signal) => readSetup(await a.page('/setup', undefined, signal)));
  const records = (now.data ?? project).session_recording_opt_in;
  const add = async () => { if (token.trim() && await act((a) => a.page('/setup', { token: token.trim() }), t('The token counts here too now'))) setToken(''); };
  return (
    <Page title={t('Set up')} about={t('The code for your site, and the keys')}>
      <View className="max-w-[900px] gap-4">
        <Section title={t('An app that uses PostHog')} about={t('Change these two lines. Everything else stays as it is. On a server, change the token and host in the same way.')}>
          <Snippet language="js" code={changeCode(project.api_token, address)} />
        </Section>
        <Section title={t('An app without it')} about={t('Put this in the head of your pages. The script comes from this server.')}>
          <Snippet language="html" code={tagCode(project.api_token, address)} />
        </Section>
        <Section title={t('Your coding agent')} about={t('It can ask questions, look into errors and add charts. The key in it opens everything here, so keep it to yourself.')}>
          <Answer of={setup} height={90}>
            {(x) => (x.key ? (
              <View className="gap-3">
                <Snippet language="bash" code={agentCode(address, shown ? x.key : 'key_…')} copied={agentCode(address, x.key)} />
                <Button size="sm" variant="ghost" className="self-start" onPress={() => setShown((s) => !s)}>{shown ? t('Hide the key') : t('Show the key')}</Button>
              </View>
            ) : <Text size="sm" muted>{t('Bloodstat prints the key when it starts.')}</Text>)}
          </Answer>
        </Section>
        <Section title={t('Keep a token you have')} about={t("If you can't change the token in an app, add the one it has. Then only the address changes.")}>
          <View className={wide ? 'flex-row items-center gap-2' : 'gap-2'}>
            <View className={wide ? 'w-96' : ''}><Input value={token} onChangeText={setToken} placeholder="phc_…" accessibilityLabel={t('Token')} onSubmitEditing={() => void add()} {...CODE} /></View>
            <Button size="sm" variant="outline" loading={busy} disabled={!token.trim()} onPress={() => void add()}>{t('Add')}</Button>
          </View>
          {setup.data?.tokens.length ? (
            <View>
              {setup.data.tokens.map((x, i) => (
                <Row
                  key={x} title={x} last={i === setup.data.tokens.length - 1}
                  control={(
                    <Sure button={t('Remove')} variant="ghost" title={t('Remove this token?')} yes={t('Remove')} onYes={() => act((a) => a.page('/setup', { forget: x }), t('The token is gone'))}>
                      {t('What comes with {token} from then on is refused.', { token: x })}
                    </Sure>
                  )}
                />
              ))}
            </View>
          ) : null}
        </Section>
        <Section
          title={t('Recordings')} about={records ? t('Visits are recorded. What people type is hidden.') : t("Visits aren't recorded.")}
          action={<Switch value={records} disabled={busy} accessibilityLabel={t('Record visits')} onValueChange={(on) => void act((a) => a.page('/setup', { record: on ? 'on' : 'off' }), on ? t('Visits are recorded now') : t("Visits aren't recorded any more"))} />}
        >
          <Text size="sm" muted>{t('Replays and the pages behind heatmaps come from these.')}</Text>
        </Section>
      </View>
    </Page>
  );
}
