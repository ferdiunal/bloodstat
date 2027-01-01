// The line of code that a query comes from, and where to read it.

/** A path like `src/orders/list.rs:42`, and nothing that could lead somewhere else. */
const PLACE = /^((?:[\w.-]+\/)*[\w.-]+):(\d+)$/;
const VERSION = /^[\w.-]+$/;

/** A link to a line. `template` is what SOURCE_URL of the panel says, such as
 *  `https://github.com/you/app/blob/{version}/{file}#L{line}`. Null if there is none, or if the source is not a place in a
 *  file: then it can only be copied. */
export function sourceLink(template: string | null, source: string | null, version: string | null): string | null {
  if (!template || !source) return null;
  const place = PLACE.exec(source);
  if (!place || place[1]!.split('/').some((part) => part === '..' || part === '.')) return null;
  if (template.includes('{version}') && !(version && VERSION.test(version) && version !== '..')) return null;
  return template.replaceAll('{version}', version ?? '').replaceAll('{file}', place[1]!).replaceAll('{line}', place[2]!);
}
