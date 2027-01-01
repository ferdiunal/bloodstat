import { DAY, HOUR } from './time.ts';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 12345 as 12,345. */
export function pretty(n: number, decimals = 0): string {
  const [whole, rest] = Math.abs(n).toFixed(decimals).split('.');
  return `${n < 0 ? '-' : ''}${whole!.replace(/\B(?=(\d{3})+$)/g, ',')}${rest ? `.${rest}` : ''}`;
}

/** 122,400 as 122K, for where there is little room. */
export function short(n: number): string {
  const size = Math.abs(n);
  for (const [unit, name] of [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']] as const) {
    if (size >= unit * (unit === 1e3 ? 10 : 1)) {
      const x = n / unit;
      return `${Math.abs(x) >= 100 ? Math.round(x) : Math.round(x * 10) / 10}${name}`;
    }
  }
  return pretty(n, size > 0 && size < 10 && !Number.isInteger(n) ? 1 : 0);
}

export function percent(share: number): string {
  const p = share * 100;
  return `${p !== 0 && Math.abs(p) < 10 ? Math.round(p * 10) / 10 : Math.round(p)}%`;
}

/** As on Bloodstat's own page for AI: the smaller an amount, the more decimals. */
export function dollars(n: number): string {
  const size = Math.abs(n);
  if (size > 0 && size < 0.00005) return '<$0.0001';
  const digits = size >= 1000 ? 0 : size >= 0.1 || size === 0 ? 2 : size >= 0.01 ? 3 : 4;
  return `${n < 0 ? '-' : ''}$${pretty(size, digits)}`;
}

/** Seconds as 1 m 4 s. */
export function length(seconds: number): string {
  const s = Math.round(seconds);
  if (s < 60) return `${s} s`;
  if (s < 3600) return s % 60 ? `${Math.floor(s / 60)} m ${s % 60} s` : `${s / 60} m`;
  if (s < 86_400) return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} m`;
  return `${Math.round(s / 86_400)} d`;
}

export function ago(ms: number, now: number): string {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 5) return 'now';
  if (s < 60) return `${s} s ago`;
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 30 * 86_400) return `${Math.floor(s / 86_400)} d ago`;
  return dayName(ms);
}

/** A wall time as 4 Nov. */
export function dayName(wall: number): string {
  const d = new Date(wall);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

export function hourName(wall: number): string {
  const d = new Date(wall);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

/** A wall time in full, as far as the step of its chart needs it. */
export function pointName(wall: number, step: number): string {
  if (step < DAY) return step === HOUR ? `${dayName(wall)}, ${hourName(wall)}` : `${dayName(wall)}, ${hourName(wall)} to ${hourName(wall + step)}`;
  return step > DAY ? `Week of ${dayName(wall)}` : dayName(wall);
}

const EVENT_NAMES: Record<string, string> = {
  $pageview: 'Page view', $pageleave: 'Left the page', $autocapture: 'Clicks and fields', $identify: 'Signed in',
  $exception: 'Error', $web_vitals: 'Page speed', $rageclick: 'Rage click', $set: 'Person changed', $screen: 'Screen',
  $create_alias: 'Alias', $groupidentify: 'Group changed', $feature_flag_called: 'Asked for a flag',
  $dead_click: 'Dead click', $ai_generation: 'AI answer', $ai_embedding: 'AI embedding', $ai_trace: 'AI conversation',
  $ai_span: 'AI step',
};

/** What an event is called on Bloodstat's own pages. */
export const eventName = (event: string): string => EVENT_NAMES[event] ?? event;

const KEY_NAMES: Record<string, string> = {
  $pathname: 'Page', $referring_domain: 'Source', $browser: 'Browser', $os: 'System', $device_type: 'Device',
  $timezone: 'Time zone', utm_source: 'Campaign', event: 'Event',
};

export const keyName = (key: string): string => KEY_NAMES[key] ?? key;

export function valueName(key: string, value: string | null): string {
  if (value === null || value === '') return '(none)';
  if (key === '$referring_domain') return value === '$direct' ? 'Direct' : value.replace(/^www\./, '');
  if (key === '$timezone') return value.slice(value.lastIndexOf('/') + 1).replaceAll('_', ' ');
  return key === 'event' ? eventName(value) : value;
}

/** Any value from an answer as text. */
export function show(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isInteger(value) ? pretty(value) : String(Math.round(value * 10_000) / 10_000);
  return typeof value === 'string' ? value : JSON.stringify(value);
}
