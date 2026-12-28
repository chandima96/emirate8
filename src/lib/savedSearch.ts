/* Saved searches (B1): rules shared by the save dialog, the Saved page and the server. */
import { MATCH_KEYS, filterQuery, fromParams, type SearchFilters } from './propertySearch';

export const MAX_SAVED_SEARCHES = 20;

export const FREQUENCIES: [string, string, string][] = [
  ['instant', 'Instant', 'As soon as a matching property is published or reduced'],
  ['daily', 'Daily digest', 'One summary a day, only when there is something new'],
  ['off', 'Paused', 'No alerts; the search stays saved'],
];

/**
 * The exact consent wording shown next to the email checkbox. The server stores this text with the time the
 * member agreed (UAE PDPL consent record), so change it here only together with the dialog.
 */
export const EMAIL_CONSENT_TEXT =
  'Email me about new and reduced properties that match this search. I can turn these emails off at any time from Saved › Searches or with the link in each email.';

export type SavedSearchFilters = Omit<SearchFilters, 'sort' | 'page'>;

/** The filters a saved search keeps, checked the same way the search page reads the URL. */
export function savedFilters(input: unknown): SavedSearchFilters {
  const source = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const f = fromParams({
    get(key) {
      const value = source[key];
      if (Array.isArray(value)) return value.map(String).join(',');
      return value == null || value === '' ? null : String(value);
    },
  });
  return Object.fromEntries(MATCH_KEYS.map((k) => [k, f[k]])) as SavedSearchFilters;
}

/** The `/properties` link for a saved search. */
export function savedSearchHref(filters: Partial<SearchFilters>) {
  return '/properties' + filterQuery({ ...filters, sort: 'newest', page: 1 });
}
