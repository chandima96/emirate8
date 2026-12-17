import 'server-only';
import configPromise from '@payload-config';
import { getPayload } from 'payload';
import { sql } from '@payloadcms/db-postgres';
import { searchConsoleEnabled } from './searchConsole';
import { searchVocabulary, words } from '@/lib/seoAgent/vocabulary';

/*
 * Real search demand for one page, for the SEO content agent's get_search_terms tool:
 *  - pageQueries: what this live page is already found for in Google (Search Console, last 28 days);
 *  - areaQueries: what people search for on the site about this page's places (any page);
 *  - volumes: monthly UAE search volume for phrases built from the page's vocabulary (DataForSEO,
 *    optional, cached 30 days so a phrase is paid for at most once a month).
 * The agent still has to ground every keyword in the facts or the approved vocabulary (validator), so
 * real demand for a place this listing is not in can never reach its page.
 */

export const dataForSeoEnabled = () => Boolean(process.env.DATAFORSEO_LOGIN && process.env.DATAFORSEO_PASSWORD);
export const searchDataEnabled = () => searchConsoleEnabled() || dataForSeoEnabled();

const VOLUME_TTL_DAYS = 30;
/** UAE in DataForSEO / Google Ads location codes. */
const UAE = 2784;

async function db() {
  const payload = await getPayload({ config: await configPromise });
  return payload.db.drizzle;
}

const rowsOf = (result: any): any[] => (Array.isArray(result) ? result : result?.rows || []);
const num = (v: unknown) => (v == null ? 0 : Number(v) || 0);

/** Candidate phrases from the vocabulary, in the shapes people type: "2 bedroom apartment for sale in JVC". */
function candidatePhrases(facts: Record<string, any>) {
  const v = searchVocabulary(facts);
  const places = v.places.slice(0, 2).flatMap((p) => [p.canonical, ...p.aliases.slice(0, 1)]);
  const types = v.typePhrases.slice(0, 3);
  const intent = v.intentPhrases[0] || '';
  const out = new Set<string>();
  for (const place of places)
    for (const type of types) {
      if (intent) out.add(`${type} ${intent} in ${place}`.toLowerCase());
      out.add(`${type} ${place}`.toLowerCase());
    }
  return [...out].slice(0, 20);
}

/** Cached volumes, and a live DataForSEO lookup for the phrases not checked in the last 30 days. */
async function volumesFor(phrases: string[], signal?: AbortSignal) {
  if (!phrases.length || !dataForSeoEnabled()) return [];
  const d = await db();
  const cached = rowsOf(
    await d.execute(sql`
      SELECT query, volume FROM search_terms
      WHERE source = 'volume' AND query IN (${sql.join(phrases.map((p) => sql`${p}`), sql`, `)})
        AND checked_at > now() - (${VOLUME_TTL_DAYS} * interval '1 day')
    `),
  );
  const known = new Map<string, number>(cached.map((r) => [String(r.query), num(r.volume)]));
  const missing = phrases.filter((p) => !known.has(p));
  if (missing.length) {
    const auth = Buffer.from(`${process.env.DATAFORSEO_LOGIN}:${process.env.DATAFORSEO_PASSWORD}`).toString('base64');
    const response = await fetch('https://api.dataforseo.com/v3/keywords_data/google_ads/search_volume/live', {
      method: 'POST',
      headers: { authorization: `Basic ${auth}`, 'content-type': 'application/json' },
      body: JSON.stringify([{ keywords: missing, location_code: UAE, language_code: 'en' }]),
      signal: AbortSignal.any([AbortSignal.timeout(30_000), ...(signal ? [signal] : [])]),
    });
    const json: any = await response.json().catch(() => ({}));
    const task = json?.tasks?.[0];
    if (!response.ok || (task && task.status_code !== 20000)) throw new Error(`DataForSEO failed: ${task?.status_message || response.status}`);
    const results: any[] = Array.isArray(task?.result) ? task.result : [];
    const fresh = new Map<string, number>(missing.map((p) => [p, 0]));
    for (const r of results) if (r?.keyword) fresh.set(String(r.keyword).toLowerCase(), num(r.search_volume));
    await d.execute(sql`DELETE FROM search_terms WHERE source = 'volume' AND query IN (${sql.join(missing.map((p) => sql`${p}`), sql`, `)})`);
    await d.execute(sql`
      INSERT INTO search_terms (source, query, volume, checked_at)
      VALUES ${sql.join([...fresh].map(([q, vol]) => sql`('volume', ${q}, ${vol}, now())`), sql`, `)}
    `);
    fresh.forEach((vol, q) => known.set(q, vol));
  }
  return phrases
    .map((query) => ({ query, monthlySearchesUAE: known.get(query) ?? 0 }))
    .sort((a, b) => b.monthlySearchesUAE - a.monthlySearchesUAE);
}

