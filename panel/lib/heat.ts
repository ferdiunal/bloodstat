// What a heatmap is made of. The drawing is in ../components/heatdraw.ts.

import { counted, percent } from './format.ts';
import { m } from './i18n.ts';
import { plain } from './setup.ts';

export type HeatKind = 'clicks' | 'rage' | 'movement' | 'scrolling';
export const HEAT_KINDS: { id: HeatKind; label: string }[] = [
  { id: 'clicks', label: m('Clicks') }, { id: 'rage', label: m('Rage clicks') }, { id: 'movement', label: m('Movement') }, { id: 'scrolling', label: m('Scrolling') },
];
export type HeatScreen = 'computer' | 'phone';
export const HEAT_SCREENS: { id: HeatScreen; label: string }[] = [{ id: 'computer', label: m('Computers') }, { id: 'phone', label: m('Phones') }];

/** The colours from nothing to the most, as on other heatmaps. The last number is how much of the page a colour covers. */
export const HEAT_COLOURS: { at: number; rgba: [number, number, number, number] }[] = [
  { at: 0, rgba: [124, 110, 255, 0] }, { at: 0.08, rgba: [124, 118, 255, 0.2] }, { at: 0.22, rgba: [88, 140, 255, 0.4] }, { at: 0.36, rgba: [64, 224, 224, 0.5] }, { at: 0.5, rgba: [150, 236, 90, 0.58] },
  { at: 0.63, rgba: [252, 232, 66, 0.66] }, { at: 0.77, rgba: [252, 128, 38, 0.72] }, { at: 0.9, rgba: [216, 24, 12, 0.78] }, { at: 1, rgba: [120, 0, 0, 0.84] },
];

/** What `/heatmaps/places` answers. `places` has five numbers for each place: the size of the screen, x, y, whether it stays there
 *  when the page scrolls (1 from the top, 2 from the bottom), and how often. */
export interface Heat {
  all: number; people: number; width: number; height: number; record: boolean;
  /** Recordings to take the page from, the best first, and the moment in each. */
  shots: { id: string; window: string; at: number; width: number; height: number }[];
  /** The demo has no recordings, and makes up its pages. */
  shop: { path: string; title: string; button: string } | null;
  sizes: [number, number][]; places: number[];
}

/** So many of a kind, in words. */
export function countedHeat(kind: HeatKind, n: number): string {
  if (kind === 'clicks') return counted(n, m('{n} click'), m('{n} clicks'));
  if (kind === 'rage') return counted(n, m('{n} rage click'), m('{n} rage clicks'));
  if (kind === 'movement') return counted(n, m('{n} stop of the mouse'), m('{n} stops of the mouse'));
  return counted(n, m('{n} page view'), m('{n} page views'));
}

export const partOf = (n: number, all: number): string => percent(all > 0 ? Math.round((n / all) * 1000) / 1000 : 0);

export interface Place { s: number; w: number; h: number; x: number; y: number; fixed: number; n: number }

export function placesOf(heat: Heat): Place[] {
  const out: Place[] = [];
  for (let i = 0; i + 4 < heat.places.length; i += 5) {
    const [s, x, y, fixed, n] = heat.places.slice(i, i + 5) as [number, number, number, number, number];
    const size = heat.sizes[s];
    if (size) out.push({ s, w: size[0], h: size[1], x, y, fixed, n });
  }
  return out;
}

export interface Point { x: number; y: number; n: number }

/** How many came as far down as this. */
export function shareAt(points: Point[], y: number): { n: number; all: number; part: number } {
  let n = 0;
  let all = 0;
  for (const p of points) { all += p.n; if (p.y >= y) n += p.n; }
  return { n, all, part: all ? n / all : 0 };
}

/** How far down this part of them came. */
export function depthOf(points: Point[], part: number): number {
  let n = part * shareAt(points, 0).all;
  for (const p of [...points].sort((a, b) => b.y - a.y)) { n -= p.n; if (n <= 0) return p.y; }
  return 0;
}

export interface HeatPage { page: string; name: string; n: number }

/** 1.2K as a number. */
const unshort = (text: string): number => (Number.parseFloat(text) || 0) * ({ K: 1e3, M: 1e6, B: 1e9 }[text.trim().slice(-1)] ?? 1);

/** The pages that have heat, the warmest first. Only Bloodstat's own page knows them, and they are in its HTML. If nobody chose
 *  a kind of screen or a page, it also says what it took. */
export function readHeatPages(html: string): { pages: HeatPage[]; kind: HeatKind; screen: HeatScreen; page: string } | null {
  const from = /data-from="\/heatmaps\/places\?([^"]*)"/.exec(html);
  if (!from) return null;
  const chosen = new URLSearchParams(plain(from[1]!));
  const pages = [...html.matchAll(/<li><a href="\/heatmaps\?[^"]*"[^>]*? title="([^"]*)"[^>]*>(.*?)<\/a><\/li>/gs)].map(([, page, inside]): HeatPage => ({
    page: plain(page!), name: plain((/<span>(.*)<\/span>/s.exec(inside!)?.[1] ?? '').replace(/<[^>]*>/g, '')).trim(), n: unshort(/<b>([^<]*)<\/b>\s*$/.exec(inside!)?.[1] ?? ''),
  }));
  return { pages, kind: (chosen.get('kind') ?? 'clicks') as HeatKind, screen: chosen.get('screen') === 'phone' ? 'phone' : 'computer', page: chosen.get('page') ?? '' };
}

/** A short number that is another one for another text. */
export function sumOf(text: string): string {
  let sum = 2166136261;
  for (let i = 0; i < text.length; i++) sum = Math.imul(sum ^ text.charCodeAt(i), 16777619);
  return (sum >>> 0).toString(36);
}
