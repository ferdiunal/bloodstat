import type { Survey } from './api.ts';

export const surveyStage = (s: Survey): { name: string; tone: 'good' | 'plain' } =>
  (!s.start_date ? { name: 'Not started', tone: 'plain' } : s.end_date ? { name: 'Stopped', tone: 'plain' } : { name: 'Running', tone: 'good' });
