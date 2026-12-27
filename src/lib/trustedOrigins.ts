/*
 * Origins whose requests may use the Payload auth cookie (Payload `csrf`, security audit M-4). Payload drops
 * the cookie from a request whose Origin is not listed, so every origin the site is served from must be here:
 *  - NEXT_PUBLIC_SITE_URL, plus its www / apex twin;
 *  - the Vercel deployment and branch URLs, when running on Vercel;
 *  - PAYLOAD_CSRF_ORIGINS: extra origins, comma separated (e.g. a second custom domain);
 *  - localhost in development.
 * Used by payload.config.ts, which the Payload CLI also loads, so no server-only imports.
 */
function origin(value: string | undefined) {
  if (!value?.trim()) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(value.trim()) ? value.trim() : `https://${value.trim()}`);
    return url.origin;
  } catch {
    return null;
  }
}

function withWwwTwin(value: string) {
  const url = new URL(value);
  if (url.hostname === 'localhost' || /^[\d.]+$/.test(url.hostname)) return [value];
  const twin = url.hostname.startsWith('www.') ? url.hostname.slice(4) : `www.${url.hostname}`;
  return [value, `${url.protocol}//${twin}${url.port ? `:${url.port}` : ''}`];
}

export function trustedOrigins(env: Record<string, string | undefined> = process.env) {
  const origins = new Set<string>();
  const site = origin(env.NEXT_PUBLIC_SITE_URL);
  if (site) for (const value of withWwwTwin(site)) origins.add(value);
  for (const name of ['VERCEL_URL', 'VERCEL_BRANCH_URL', 'VERCEL_PROJECT_PRODUCTION_URL']) {
    const value = origin(env[name]);
    if (value) origins.add(value);
  }
  for (const value of (env.PAYLOAD_CSRF_ORIGINS || '').split(',')) {
    const extra = origin(value);
    if (extra) origins.add(extra);
  }
  if (env.NODE_ENV !== 'production') {
    for (const port of ['3000', '3001']) {
      origins.add(`http://localhost:${port}`);
      origins.add(`http://127.0.0.1:${port}`);
    }
  }
  return [...origins];
}

/** Auth cookies get the Secure flag whenever the site is served over HTTPS. */
export function secureCookies(env: Record<string, string | undefined> = process.env) {
  return (env.NEXT_PUBLIC_SITE_URL || '').trim().startsWith('https://') || Boolean(env.VERCEL);
}
