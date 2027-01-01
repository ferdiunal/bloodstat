import { m } from './i18n.ts';
import type { Survey } from './api.ts';

/** The name is there to be translated. */
export const surveyStage = (s: Survey): { name: string; tone: 'good' | 'plain' } =>
  (!s.start_date ? { name: m('Not started'), tone: 'plain' } : s.end_date ? { name: m('Stopped'), tone: 'plain' } : { name: m('Running'), tone: 'good' });

/** How many would recommend something, by the usual rule: the part with 9 or 10 minus the part with 6 or less. */
export function recommendScore(answers: Record<string, number>): number | null {
  const count = (fits: (n: number) => boolean) => Object.entries(answers).reduce((sum, [n, times]) => sum + (fits(Number(n)) ? times : 0), 0);
  const all = count(() => true);
  return all ? Math.round(((count((n) => n >= 9) - count((n) => n <= 6)) / all) * 100) : null;
}
