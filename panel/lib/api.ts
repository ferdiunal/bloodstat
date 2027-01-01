// Talks to Bloodstat's API, which has the same addresses and fields as PostHog's.

import { t } from './i18n.ts';

export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export interface Table { columns: string[]; rows: unknown[][]; more: boolean; read: number; seconds: number }

/** When one server has many tenants, `tenant_id` says whose this is, and is null for the main Bloodstat. `admin` is there in a
 *  browser where somebody may open all of them. See ../../tenants. */
export interface Project { name: string; timezone: string; api_token: string; ingested_event: boolean; session_recording_opt_in: boolean; tenant_id?: string | null; admin?: true }

export interface Tenant { id: string; name: string; api_token: string; created_at: string; updated_at: string }

/** What somebody has to be or to have done. Only those about something people did have the fields of the second line. */
export interface Condition {
  key: string; type?: string; operator?: string; value?: unknown; negation?: boolean;
  operator_value?: number; time_value?: number | string; time_interval?: string; event_type?: string; event_filters?: unknown[] | null; explicit_datetime?: unknown; explicit_datetime_to?: unknown;
}

export interface Group { properties?: Condition[]; rollout_percentage?: number | null; variant?: string | null; aggregation_group_type_index?: number | null }
export interface Flag {
  id: number; key: string; name: string; active: boolean; created_at: string; creation_context: string; experiment_set?: number[];
  filters: {
    groups?: Group[]; multivariate?: { variants: Variant[] } | null; payloads?: Record<string, unknown>;
    aggregation_group_type_index?: number | null; early_exit?: boolean; feature_enrollment?: boolean | null; holdout?: object | null;
  };
}
export interface Variant { key: string; name?: string; rollout_percentage: number }

export interface Metric { kind: string; metric_type: string; name?: string }
export interface Experiment {
  id: number; name: string; description: string; status: string; start_date: string | null; end_date: string | null;
  feature_flag_key: string; feature_flag: { id: number } | null; parameters: { feature_flag_variants?: Variant[] }; metrics: Metric[]; metrics_secondary?: Metric[];
}
export interface Arm {
  key: string; number_of_samples: number; sum: number; step_counts: number[] | null; validation_failures: string[];
  chance_to_win?: number | null; credible_interval?: [number, number] | null; significant?: boolean;
}
export interface Outcome { baseline: Arm; variant_results: Arm[]; excluded_multiple_variants: number }

export interface Survey {
  id: string; name: string; description: string; start_date: string | null; end_date: string | null;
  type: string; questions: Question[]; conditions: { url?: string; urlMatchType?: string; linkedFlagVariant?: string } | null; linked_flag_id: number | null;
}
export interface Question {
  id: string; type: string; question: string; choices?: string[]; link?: string | null; scale?: number; display?: string; lowerBoundLabel?: string; upperBoundLabel?: string;
}
export interface SurveyStats {
  stats: Record<string, { total_count: number; unique_persons: number } | undefined>;
  rates: { response_rate: number; dismissal_rate: number };
  per_question_stats?: {
    question_id: string; question_text: string; question_type: string; response_count: number;
    distribution: Record<string, number>; average: number | null;
  }[];
}
export interface SurveyAnswer {
  uuid: string; distinct_id: string; session_id: string | null; submitted_at: string;
  answers: { question_id: string; question_text: string; question_type: string; answer: string | string[] | null }[];
}

export interface Cohort {
  id: number; name: string; description: string; count: number | null; is_static: boolean; created_at: string;
  query?: object | null; filters?: { properties?: { type?: string; values?: Condition[] } };
}

export interface Person {
  id: number; uuid: string; name: string; distinct_ids: string[]; properties: Record<string, unknown>;
  created_at: string | null; last_seen_at: string | null;
}

export type IssueStatus = 'active' | 'resolved' | 'suppressed';
export interface Issue {
  id: string; fingerprint: string; status: IssueStatus; name: string | null; description: string | null;
  first_seen: string; last_seen: string; occurrences: number; users: number; source: string | null;
}

export interface PropertyName { name: string; property_type: string | null }

