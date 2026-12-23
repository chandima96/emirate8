/*
 * Approved search vocabulary for the SEO content agent (browser-safe). Searchers and portals name the
 * same place and product in several ways ("JVC" / "Jumeirah Village Circle", "2BR" / "2 bed"). The agent
 * gets the terms that fit one page's facts, writes the canonical name first, and may add one common
 * alias; the validator rejects keywords whose words come from neither the facts nor this vocabulary.
 * Kept apart from the fact sheet, so changing it never changes a page's fact hash.
 */

/** Canonical community name → the short forms people search with. Matching is case-insensitive. */
export const COMMUNITY_ALIASES: Record<string, string[]> = {
  'Dubai Marina': ['Marina'],
  'Jumeirah Lake Towers': ['JLT'],
  'Jumeirah Beach Residence': ['JBR'],
  'Jumeirah Village Circle': ['JVC'],
  'Jumeirah Village Triangle': ['JVT'],
  'Jumeirah Golf Estates': ['JGE'],
  'Jumeirah Park': [],
  'Jumeirah Islands': [],
  'Downtown Dubai': ['Downtown', 'Burj Khalifa District'],
  'Business Bay': [],
  'Palm Jumeirah': ['The Palm', 'Palm'],
  'Dubai Hills Estate': ['Dubai Hills'],
  'Dubai Creek Harbour': ['Creek Harbour', 'The Lagoons'],
  'Dubai International Financial Centre': ['DIFC'],
  'Mohammed Bin Rashid City': ['MBR City', 'MBR'],
  'Dubai Silicon Oasis': ['DSO'],
  'Dubai Sports City': ['Sports City'],
  'Dubai Production City': ['IMPZ'],
  'Dubai Investments Park': ['DIP'],
  'Dubai Land': ['Dubailand'],
  'Dubai South': ['Dubai World Central', 'DWC'],
  'Motor City': [],
  'International City': [],
  'Discovery Gardens': [],
  'Al Furjan': [],
  'Arabian Ranches': [],
  'Arabian Ranches 2': [],
  'Arabian Ranches 3': [],
  'Al Barari': [],
  'City Walk': [],
  'Damac Hills': ['Akoya'],
  'Damac Hills 2': ['Akoya Oxygen'],
  'Town Square': [],
  'Emaar Beachfront': [],
  'Bluewaters Island': ['Bluewaters'],
  'Meydan': ['Meydan City'],
  'Sobha Hartland': [],
  'Tilal Al Ghaf': [],
  'The Valley': [],
  'The Springs': ['Springs'],
  'The Meadows': ['Meadows'],
  'The Greens': ['Greens'],
  'The Views': ['Views'],
  'Emirates Hills': [],
  'Al Barsha': [],
  'Barsha Heights': ['Tecom'],
  'Al Jaddaf': [],
  'Culture Village': [],
  'Mirdif': [],
  'Deira': [],
  'Bur Dubai': [],
  'Al Reem Island': ['Reem Island'],
  'Saadiyat Island': ['Saadiyat'],
  'Yas Island': ['Yas'],
  'Al Raha Beach': ['Raha Beach'],
  'Al Marjan Island': ['Marjan Island'],
};

const norm = (s: unknown) => String(s ?? '').trim().replace(/\s+/g, ' ');
const lower = (s: unknown) => norm(s).toLowerCase();

const aliasIndex = (() => {
  const index = new Map<string, string>();
  for (const [canonical, aliases] of Object.entries(COMMUNITY_ALIASES)) {
    index.set(canonical.toLowerCase(), canonical);
    for (const alias of aliases) if (!index.has(alias.toLowerCase())) index.set(alias.toLowerCase(), canonical);
  }
  return index;
})();

/** The canonical spelling of a community name or alias, or the name itself when it is not listed. */
export function canonicalPlace(name: unknown): string {
  const n = norm(name);
  return aliasIndex.get(n.toLowerCase()) || n;
}

/** How searchers phrase each property type; the first entry is the form to lead with. */
const TYPE_PHRASES: Record<string, string[]> = {
  apartment: ['apartment', 'flat'],
  penthouse: ['penthouse'],
  duplex: ['duplex', 'duplex apartment'],
  'hotel apartment': ['hotel apartment', 'serviced apartment'],
  villa: ['villa', 'house'],
  townhouse: ['townhouse', 'town house'],
  'residential building': ['residential building', 'building'],
  office: ['office', 'office space'],
  'shop / retail': ['retail shop', 'shop', 'retail space'],
  showroom: ['showroom'],
  warehouse: ['warehouse'],
  'commercial villa': ['commercial villa'],
  'commercial building': ['commercial building'],
  factory: ['factory'],
  'labour accommodation': ['labour accommodation', 'labour camp'],
  'residential plot': ['residential plot', 'residential land'],
  'commercial plot': ['commercial plot', 'commercial land'],
  'industrial plot': ['industrial plot', 'industrial land'],
  'mixed-use plot': ['mixed-use plot', 'mixed-use land'],
};

