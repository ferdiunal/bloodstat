import { m } from './i18n.ts';
import type { Survey } from './api.ts';

/** The name is there to be translated. */
export const surveyStage = (s: Survey): { name: string; tone: 'good' | 'plain' } =>
  (!s.start_date ? { name: m('Not started'), tone: 'plain' } : s.end_date ? { name: m('Stopped'), tone: 'plain' } : { name: m('Running'), tone: 'good' });