export interface Recording {
  id: string; distinct_id: string; recording_duration: number; start_time: string; click_count: number;
  keypress_count: number; console_error_count: number; start_url: string | null; ongoing: boolean;
  person: { id: number | null; name: string } | null;
}

export interface EventDetail {
  id: string; event: string; distinct_id: string; timestamp: string; properties: Record<string, unknown>;
}

/** A chart on the overview. `source` is there if it is one in SQL. */
export interface SavedQuery {
  kind: string; source?: { kind: string; query: string }; display?: string; interval?: string; bloodstat_page?: string; properties?: unknown;
  series?: { event?: string | null; math?: string; properties?: { key: string; value?: unknown }[] }[];
  dateRange?: { date_from?: string | null }; breakdownFilter?: { breakdown?: unknown };
  funnelsFilter?: { funnelWindowInterval?: number; funnelWindowIntervalUnit?: string };
  retentionFilter?: { period?: string; targetEntity?: { id?: string }; returningEntity?: { id?: string } };
}
export interface Saved { id: number; name: string; query: SavedQuery }

export interface Page<T> { count?: number; next: string | null; results: T[] }

type Query = Record<string, string | number | boolean | undefined>;

const PROJECT = '/api/projects/1/';

function search(query: Query = {}): string {
  const parts = Object.entries(query).filter(([, v]) => v !== undefined && v !== '');
  return parts.length ? `?${parts.map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&')}` : '';
}

/**
 * In a browser the panel has the same address as Bloodstat, so `base` is empty and the cookie of the login says who asks.
 * On a phone there is a `key` instead.
 */
export class Api {
  readonly base: string;
  private readonly key: string | null;
  private readonly onRefused: (why: 'key' | 'tenant') => void;
  /** Whose data is meant. Another tab can open another tenant, and this one should never get or change that one's. */
  readonly tenant: string | null | undefined;

  constructor(base: string, key: string | null, onRefused: (why: 'key' | 'tenant') => void = () => {}, tenant?: string | null) {
    this.base = base;
    this.key = key;
    this.onRefused = onRefused;
    this.tenant = tenant;
  }

