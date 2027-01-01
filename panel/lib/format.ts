import { language, m, t } from './i18n.ts';
import { DAY, HOUR } from './time.ts';

const MONTHS = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  tr: ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'],
};

/** 12345 as 12,345, and in Turkish as 12.345. */
export function pretty(n: number, decimals = 0): string {
  const [thousand, point] = language() === 'tr' ? ['.', ','] : [',', '.'];
  const [whole, rest] = Math.abs(n).toFixed(decimals).split('.');
  return `${n < 0 ? '-' : ''}${whole!.replace(/\B(?=(\d{3})+$)/g, thousand)}${rest ? `${point}${rest}` : ''}`;
}

/** As many decimals as there are, up to so many. */
const exact = (n: number, most: number): string => {
  const rounded = Math.round(n * 10 ** most) / 10 ** most;
  return pretty(rounded, (String(rounded).split('.')[1] ?? '').length);
};

const UNITS = {
  en: [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']],
  tr: [[1e9, ' Mr'], [1e6, ' Mn'], [1e3, ' B']],
} as const;

/** 122,400 as 122K, for where there is little room. */
export function short(n: number): string {
  const size = Math.abs(n);
  for (const [unit, name] of UNITS[language()]) {
    if (size >= unit * (unit === 1e3 ? 10 : 1)) return `${exact(n / unit, size >= 100 * unit ? 0 : 1)}${name}`;
  }
  return pretty(n, size > 0 && size < 10 && !Number.isInteger(n) ? 1 : 0);
}

/** 0.5 as 50%, and in Turkish as %50. */
export function percent(share: number): string {
  const p = share * 100;
  const shown = exact(Math.abs(p), p !== 0 && Math.abs(p) < 10 ? 1 : 0);
  const sign = p < 0 && shown !== '0' ? '-' : '';
  return language() === 'tr' ? `${sign}%${shown}` : `${sign}${shown}%`;
}

/** As on Bloodstat's own page for AI: the smaller an amount, the more decimals. */
export function dollars(n: number): string {
  const size = Math.abs(n);
  if (size > 0 && size < 0.00005) return `<$${pretty(0.0001, 4)}`;
  const digits = size >= 1000 ? 0 : size >= 0.1 || size === 0 ? 2 : size >= 0.01 ? 3 : 4;
  return `${n < 0 ? '-' : ''}$${pretty(size, digits)}`;
}

/** Seconds as 1 m 4 s. */
export function length(seconds: number): string {
  const s = Math.round(seconds);
  if (s < 60) return t('{s} s', { s });
  if (s < 3600) return s % 60 ? t('{m} m {s} s', { m: Math.floor(s / 60), s: s % 60 }) : t('{m} m', { m: s / 60 });
  if (s < 86_400) return t('{h} h {m} m', { h: Math.floor(s / 3600), m: Math.floor((s % 3600) / 60) });
  return t('{d} d', { d: Math.round(s / 86_400) });
}

/** How long an answer took, where a tenth of a second says something. */
export const seconds = (s: number): string => t('{s} s', { s: s < 10 ? show(Math.round(s * 10) / 10) : pretty(s) });

/** How long something took that is mostly over in a moment. */
export const millis = (ms: number): string => (ms < 1000 ? t('{ms} ms', { ms: show(Math.round(ms * 10) / 10) }) : ms < 60_000 ? seconds(ms / 1000) : length(ms / 1000));

export function ago(ms: number, now: number): string {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 5) return t('now');
  if (s < 60) return t('{n} s ago', { n: s });
  if (s < 3600) return t('{n} min ago', { n: Math.floor(s / 60) });
  if (s < 86_400) return t('{n} h ago', { n: Math.floor(s / 3600) });
  if (s < 30 * 86_400) return t('{n} d ago', { n: Math.floor(s / 86_400) });
  return dayName(ms);
}

/** How many there are of something, such as 1 event and 2 events. Turkish says it the same way for both. */
export const counted = (n: number, one: string, more: string): string => t(n === 1 ? one : more, { n: pretty(n) });

/** A wall time as 4 Nov. */
export function dayName(wall: number): string {
  const d = new Date(wall);
  return `${d.getUTCDate()} ${MONTHS[language()][d.getUTCMonth()]}`;
}

/** The same with the year. */
export const dateName = (wall: number): string => `${dayName(wall)} ${new Date(wall).getUTCFullYear()}`;

