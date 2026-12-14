/**
 * Turns any error into text that is safe to show to people using the site.
 *
 * Developer detail (SQL, driver/stack traces, network internals, JSON parse failures…) is
 * logged to the console only; the user sees the friendly fallback instead.
 */

export const GENERIC_ERROR = 'Something went wrong. Please try again.';
export const NETWORK_ERROR = 'We could not reach the server. Check your connection and try again.';

const NETWORK_PATTERNS = [/failed to fetch/i, /networkerror/i, /network request failed/i, /^load failed$/i, /\bECONN(REFUSED|RESET|ABORTED)\b/, /\bETIMEDOUT\b/, /\bENOTFOUND\b/, /\bEAI_AGAIN\b/];

const TECHNICAL_PATTERNS = [
  // SQL / database
  /failed query/i,
  /\binsert into\b/i,
  /\bselect\b[\s\S]{0,200}\bfrom\b\s+["`\w]/i,
  /\bupdate\s+["`]?\w+["`]?\s+set\b/i,
  /\bdelete\s+from\b/i,
  /\breturning\b\s+["`]/i,
  /\bparams:/i,
  /\$\d+\s*,\s*\$\d+/,
  /duplicate key value/i,
  /violates [\w\s-]*constraint/i,
  /\brelation\s+"[^"]+"/i,
  /\bcolumn\s+"[^"]+"/i,
  /\b(postgres|postgresql|pg_\w+|drizzle|mongo(db|ose)?|prisma|sqlite|sqlstate)\b/i,
  /\bdeadlock\b|\bconnection (terminated|timeout|pool)\b|too many clients/i,
  // Runtime / code errors
  /\b(TypeError|ReferenceError|SyntaxError|RangeError|EvalError|URIError)\b/,
  /cannot read propert(y|ies)/i,
  /cannot (set|destructure) propert/i,
  /is not a function/i,
  /is not defined/i,
  /\bundefined is not\b|\bnull is not\b/i,
  /unexpected (token|end of (json|input))/i,
  /is not valid json/i,
  /\bJSON\.parse\b/,
  /^\s*at\s+\S+/m,
  /\(\S+\.(?:ts|tsx|js|jsx|mjs|cjs):\d+:\d+\)/,
  /node_modules|webpack|turbopack|\.next\//i,
  /\b(ECONN\w*|EPIPE|EACCES|ENOENT|ERR_[A-Z_]+)\b/,
  /internal server error/i,
  /\[object Object\]/,
  /<\/?(html|body|!doctype)/i,
];

/** True when a message contains developer detail that should not be shown to users. */
export function isTechnicalMessage(message: string) {
  const text = message.trim();
  if (!text) return true;
  if (text.length > 280) return true;
  return NETWORK_PATTERNS.some((rx) => rx.test(text)) || TECHNICAL_PATTERNS.some((rx) => rx.test(text));
}

function rawMessage(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error) return error.message || '';
  if (error && typeof error === 'object') {
    const value = (error as { message?: unknown; error?: unknown }).message ?? (error as { error?: unknown }).error;
    if (typeof value === 'string') return value;
  }
  return '';
}

/**
 * Returns a message suitable for the UI. Technical messages are logged to the console and
 * replaced by `fallback` (or a connection message for network failures).
 */
export function userMessage(error: unknown, fallback: string = GENERIC_ERROR): string {
  const message = rawMessage(error);
  if (!message) return fallback;
  if (!isTechnicalMessage(message)) return message;
  console.error('[error]', error instanceof Error ? error : message);
  return NETWORK_PATTERNS.some((rx) => rx.test(message)) ? NETWORK_ERROR : fallback;
}
