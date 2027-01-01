import { Alert } from 'panelui-native/components/alert';
import { Button } from 'panelui-native/components/button';
import { Input } from 'panelui-native/components/input';
import { Text } from 'panelui-native/primitives/text';
import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { LANGUAGES, t } from '@/lib/i18n.ts';
import { useLanguage } from '@/lib/language.tsx';
import { useSession } from '@/lib/session.tsx';
import { Segments } from './segments.tsx';

const WEB = Platform.OS === 'web';

export function Login({ address: known, why }: { address: string; why: string | null }) {
  const { signIn } = useSession();
  const { language, choose } = useLanguage();
  const [address, setAddress] = useState(known);
  const [key, setKey] = useState('');
  const [wrong, setWrong] = useState(why);
  const [busy, setBusy] = useState(false);

  const enter = async () => {
    if (busy) return;
    setBusy(true);
    setWrong(await signIn(address, key));
    setBusy(false);
  };

  return (
    <KeyboardAvoidingView className="flex-1 bg-background" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerClassName="grow items-center justify-center p-6" keyboardShouldPersistTaps="handled">
        <View className="w-full max-w-[380px] gap-5">
          <View className="items-center gap-2">
            <Image source={require('../assets/mark.png')} style={{ width: 64, height: 64 }} accessibilityIgnoresInvertColors />
            <Text size="3xl" weight="bold" accessibilityRole="header">Bloodstat</Text>
          </View>
          {wrong ? (
            <Alert variant="destructive">
              <Alert.Indicator />
              <Alert.Content><Alert.Title>{wrong}</Alert.Title></Alert.Content>
            </Alert>
          ) : null}
          {WEB ? null : (
            <Input
              label={t('Address')} placeholder="https://stats.yourcompany.com" value={address} onChangeText={setAddress}
              description={t('You can also paste the whole link that Bloodstat prints when it starts.')}
              autoCapitalize="none" autoCorrect={false} keyboardType="url" textContentType="URL"
            />
          )}
          <Input
            label={t('Key')} placeholder="key_…" value={key} onChangeText={setKey} secureTextEntry autoCapitalize="none" autoCorrect={false}
            autoComplete="current-password" description={t('Bloodstat prints it when it starts, and it is on the page Set up.')} onSubmitEditing={() => void enter()}
          />
          <Button size="lg" loading={busy} disabled={WEB ? !key.trim() : !address.trim()} onPress={() => void enter()}>{t('Sign in')}</Button>
          <View className="items-center pt-2"><Segments of={LANGUAGES} value={language} onPick={choose} label={t('Language')} width={200} /></View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