export function hourName(wall: number): string {
  const d = new Date(wall);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

/** A wall time in full, as far as the step of its chart needs it. */
export function pointName(wall: number, step: number): string {
  if (step < DAY) return step === HOUR ? `${dayName(wall)}, ${hourName(wall)}` : t('{day}, {from} to {to}', { day: dayName(wall), from: hourName(wall), to: hourName(wall + step) });
  return step > DAY ? t('Week of {day}', { day: dayName(wall) }) : dayName(wall);
}

const EVENT_NAMES: Record<string, string> = {
  $pageview: m('Page view'), $pageleave: m('Left the page'), $autocapture: m('Clicks and fields'), $identify: m('Signed in'),
  $exception: m('Error'), $web_vitals: m('Page speed'), $rageclick: m('Rage click'), $set: m('Person changed'), $screen: m('Screen'),
  $create_alias: m('Alias'), $groupidentify: m('Group changed'), $feature_flag_called: m('Asked for a flag'),
  $dead_click: m('Dead click'), $ai_generation: m('AI answer'), $ai_embedding: m('AI embedding'), $ai_trace: m('AI conversation'),
  $ai_span: m('AI step'), 'survey shown': m('Survey shown'), 'survey sent': m('Survey answered'), 'survey dismissed': m('Survey closed'),
};

/** What an event is called. Your own events keep the name that they have in your code. */
export const eventName = (event: string): string => (event in EVENT_NAMES ? t(EVENT_NAMES[event]!) : event);

/** What people call a property. `person.` stands before those of a person. */
export const KEY_NAMES: Record<string, string> = {
  event: m('Event'), timestamp: m('Time'), distinct_id: m('ID of the person'),
  $pathname: m('Page'), $current_url: m('Address'), $host: m('Host'), title: m('Title of the page'),
  $referring_domain: m('Source'), $referrer: m('Page before'), utm_source: m('Campaign'), utm_medium: m('Medium of the campaign'), utm_campaign: m('Name of the campaign'),
  $browser: m('Browser'), $browser_version: m('Version of the browser'), $browser_language: m('Language'),
  $os: m('System'), $os_version: m('Version of the system'), $device_type: m('Device'), $timezone: m('Time zone'),
  $screen_width: m('Width of the screen'), $screen_height: m('Height of the screen'), $viewport_width: m('Width of the window'), $viewport_height: m('Height of the window'),
  $session_id: m('Visit'), $session_entry_pathname: m('First page of the visit'), $session_entry_referring_domain: m('Source of the visit'),
  $el_text: m('Text that was clicked'), $lib: m('Library'), $lib_version: m('Version of the library'), $is_identified: m('Is signed in'),
  $feature_flag: m('Flag'), $feature_flag_response: m('Answer of the flag'), $issue_type: m('Kind of error'), $issue_message: m('Message of the error'),
  $web_vitals_LCP_value: m('LCP in ms'), $web_vitals_FCP_value: m('FCP in ms'), $web_vitals_CLS_value: m('CLS'), $web_vitals_INP_value: m('INP in ms'),
  $ai_model: m('AI model'), $ai_provider: m('AI provider'), $ai_total_cost_usd: m('AI cost in $'), $ai_latency: m('AI wait in s'),
  'person.name': m('Name'), 'person.email': m('Email'), 'person.$initial_referring_domain': m('First source'), 'person.$initial_pathname': m('First page'),
  created_at: m('First seen'), last_seen: m('Last seen'), events: m('Events'),
};

export const keyName = (key: string): string => (key in KEY_NAMES ? t(KEY_NAMES[key]!) : key.replace(/^person\./, ''));

export function valueName(key: string, value: string | null): string {
  if (value === null || value === '') return t('(none)');
  if (key.endsWith('referring_domain')) return value === '$direct' ? t('Direct') : value.replace(/^www\./, '');
  if (key === '$timezone') return value.slice(value.lastIndexOf('/') + 1).replaceAll('_', ' ');
  if (key === '$device_type') return value === 'Desktop' ? t('Computer') : value === 'Mobile' ? t('Phone') : value === 'Tablet' ? t('Tablet') : value;
  return key === 'event' ? eventName(value) : value;
}

/** Any value from an answer as text. */
export function show(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return exact(value, 4);
  if (typeof value === 'boolean') return value ? t('Yes') : t('No');
  return typeof value === 'string' ? value : JSON.stringify(value);
}
