// What people and AI models said to each other. Every provider writes it down in its own way. Bloodstat's own page for it is
// in ../../src/ai.blood, and this one reads it in the same way.

type Fields = Record<string, unknown>;
const isFields = (x: unknown): x is Fields => typeof x === 'object' && x !== null && !Array.isArray(x);

/** A property that may have come as JSON in a text. */
function open(x: unknown): unknown {
  if (typeof x !== 'string' || !/^\s*[[{]/.test(x)) return x;
  try { return JSON.parse(x); } catch { return x; }
}

/** The words of a message, which can be a text, a list of parts, or something else. */
export function wordsOf(x: unknown): string {
  if (x === null || x === undefined) return '';
  if (Array.isArray(x)) return x.map(wordsOf).filter(Boolean).join('\n');
  if (!isFields(x)) return String(x);
  for (const key of ['text', 'content', 'message', 'thinking']) if (x[key] !== undefined && x[key] !== null) return wordsOf(x[key]);
  const call = isFields(x.function) ? x.function : x;
  const given = call.arguments ?? call.input ?? '';
  return typeof call.name === 'string' && call.name ? `${call.name}(${typeof given === 'string' ? given : JSON.stringify(given)})` : JSON.stringify(x);
}

export interface Turn { role: string; words: string }

/** What went in or came out, one turn after another. `who` is for those that don't say whose they are. */
export function turnsOf(raw: unknown, who: string): Turn[] {
  const all = open(raw);
  if (all === null || all === undefined || all === '') return [];
  return (Array.isArray(all) ? all : [all]).flatMap((x): Turn[] => {
    const inner: Fields = isFields(x) ? (isFields(x.message) ? x.message : x) : {};
    const calls = Array.isArray(inner.tool_calls) ? inner.tool_calls.map(wordsOf) : [];
    // A message that only calls a tool has no content, and then there is nothing else to say about it.
    const said = calls.length && (inner.content === null || inner.content === undefined || inner.content === '') ? '' : wordsOf(x);
    const words = [said, ...calls].filter((w) => w.trim()).join('\n');
    return words ? [{ role: typeof inner.role === 'string' && inner.role ? inner.role : who, words }] : [];
  });
}

/** What an error says, without the stack that the library sends along. */
export function errorOf(raw: unknown): string {
  const x = open(raw);
  return isFields(x) && typeof x.message === 'string' && x.message ? x.message : wordsOf(x);
}

export interface TraceStep {
  id: string; event: string; name: string | null; input: number | null; output: number | null; seconds: number | null; cost: number | null;
  turns: Turn[]; error: string | null;
}

const number = (x: unknown): number | null => (x === null || x === undefined || x === '' || !Number.isFinite(Number(x)) ? null : Number(x));
const text = (x: unknown): string | null => (typeof x === 'string' && x ? x : null);

/** One thing that happened in a conversation. Null for what only holds the others together. */
export function stepOf(event: string, id: string, properties: unknown): TraceStep | null {
  if (!['$ai_generation', '$ai_embedding', '$ai_span'].includes(event)) return null;
  const p = open(properties);
  const f: Fields = isFields(p) ? p : {};
  return {
    id, event, name: text(f.$ai_model) ?? text(f.$ai_span_name), input: number(f.$ai_input_tokens), output: number(f.$ai_output_tokens), seconds: number(f.$ai_latency), cost: number(f.$ai_total_cost_usd),
    turns: [...turnsOf(f.$ai_input ?? f.$ai_input_state, 'user'), ...turnsOf(f.$ai_output_choices ?? f.$ai_output_state, 'assistant')],
    error: String(f.$ai_is_error) === 'true' ? errorOf(f.$ai_error) || '' : null,
  };
}

/** What a whole conversation is called, if it says so. */
export function nameIn(rows: [event: string, properties: unknown][]): string | null {
  for (const [event, properties] of rows) {
    const p = open(properties);
    if (event === '$ai_trace' && isFields(p) && text(p.$ai_span_name)) return text(p.$ai_span_name);
  }
  return null;
}
