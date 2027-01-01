import type { Issue, IssueStatus } from './api.ts';
import { m, t } from './i18n.ts';

export const ISSUE_STATES: { id: IssueStatus; label: string }[] = [
  { id: 'active', label: m('Open') }, { id: 'resolved', label: m('Solved') }, { id: 'suppressed', label: m('Ignored') },
];

/** The message is what people recognise, and some errors have none. */
export const titleOf = (i: Issue): string => i.description || i.name || t('Error');

export interface Frame { what: string; where: string; own: boolean }

interface RawFrame { function?: string; resolved_name?: string; filename?: string; source?: string; lineno?: number; line?: number; colno?: number; column?: number; in_app?: boolean }
interface RawError { type?: string; value?: string; stacktrace?: { frames?: RawFrame[] } | null }

/** The lines of code that led to an error, the last one first. Libraries send them the other way round. */
export function framesOf(list: unknown): { type: string; message: string; frames: Frame[] }[] {
  let errors = list;
  if (typeof list === 'string') {
    try { errors = JSON.parse(list); } catch { return []; }
  }
  if (!Array.isArray(errors)) return [];
  return (errors as (RawError | null)[]).filter((e): e is RawError => !!e && typeof e === 'object').map((e) => ({
    type: e.type ?? t('Error'),
    message: e.value ?? '',
    frames: (Array.isArray(e.stacktrace?.frames) ? e.stacktrace.frames : []).map((f) => {
      const file = (f.source ?? f.filename ?? '').replace(/^https?:\/\/[^/]+/, '');
      const line = f.line ?? f.lineno;
      const column = f.column ?? f.colno;
      return { what: f.resolved_name ?? f.function ?? t('(no name)'), where: [file, line, column].filter((x) => x !== undefined && x !== '').join(':'), own: f.in_app !== false };
    }).reverse(),
  }));
}
