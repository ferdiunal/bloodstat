// The language of the panel. In the code stands the English text, and lib/tr.ts has the Turkish one for each.
import { TR } from './tr.ts';

export type Language = 'tr' | 'en';

export const LANGUAGES: { id: Language; label: string }[] = [{ id: 'tr', label: 'Türkçe' }, { id: 'en', label: 'English' }];

let chosen: Language = 'tr';

export const language = (): Language => chosen;

/** From then on everything that is drawn is in this language. LanguageProvider draws everything again. */
export function setLanguage(l: Language): void { chosen = l; }

/** Marks a text that stands in a constant, where it can't be translated yet. Give it to `t` when it is shown. */
export const m = (text: string): string => text;

/** A text in the language that somebody chose. `{name}` in it stands for one of the values. */
export function t(text: string, values?: Record<string, string | number>): string {
  const said = chosen === 'tr' ? TR[text] ?? text : text;
  return values ? said.replace(/\{(\w+)\}/g, (all, name: string) => (name in values ? String(values[name]) : all)) : said;
}

/** In capitals. Turkish makes an İ of an i. */
export const upper = (text: string): string => text.toLocaleUpperCase(chosen);

/** Things to choose from, in the language that somebody chose. */
export const said = <T extends { label: string }>(of: readonly T[]): T[] => of.map((o) => ({ ...o, label: t(o.label) }));
