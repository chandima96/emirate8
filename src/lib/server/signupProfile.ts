/*
 * The only profile settings a new account may choose at email sign-up (security audit M-2). Everything else
 * in a profile (trial, billing, verification, sign-in identity, review, promotion, staff role, agency…) is
 * written by the server. Used by pendingRegistration.ts; kept free of server-only imports so it is testable.
 */
const PREFERENCE_GROUPS = ['notifications', 'privacy', 'prefs'] as const;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export function signupProfile(name: string, raw: unknown) {
  const source = isRecord(raw) ? raw : {};
  const profile: Record<string, unknown> = { legalName: name, credentials: {}, trial: false };
  for (const group of PREFERENCE_GROUPS) {
    const value = source[group];
    if (!isRecord(value)) continue;
    const clean: Record<string, string | boolean> = {};
    for (const [key, setting] of Object.entries(value).slice(0, 20)) {
      if (!/^[A-Za-z]{1,40}$/.test(key)) continue;
      if (typeof setting === 'boolean') clean[key] = setting;
      else if (typeof setting === 'string') clean[key] = setting.slice(0, 60);
    }
    profile[group] = clean;
  }
  return profile;
}
