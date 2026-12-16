/* Pure AI-credit arithmetic (no server imports), shared by src/lib/server/aiCredits.ts and the tests. */

/*
 * 1 credit = US$0.001 of Claude spend, whatever model ran the call. Rates are Anthropic list prices in
 * US$ per million tokens; cache writes use the 5-minute TTL (1.25× input), which is what the app sends.
 * Update this table when prices change or a new model is used.
 */
type Rates = { input: number; output: number; cacheWrite: number; cacheRead: number };
const rates = (input: number, output: number, cacheRead = input / 10): Rates => ({ input, output, cacheWrite: input * 1.25, cacheRead });

const HAIKU_4_5 = rates(1, 5);
// Exact model ids first, then family fallbacks (current price of that family) for ids not listed yet.
const MODEL_RATES: [prefix: string, rates: Rates][] = [
  ['claude-haiku-4-5', HAIKU_4_5],
  ['claude-haiku-5-5', rates(0.1, 0.5)],
  ['claude-sonnet-5-5', rates(2, 10, 0.1)],
  ['claude-sonnet-5', rates(2, 10)],
  ['claude-sonnet-4-6', rates(3, 15)],
  ['claude-opus-5-5', rates(4, 20, 0.2)],
  ['claude-opus-5', rates(5, 25)],
  ['claude-opus-4', rates(5, 25)],
  ['claude-fable-5-2', rates(8, 40, 0.2)],
  ['claude-mythos-5-2', rates(8, 40, 0.2)],
  ['claude-fable-5', rates(10, 50)],
  ['claude-mythos-5', rates(10, 50)],
  ['claude-haiku', rates(1, 5)],
  ['claude-sonnet', rates(3, 15)],
  ['claude-opus', rates(5, 25)],
  ['claude-fable', rates(10, 50)],
  ['claude-mythos', rates(10, 50)],
];

/** Price per million tokens for a model. Calls with no model recorded are charged at the app's default, Haiku 4.5;
 * an unrecognised model is charged at Opus rates so a new or misconfigured model is never under-charged. */
export function modelRates(model?: string | null): Rates {
  const id = (model || '').toLowerCase().replace(/^(?:us\.|eu\.|global\.)?anthropic\./, '');
  if (!id) return HAIKU_4_5;
  return MODEL_RATES.find(([prefix]) => id.startsWith(prefix))?.[1] ?? rates(5, 25);
}

/** Haiku 4.5 weights relative to its input price; kept for docs and callers that only need the ratios. */
export const AI_CREDIT_WEIGHTS = { input: 1, output: 5, cacheWrite: 1.25, cacheRead: 0.1 };

export type ClaudeUsage = {
  input_tokens?: number;
  output_tokens?: number;
  cache_creation_input_tokens?: number;
  cache_read_input_tokens?: number;
  server_tool_use?: { web_fetch_requests?: number };
};

/** Credits for one Claude call: its real cost in thousandths of a US dollar, rounded up. */
export function creditsFromUsage(usage: ClaudeUsage | null | undefined, model?: string | null) {
  if (!usage) return 0;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
  const r = modelRates(model);
  const microDollars =
    n(usage.input_tokens) * r.input +
    n(usage.output_tokens) * r.output +
    n(usage.cache_creation_input_tokens) * r.cacheWrite +
    n(usage.cache_read_input_tokens) * r.cacheRead;
  // Round away float noise (e.g. 1.25 × 4000 = 5000.000000001) before rounding up to whole credits.
  return Math.ceil(Math.round(microDollars * 1e6) / 1e6 / 1000);
}

/** Credits reset on the 1st of each month, Dubai time (UTC+4, no daylight saving). */
const DUBAI_OFFSET_MS = 4 * 60 * 60 * 1000;
export function creditPeriod(now = new Date()) {
  const local = new Date(now.getTime() + DUBAI_OFFSET_MS);
  const start = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - DUBAI_OFFSET_MS);
  const resetsAt = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + 1, 1) - DUBAI_OFFSET_MS);
  return { start, resetsAt };
}

