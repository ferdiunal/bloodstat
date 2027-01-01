import { m } from './i18n.ts';
import type { Arm, Experiment, Metric, Outcome } from './api.ts';

export const STAGES: Record<string, { name: string; tone: 'good' | 'plain' | 'warn' }> = {
  draft: { name: m('Not started'), tone: 'plain' }, running: { name: m('Running'), tone: 'good' }, paused: { name: m('Paused'), tone: 'warn' },
  stopped: { name: m('Stopped'), tone: 'plain' }, complete: { name: m('Stopped'), tone: 'plain' }, exposure_frozen: { name: m('No new people'), tone: 'warn' },
};

/** What can happen next. */
export const MOVES: Record<string, { move: string; title: string }[]> = {
  draft: [{ move: 'launch', title: m('Start') }],
  running: [{ move: 'pause', title: m('Pause') }, { move: 'end', title: m('Stop') }],
  paused: [{ move: 'resume', title: m('Go on') }, { move: 'end', title: m('Stop') }],
};

/** What a metric says about one variant: the part of the people who did it, or how much there was for each of them. */
export function valueOf(metric: Metric, arm: Arm): number | null {
  if (arm.number_of_samples <= 0) return null;
  return (metric.metric_type === 'funnel' ? arm.step_counts?.at(-1) ?? arm.sum : arm.sum) / arm.number_of_samples;
}

/** How a variant differs from the one that it is compared with, as a part of that. */
export function liftOf(metric: Metric, baseline: Arm, arm: Arm): number | null {
  const was = valueOf(metric, baseline);
  const is = valueOf(metric, arm);
  return was && is !== null ? is / was - 1 : null;
}

/** The widest of all intervals, so that those on one page have the same scale. */
export const reach = (outcomes: Outcome[]): number =>
  Math.max(0.05, ...outcomes.flatMap((o) => o.variant_results.flatMap((a) => (a.credible_interval ?? []).map(Math.abs))));

export const daysOf = (x: Experiment, now: number): number | null =>
  (x.start_date ? Math.max(0, Math.floor(((x.end_date ? Date.parse(x.end_date) : now) - Date.parse(x.start_date)) / 86_400_000)) : null);
