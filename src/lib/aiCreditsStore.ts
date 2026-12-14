/* Client-side AI-credit balance shared by every AI widget on the page (listing autofill, profile autofill,
 * translation, subscription meter). Loaded from /api/ai-credits; AI routes return `credits` with each answer,
 * which updates every view. The balance belongs to one account on one plan, so `src/lib/store.ts` calls
 * `resetAiCredits()` whenever the signed-in user, their plan or their trial changes. */

export type AiCredits = { allowance: number; used: number; remaining: number; resetsAt: string; shared: boolean; enforced: boolean };

let state: AiCredits | null = null;
/** True once a load finished without a balance (signed out, network error): stop showing the placeholder. */
let failed = false;
let loading: Promise<void> | null = null;
/** Bumped on every reset, so a reply for the previous account or plan is ignored. */
let generation = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

export const aiCreditsSnapshot = () => state;
export const aiCreditsFailed = () => failed;

export function subscribeAiCredits(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function setAiCredits(next: unknown) {
  if (!next || typeof next !== 'object' || typeof (next as AiCredits).remaining !== 'number') return;
  state = next as AiCredits;
  failed = false;
  emit();
}

export function refreshAiCredits() {
  if (loading) return loading;
  const gen = generation;
  const current: Promise<void> = fetch('/api/ai-credits', { credentials: 'same-origin', cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((json) => {
      if (gen === generation) setAiCredits(json?.credits);
    })
    .catch(() => {})
    .finally(() => {
      if (loading === current) loading = null;
      if (gen === generation && !state && !failed) {
        failed = true;
        emit();
      }
    });
  loading = current;
  return current;
}

/**
 * Forget the cached balance (another user, plan or trial state) and reload it if anything is showing it.
 * `reload: false` (sign-out) only clears it: there is no balance to show without a session.
 */
export function resetAiCredits({ reload = true }: { reload?: boolean } = {}) {
  generation += 1;
  state = null;
  failed = !reload;
  loading = null;
  emit();
  if (reload && listeners.size) refreshAiCredits();
}

/** Read an AI route's JSON reply and pick up the balance it carries (success, 402 and other errors alike). */
export async function readAiResponse(response: Response) {
  const json = await response.json().catch(() => ({}));
  setAiCredits(json?.credits);
  return json;
}
