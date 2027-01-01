import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { LANGUAGES, language, setLanguage, type Language } from './i18n.ts';
import { load, save } from './storage.ts';

interface Chosen { language: Language; choose: (l: Language) => void }
const Context = createContext<Chosen | null>(null);

/** A screen reader has to know how to pronounce a page. */
function tell(l: Language): void {
  if (Platform.OS === 'web') document.documentElement.lang = l;
}

/** Waits until it knows the language, so that nobody sees the other one first. */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [now, setNow] = useState<Language | null>(null);
  useEffect(() => {
    void load('language').then((kept) => {
      const l = LANGUAGES.find((x) => x.id === kept)?.id ?? language();
      setLanguage(l);
      tell(l);
      setNow(l);
    });
  }, []);
  const choose = useCallback((l: Language) => {
    setLanguage(l);
    tell(l);
    setNow(l);
    void save('language', l);
  }, []);
  const value = useMemo(() => (now ? { language: now, choose } : null), [now, choose]);
  return value ? <Context.Provider value={value}>{children}</Context.Provider> : null;
}

export function useLanguage(): Chosen {
  const c = useContext(Context);
  if (!c) throw new Error('useLanguage needs a LanguageProvider above it.');
  return c;
}