export type SearchVocabulary = {
  /** Canonical place names for this page (building, project, community, area, emirate), most specific first. */
  places: { canonical: string; aliases: string[] }[];
  /** Property-type phrases as searchers type them, e.g. "2 bedroom apartment", "2BR apartment". */
  typePhrases: string[];
  /** Purpose and status phrases, e.g. "for sale", "off-plan", "ready to move". */
  intentPhrases: string[];
  /** Features stated in the facts that people search for (views, furnishing, amenities). */
  featurePhrases: string[];
};

/** The vocabulary that fits one page's facts (property or broker fact sheet from ./facts). */
export function searchVocabulary(facts: Record<string, any>): SearchVocabulary {
  const placeNames = [facts.building, facts.project, facts.subcommunity, facts.community, facts.area, ...(facts.areasCovered || []), facts.emirate]
    .map(norm)
    .filter(Boolean);
  const seen = new Set<string>();
  const places: SearchVocabulary['places'] = [];
  for (const name of placeNames) {
    const canonical = canonicalPlace(name);
    if (seen.has(canonical.toLowerCase())) continue;
    seen.add(canonical.toLowerCase());
    places.push({ canonical, aliases: COMMUNITY_ALIASES[canonical] || [] });
  }

  const typePhrases: string[] = [];
  const intentPhrases: string[] = [];
  if (facts.propertyType) {
    const base = TYPE_PHRASES[lower(facts.propertyType)] || [lower(facts.propertyType)];
    const beds = facts.bedrooms;
    if (beds === 'studio') typePhrases.push('studio ' + base[0], 'studio', ...base.slice(0, 1));
    else if (Number(beds) > 0) {
      const n = Number(beds);
      typePhrases.push(`${n} bedroom ${base[0]}`, `${n} bed ${base[0]}`, `${n}BR ${base[0]}`, `${n} bedroom`, ...base);
    } else typePhrases.push(...base);
    intentPhrases.push(facts.purpose === 'rent' ? 'for rent' : 'for sale');
    if (facts.purpose === 'rent') intentPhrases.push('to rent', 'annual rent');
    else intentPhrases.push('to buy');
    if (facts.completion === 'off-plan') intentPhrases.push('off-plan', 'new launch', 'payment plan');
    if (facts.completion === 'ready') intentPhrases.push('ready', facts.purpose === 'rent' ? 'ready to move in' : 'ready to move');
  } else {
    // Broker or agency profile.
    const role =
      facts.kind === 'developer'
        ? ['property developer', 'real estate developer', 'developer projects']
        : facts.kind === 'agency'
          ? ['real estate agency', 'property agency', 'real estate company']
          : ['real estate agent', 'property broker', 'property consultant', 'realtor'];
    typePhrases.push(...role, ...(facts.specialties || []).map(lower));
    intentPhrases.push(...(facts.kind === 'developer' ? ['buy', 'off-plan', 'new launch', 'payment plan'] : ['buy', 'rent', 'sell', 'property management']));
    if (facts.reraRegistrationVerified) intentPhrases.push('RERA registered', 'RERA certified');
    for (const language of facts.languages || []) intentPhrases.push(`${norm(language)} speaking`);
  }

  const featurePhrases = [
    ...(facts.views || []).map((v: string) => lower(v).replace(/\s*view$/, '') + ' view'),
    facts.furnishing ? lower(facts.furnishing) : '',
    ...(facts.amenities || []).map(lower),
    ...(facts.highlights || []).map(lower),
  ].filter(Boolean);

  const unique = (xs: string[]) => [...new Set(xs.map(norm).filter(Boolean))];
  return { places, typePhrases: unique(typePhrases), intentPhrases: unique(intentPhrases), featurePhrases: unique(featurePhrases).slice(0, 30) };
}

/** Every word the vocabulary allows, lower-cased, for grounding keywords. */
export function vocabularyWords(v: SearchVocabulary): Set<string> {
  const text = [
    ...v.places.flatMap((p) => [p.canonical, ...p.aliases]),
    ...v.typePhrases,
    ...v.intentPhrases,
    ...v.featurePhrases,
  ].join(' ');
  return new Set(words(text));
}

/** Lower-cased words of a text (letters, digits and the BR/sqft style tokens). */
export function words(text: string): string[] {
  return lower(text)
    .split(/[^a-z0-9؀-ۿ]+/i)
    .filter(Boolean);
}

/** Generic search words that need no grounding in the facts. */
export const GENERIC_WORDS = new Set([
  'a', 'an', 'and', 'the', 'in', 'at', 'on', 'of', 'for', 'to', 'with', 'near', 'by', 'from',
  'dubai', 'uae', 'abu', 'dhabi', 'sharjah', 'ajman', 'emirates', 'united', 'arab',
  'sale', 'rent', 'buy', 'buying', 'renting', 'property', 'properties', 'home', 'homes', 'unit', 'units', 'listing',
  'real', 'estate', 'agent', 'agents', 'broker', 'brokers', 'agency', 'agencies',
  'bed', 'beds', 'bedroom', 'bedrooms', 'br', 'bhk', 'bath', 'bathrooms', 'sqft', 'sq', 'ft',
  'new', 'ready', 'move', 'off', 'plan', 'offplan', 'yearly', 'annual', 'monthly', 'price', 'aed',
]);
