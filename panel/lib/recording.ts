// Reads a recording as Bloodstat gives it: a window and something that happened in it on each line.

export interface Happened { type: number; timestamp: number; data?: Record<string, unknown> }

const unzip = async (bytes: Uint8Array): Promise<string> => new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))).text();

/** posthog-js zips the large parts once more, and writes them as text. */
async function open(e: Happened & { cv?: string; data?: unknown }): Promise<Happened> {
  if (!e.cv) return e as Happened;
  const inner = async (v: unknown): Promise<unknown> => (typeof v === 'string' && v.charCodeAt(0) === 0x1f ? JSON.parse(await unzip(Uint8Array.from(v, (c) => c.charCodeAt(0)))) : v);
  if (typeof e.data === 'string') return { ...e, data: (await inner(e.data)) as Record<string, unknown> };
  const data: Record<string, unknown> = { ...(e.data as Record<string, unknown>) };
  for (const k of ['texts', 'attributes', 'removes', 'adds']) if (k in data) data[k] = await inner(data[k]);
  return { ...e, data };
}

/** All of a recording in the order in which it happened, or only what happened in one window. */
export async function readRecording(text: string, only?: string): Promise<Happened[]> {
  const all: Happened[] = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    const [window, e] = JSON.parse(line) as [string, Happened];
    if (e && typeof e.timestamp === 'number' && (!only || window === only)) all.push(e);
  }
  return (await Promise.all(all.map(open))).sort((a, b) => a.timestamp - b.timestamp);
}

/** Whether there is a whole picture of the page in it. Without one there is nothing that the changes could be made to. */
export const isPlayable = (all: Happened[]): boolean => all.length > 1 && all.some((e) => e.type === 2);

export interface ConsoleLine { at: number; bad: boolean; text: string }

const plain = (s: unknown): string => {
  try { const v: unknown = JSON.parse(String(s)); return typeof v === 'string' ? v : String(s); } catch { return String(s); }
};

/** What the page wrote to its console. */
export function consoleOf(all: Happened[], most = 500): ConsoleLine[] {
  return all.filter((e) => e.type === 6 && e.data?.plugin === 'rrweb/console@1').slice(0, most).map((e) => {
    const { level, payload } = (e.data!.payload ?? {}) as { level?: string; payload?: unknown };
    return { at: e.timestamp, bad: level === 'error', text: [payload ?? []].flat().map(plain).join(' ').slice(0, 400) };
  });
}

/** The same without the errors that are among the moments already, because the browser writes those down too. */
export const withoutKnown = (lines: ConsoleLine[], errors: string[]): ConsoleLine[] =>
  lines.filter((l) => !(l.text.startsWith('Uncaught ') && errors.some((e) => l.text.includes(e))));

/** What to play to see the page as it was at one moment: the last whole picture before it, and what changed after that. */
export function momentOf(all: Happened[], at: number): { events: Happened[]; until: number } | null {
  let from = all.findLastIndex((e) => e.type === 2 && e.timestamp <= at);
  if (from < 0) from = all.findIndex((e) => e.type === 2);
  if (from < 0) return null;
  const first = all[from]!;
  const size = all.findLastIndex((e, i) => i < from && e.type === 4);
  const until = Math.max(at, first.timestamp);
  return {
    until,
    events: [
      ...(size < 0 ? [] : [{ ...all[size]!, timestamp: first.timestamp }]),
      ...all.slice(from).filter((e) => e.timestamp <= until && e.type !== 4),
      // So that there is something after it, and it doesn't end on the way.
      { type: 5, data: { tag: 'end', payload: {} }, timestamp: until + 1 },
    ],
  };
}

/** Where a visit is, as 1:04. */
export function playTime(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  const [h, m] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60)];
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`;
}
