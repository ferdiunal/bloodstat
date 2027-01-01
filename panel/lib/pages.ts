// The addresses of the pages that open from a list. They are the same as in Bloodstat's own dashboard, so old links work.

import { linkOf } from './insights.ts';
import type { Params } from './table.ts';

/** The list that each of them belongs to. */
export const LISTS = {
  '/event': '/events', '/person': '/people', '/cohort': '/cohorts', '/flag': '/feature-flags', '/experiment': '/experiments',
  '/survey': '/surveys', '/error': '/errors', '/replay': '/replays', '/trace': '/ai', '/query': '/queries', '/request': '/queries', '/tenants/manage': '/tenants',
} as const;

/** A person has the id that the library gave them, and not a number. */
export const pageOf = (page: keyof typeof LISTS, id: string | number, more: Params = {}): string => linkOf(page, { id: String(id), ...more });

/** The page of the menu that an address belongs to. */
export const listOf = (path: string): string => (Object.hasOwn(LISTS, path) ? LISTS[path as keyof typeof LISTS] : path);

/** A page of this website, or null. Links from before have /panel in front of it. */
export function readNext(next: string | null): string | null {
  const to = (next ?? '').replace(/^\/panel(?=[/?]|$)/, '') || '/';
  return next && /^\/(?![\\/])[^\\\r\n]*$/.test(to) ? to : null;
}