  async send<T>(method: string, path: string, body?: unknown, signal?: AbortSignal, more: Record<string, string> = {}): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json', ...more };
    if (this.key) headers.Authorization = `Bearer ${this.key}`;
    if (this.tenant !== undefined) headers['X-Bloodstat-Tenant'] = this.tenant ?? '';
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    let r: Response;
    try {
      r = await fetch(this.base + path, {
        method, headers, signal,
        body: body === undefined ? undefined : JSON.stringify(body),
        credentials: this.key ? 'omit' : 'same-origin',
      });
    } catch (e) {
      if (signal?.aborted) throw e;
      throw new ApiError(t("Bloodstat doesn't answer. Is it running, and are you online?"), 0);
    }
    if (r.status === 204) return undefined as T;
    const text = await r.text();
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      // 404 is only for what Bloodstat itself doesn't have.
      throw new ApiError(t('There is something else than Bloodstat at {address}.', { address: this.base || t('this address') }), r.ok || r.status === 404 ? 421 : r.status);
    }
    if (r.ok) return json as T;
    const { code, detail } = json as { code?: unknown; detail?: unknown };
    if (r.status === 401) this.onRefused('key');
    if (code === 'other_tenant') this.onRefused('tenant');
    throw new ApiError(typeof detail === 'string' ? detail : t('Bloodstat answered with {status}.', { status: r.status }), r.status);
  }

  get = <T,>(path: string, query?: Query, signal?: AbortSignal) => this.send<T>('GET', `${PROJECT}${path}${search(query)}`, undefined, signal);
  post = <T,>(path: string, body: unknown = {}, signal?: AbortSignal) => this.send<T>('POST', PROJECT + path, body, signal);
  patch = <T,>(path: string, body: unknown) => this.send<T>('PATCH', PROJECT + path, body);
  remove = (path: string) => this.send<void>('DELETE', PROJECT + path);

  /** A recording, one thing that happened on each line. They are large, so they stay as text until they are played. */
  async recording(id: string, signal?: AbortSignal): Promise<string> {
    const r = await this.raw('GET', `${PROJECT}session_recordings/${encodeURIComponent(id)}/snapshots/?source=blob_v2&blob_key=0`, undefined, signal);
    if (!r.ok) throw new ApiError(t('Bloodstat answered with {status}.', { status: r.status }), r.status);
    return r.text();
  }

  /** What only Bloodstat's own pages know, and not its API. Those want a cookie, which a phone gets with the key first.
   *  With `fields` it is as if somebody had pressed a button there, and without them it only reads the page. */
  async page(path: string, fields?: Record<string, string>, signal?: AbortSignal): Promise<string> {
    const form = (of: Record<string, string>) => Object.entries(of).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
    if (this.key) await this.raw('POST', '/login?next=/health', form({ key: this.key }), signal);
    const r = await this.raw(fields ? 'POST' : 'PUT', path, fields ? form(fields) : '', signal);
    const text = await r.text();
    if (r.ok) return text;
    if (r.status === 401) this.onRefused('key');
    if (r.status === 409) this.onRefused('tenant');
    throw new ApiError(t('Bloodstat answered with {status}.', { status: r.status }), r.status);
  }

  /** A file that everybody may have. */
  async file(path: string, signal?: AbortSignal): Promise<string> {
    const r = await this.raw('GET', path, undefined, signal);
    if (!r.ok) throw new ApiError(t('Bloodstat answered with {status}.', { status: r.status }), r.status);
    return r.text();
  }

  private async raw(method: string, path: string, body?: string, signal?: AbortSignal): Promise<Response> {
    const headers: Record<string, string> = {};
    if (this.key) headers.Authorization = `Bearer ${this.key}`;
    if (this.tenant !== undefined) headers['X-Bloodstat-Tenant'] = this.tenant ?? '';
    if (body !== undefined) headers['Content-Type'] = 'application/x-www-form-urlencoded';
    try {
      return await fetch(this.base + path, { method, headers, signal, body, credentials: this.key ? 'include' : 'same-origin' });
    } catch (e) {
      if (signal?.aborted) throw e;
      throw new ApiError(t("Bloodstat doesn't answer. Is it running, and are you online?"), 0);
    }
  }

  /** Answers a question in SQL. */
  async sql(sql: string, signal?: AbortSignal): Promise<Table> {
    const r = await this.post<{ columns: string[]; results: unknown[][]; hasMore: boolean; events_read: number; seconds: number }>(
      'query/', { query: { kind: 'HogQLQuery', query: sql } }, signal);
    return { columns: r.columns, rows: r.results, more: r.hasMore, read: r.events_read, seconds: r.seconds };
  }

  /** Answers a funnel, a retention table, a trend or an experiment. */
  async insight<T>(query: object, signal?: AbortSignal): Promise<T> {
    return (await this.post<{ results: T }>('query/', { query }, signal)).results;
  }

  outcome = (id: number, metric: Metric, signal?: AbortSignal) =>
    this.post<Outcome>('query/', { query: { kind: 'ExperimentQuery', experiment_id: id, metric } }, signal);
}

/** What somebody typed or pasted as the address, which may be the whole link that Bloodstat prints when it starts:
 *  `http://localhost:7777/login?key=key_…`. Null if it can't be an address. */
export function readAddress(text: string): { base: string; key: string | null } | null {
  const given = text.trim();
  if (!given) return null;
  const local = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1)/.test(given);
  const full = /^https?:\/\//i.test(given) ? given : /^[a-z][a-z\d+.-]*:\/\//i.test(given) ? '' : `${local ? 'http' : 'https'}://${given}`;
  const m = /^(https?):\/\/((?:\[[\da-f:.]+\]|[\p{L}\d.-]+)(?::\d{1,5})?)(?:\/[^?#\s]*)?(\?[^#\s]*)?(?:#|$)/iu.exec(full);
  if (!m) return null;
  const key = /[?&](?:key|personal_api_key)=([^&]+)/.exec(m[3] ?? '');
  return { base: `${m[1]!.toLowerCase()}://${m[2]}`, key: key ? decodeURIComponent(key[1]!) : null };
}
