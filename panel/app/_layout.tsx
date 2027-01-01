// First, because it has all the styles.
import '../global.css';

import { Gabarito_400Regular, Gabarito_500Medium, Gabarito_600SemiBold, Gabarito_700Bold } from '@expo-google-fonts/gabarito';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { Spinner } from 'panelui-native/components/spinner';
import { PanelUIProvider } from 'panelui-native/provider';
import { PanelUITheme, useThemeMode, type ThemeName } from 'panelui-native/theme';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useCSSVariable, useUniwind } from 'uniwind';
import { Login } from '@/components/login.tsx';
import { Shell } from '@/components/shell.tsx';
import { First, Moved } from '@/components/tenant.tsx';
import { ApiError } from '@/lib/api.ts';
import { ViewProvider } from '@/lib/data.tsx';
import { LanguageProvider, useLanguage } from '@/lib/language.tsx';
import { LISTS } from '@/lib/pages.ts';
import { SessionProvider, useSession } from '@/lib/session.tsx';
import { load, save } from '@/lib/storage.ts';

const queries = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      // Bloodstat says why it can't answer a question, and won't change its mind.
      retry: (n, e) => n < 2 && !(e instanceof ApiError && e.status >= 400 && e.status < 500),
    },
  },
});

function Themed({ children }: { children: ReactNode }) {
  const { mode } = useThemeMode();
  const { theme: name, hasAdaptiveThemes } = useUniwind();
  useEffect(() => { void save('theme', hasAdaptiveThemes ? 'system' : name); }, [name, hasAdaptiveThemes]);
  const [background, card, text, border, primary] = useCSSVariable([
    '--color-background', '--color-card', '--color-foreground', '--color-border', '--color-primary',
  ]) as (string | undefined)[];
  // The window behind the app shows below the bars of the system.
  useEffect(() => { if (background) void SystemUI.setBackgroundColorAsync(background); }, [background]);
  const theme = useMemo(() => {
    const base = mode === 'dark' ? DarkTheme : DefaultTheme;
    const or = <T,>(c: string | undefined, other: T): string | T => c ?? other;
    return {
      ...base, dark: mode === 'dark',
      colors: {
        ...base.colors,
        background: or(background, base.colors.background), card: or(card, base.colors.card), text: or(text, base.colors.text),
        border: or(border, base.colors.border), primary: or(primary, base.colors.primary), notification: or(primary, base.colors.notification),
      },
    };
  }, [mode, background, card, text, border, primary]);
  return (
    <ThemeProvider value={theme}>
      {children}
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
    </ThemeProvider>
  );
}

function Gate() {
  const { now } = useSession();
  if (now.state === 'looking') return <View className="flex-1 items-center justify-center bg-background"><Spinner /></View>;
  if (now.state === 'out') return <Login key={now.why} address={now.address} why={now.why} />;
  return (
    // Nothing of one tenant stays when another is opened.
    <ViewProvider key={now.round}>
      <Shell>
        {/* Only what is opened from a list slides in. */}
        <Stack screenOptions={({ route }) => ({ headerShown: false, animation: Object.hasOwn(LISTS, `/${route.name}`) ? 'default' : 'none' })} />
        <First />
        <Moved />
      </Shell>
    </ViewProvider>
  );
}

/** Everything that is drawn. In another language it is drawn anew, because the texts are no state that React knows of. */
function Drawn() {
  const { language } = useLanguage();
  return (
    // Inside of the others, because a drawer or a dialog is drawn right here and not where it stands in the code.
    <PanelUIProvider key={language}>
      <Themed><Gate /></Themed>
    </PanelUIProvider>
  );
}

export default function Layout() {
  const [fonts, failed] = useFonts({ Gabarito_400Regular, Gabarito_500Medium, Gabarito_600SemiBold, Gabarito_700Bold });
  const [themed, setThemed] = useState(false);
  useEffect(() => {
    void load('theme').then((name) => {
      try { if (name) PanelUITheme.setTheme(name as ThemeName); } catch { /* A theme of an older version. */ }
      setThemed(true);
    });
  }, []);
  if (!(fonts || failed) || !themed) return null;
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queries}>
        <LanguageProvider>
          <SessionProvider>
            <Drawn />
          </SessionProvider>
        </LanguageProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