/** Everything the agent's get_search_terms tool returns for one page. */
export async function searchTermsFor(target: { path: string; facts: Record<string, unknown> }, signal?: AbortSignal) {
  const facts = target.facts as Record<string, any>;
  const out: Record<string, unknown> = {};
  const notes: string[] = [];

  if (searchConsoleEnabled()) {
    const d = await db();
    if (target.path) {
      out.pageQueries = rowsOf(
        await d.execute(sql`
          SELECT query, impressions, clicks, round(ctr::numeric, 3) AS ctr, round(position::numeric, 1) AS position
          FROM search_terms WHERE source = 'gsc' AND path = ${target.path}
          ORDER BY impressions DESC LIMIT 20
        `),
      ).map((r) => ({ query: r.query, impressions: num(r.impressions), clicks: num(r.clicks), ctr: num(r.ctr), position: num(r.position) }));
    }
    // Site-wide searches that name one of this page's places, ranked by impressions, with a boost for
    // ones that also name its property type or role.
    const v = searchVocabulary(facts);
    const placeTerms = v.places.flatMap((p) => [p.canonical, ...p.aliases]).map((t) => t.toLowerCase()).filter((t) => t.length > 2);
    if (placeTerms.length) {
      const typeWords = new Set(v.typePhrases.flatMap((p) => words(p)).filter((w) => !/^\d/.test(w)));
      const rows = rowsOf(
        await d.execute(sql`
          SELECT query, sum(impressions) AS impressions, sum(clicks) AS clicks, round(avg(position)::numeric, 1) AS position
          FROM search_terms
          WHERE source = 'gsc' AND (${sql.join(placeTerms.map((t) => sql`lower(query) LIKE ${'%' + t + '%'}`), sql` OR `)})
          GROUP BY query ORDER BY sum(impressions) DESC LIMIT 200
        `),
      );
      out.areaQueries = rows
        .map((r) => ({ query: String(r.query), impressions: num(r.impressions), clicks: num(r.clicks), position: num(r.position) }))
        .map((r) => ({ ...r, score: r.impressions * (words(r.query).some((w) => typeWords.has(w)) ? 3 : 1) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 25)
        .map(({ score: _score, ...r }) => r);
    }
    if (!(out.pageQueries as unknown[] | undefined)?.length && !(out.areaQueries as unknown[] | undefined)?.length)
      notes.push('Search Console has no searches for this page or its places yet.');
  }

  if (dataForSeoEnabled()) {
    try {
      out.volumes = await volumesFor(candidatePhrases(facts), signal);
    } catch (error) {
      notes.push('Search volumes are unavailable right now: ' + (error instanceof Error ? error.message : String(error)));
    }
  }
  if (notes.length) out.notes = notes;
  return out;
}

/**
 * Published pages that Google shows often but few people click: at least `minImpressions` in the last
 * 28 days and a click-through rate under `maxCtr`. Their SEO content is worth rewriting.
 */
export async function underperformingPaths({ minImpressions = 200, maxCtr = 0.01 } = {}): Promise<Map<string, { impressions: number; ctr: number }>> {
  if (!searchConsoleEnabled()) return new Map();
  try {
    const d = await db();
    const rows = rowsOf(
      await d.execute(sql`
        SELECT path, sum(impressions) AS impressions, sum(clicks) AS clicks
        FROM search_terms WHERE source = 'gsc' AND path IS NOT NULL
        GROUP BY path HAVING sum(impressions) >= ${minImpressions} AND sum(clicks) < sum(impressions) * ${maxCtr}
      `),
    );
    return new Map(rows.map((r) => [String(r.path), { impressions: num(r.impressions), ctr: num(r.impressions) ? num(r.clicks) / num(r.impressions) : 0 }]));
  } catch (error) {
    // Before the search_terms migration has run there is simply no demand data.
    console.error('[search-terms] lookup failed:', error instanceof Error ? error.message : error);
    return new Map();
  }
}
