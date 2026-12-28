'use client';

/* Browser calls to /api/saved-searches (B1). Errors carry the server's message. */

async function call(method: string, body?: unknown) {
  const response = await fetch('/api/saved-searches', {
    method,
    credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error: any = new Error(result.error || `Request failed (${response.status}).`);
    error.status = response.status;
    error.search = result.search;
    throw error;
  }
  return result;
}

export const listSavedSearches = () => call('GET') as Promise<{ searches: any[]; alerts: any[] }>;
export const createSavedSearch = (input: { name: string; filters: unknown; frequency: string; emailAlerts: boolean; consent: boolean }) =>
  call('POST', input);
export const updateSavedSearch = (id: number, change: Record<string, unknown>) => call('PATCH', { id, ...change });
export const deleteSavedSearch = (id: number) => call('DELETE', { id });
