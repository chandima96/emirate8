/*
 * Deterministic checks on what the SEO content agent wants to save. Failures go back to the agent as
 * tool errors so it can correct itself; content that never passes is not stored.
 */
import { GENERIC_WORDS, searchVocabulary, vocabularyWords, words, type SearchVocabulary } from './vocabulary';

export type SeoDraft = {
  title: string;
  metaDescription: string;
  faq: { question: string; answer: string }[];
  issues: string[];
};

export const LIMITS = {
  title: [20, 60],
  metaDescription: [70, 160],
  faq: [3, 5],
  question: [10, 120],
  answer: [20, 320],
  issues: 10,
} as const;

/** Claims the agent must never make unless the record itself says so. */
const CLAIMS: [RegExp, string][] = [
  [/\b(rental )?yields?\b/i, 'rental yield'],
  [/\broi\b|return on investment|investment returns?/i, 'investment returns'],
  [/capital (appreciation|growth)/i, 'capital appreciation'],
  [/guarantee/i, 'guarantees'],
  [/\b(best|cheapest|lowest price|#1|number one)\b/i, 'superlatives'],
  [/below market|under market|bargain/i, 'market comparisons'],
  [/golden visa/i, 'visa eligibility'],
  [/\bmortgage\b/i, 'mortgage terms'],
];

/** Links, emails and UAE phone numbers (+971 / 00971 / 05x…). Long prices are not mistaken for phones. */
const CONTACT = /(https?:\/\/|www\.|\S+@\S+\.\w+|(?:\+971|\b00971|\b05\d)[\d\s-]{6,}\d)/i;

const MULTIPLIER: Record<string, number> = { k: 1e3, thousand: 1e3, m: 1e6, mn: 1e6, million: 1e6, bn: 1e9, billion: 1e9 };

/* Spelled-out counts, so “two bedrooms” is checked like “2 bedrooms”. “One” is left out: “one of the…”
 * is ordinary prose, not a claim. */
const WORDS: Record<string, number> = {
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};

/** Every number written in a text, with “2.5M”, “2,500,000” and “2.5 million” all read as 2500000. */
export function numbersIn(text: string): number[] {
  const out: number[] = [];
  const re = /(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|mn|m|million|bn|billion)?\b/gi;
  for (const m of String(text).matchAll(re)) {
    const base = Number(m[1].replace(/,/g, ''));
    if (!Number.isFinite(base)) continue;
    const mult = m[2] ? MULTIPLIER[m[2].toLowerCase()] || 1 : 1;
    out.push(Math.round(base * mult * 100) / 100);
  }
  for (const m of String(text).matchAll(/\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/gi))
    out.push(WORDS[m[1].toLowerCase()]);
  return out;
}

/** All numbers present anywhere in the facts (values and numbers inside strings). */
export function factNumbers(facts: unknown, into = new Set<number>()): Set<number> {
  if (typeof facts === 'number') into.add(Math.round(facts * 100) / 100);
  else if (typeof facts === 'string') numbersIn(facts).forEach((n) => into.add(n));
  else if (Array.isArray(facts)) facts.forEach((v) => factNumbers(v, into));
  else if (facts && typeof facts === 'object') Object.values(facts).forEach((v) => factNumbers(v, into));
  return into;
}

const factText = (facts: unknown) => JSON.stringify(facts).toLowerCase();

const lengthError = (label: string, value: string, [min, max]: readonly [number, number]) =>
  value.length < min || value.length > max ? `${label} is ${value.length} characters; it must be ${min}–${max}.` : '';

/** Returns a list of problems; an empty list means the draft can be saved. */
export function validateSeoDraft(draft: SeoDraft, facts: Record<string, unknown>): string[] {
  const errors: string[] = [];
  if (!draft || typeof draft !== 'object') return ['The content is missing.'];
  const title = String(draft.title || '').trim();
  const meta = String(draft.metaDescription || '').trim();
  const faq = Array.isArray(draft.faq) ? draft.faq : [];
  const issues = Array.isArray(draft.issues) ? draft.issues : [];

  errors.push(lengthError('The title', title, LIMITS.title), lengthError('The meta description', meta, LIMITS.metaDescription));
  if (/emirate0?8/i.test(title)) errors.push('Leave the site name out of the title; it is added automatically.');
  if (faq.length < LIMITS.faq[0] || faq.length > LIMITS.faq[1])
    errors.push(`Write ${LIMITS.faq[0]}–${LIMITS.faq[1]} FAQ entries (got ${faq.length}).`);
  faq.forEach((f, i) => {
    errors.push(
      lengthError(`FAQ ${i + 1} question`, String(f?.question || '').trim(), LIMITS.question),
      lengthError(`FAQ ${i + 1} answer`, String(f?.answer || '').trim(), LIMITS.answer),
    );
  });
  if (issues.length > LIMITS.issues) errors.push(`List at most ${LIMITS.issues} issues.`);

  const fields: [string, string][] = [
    ['title', title],
    ['meta description', meta],
    ...faq.flatMap((f, i): [string, string][] => [
      [`FAQ ${i + 1} question`, String(f?.question || '')],
      [`FAQ ${i + 1} answer`, String(f?.answer || '')],
    ]),
  ];
  errors.push(...groundingProblems(fields, facts));
  return errors.filter(Boolean);
}

/** Numbers, claims and contact details in each text, checked against the facts. */
function groundingProblems(fields: [string, string][], facts: Record<string, unknown>) {
  const errors: string[] = [];
  const known = factNumbers(facts);
  const source = factText(facts);
  for (const [label, text] of fields) {
    const unknown = [...new Set(numbersIn(text).filter((n) => !known.has(n)))];
    if (unknown.length)
      errors.push(`The ${label} contains ${unknown.join(', ')}, which is not in the facts. Use only numbers from the facts, written in full or exactly.`);
    for (const [re, name] of CLAIMS) if (re.test(text) && !re.test(source)) errors.push(`The ${label} mentions ${name}, which the facts do not support.`);
    if (CONTACT.test(text)) errors.push(`The ${label} contains a link, email address or phone number; leave contact details out.`);
  }
  return errors;
}

/* ---------- Search and AI extras: keywords, key facts, photo alt text, Arabic title and meta ---------- */

export type SeoKeywords = { primary: string; secondary: string[] };
export type ImageAlt = { photo: number; alt: string };
/** What the agent writes beyond the core SEO draft. Every part is optional on stored content. */
export type SeoExtras = {
  keywords: SeoKeywords;
  keyFacts: string[];
  imageAlts: ImageAlt[];
  titleAr: string;
  metaDescriptionAr: string;
};
/** One photo as the agent sees it: its position (1-based), category and kind; never the image itself. */
export type PhotoBrief = { photo: number; category?: string; kind?: string; caption?: string };

export const EXTRA_LIMITS = {
  keyword: [3, 60],
  secondary: [3, 8],
  keyFacts: [3, 8],
  keyFact: [15, 160],
  alt: [10, 125],
  titleAr: [15, 70],
  metaDescriptionAr: [50, 170],
} as const;

const ARABIC_LETTERS = /[ء-ي]/;
const ARABIC_DIGITS = /[٠-٩۰-۹]/;
const ALT_FILLER = /^(an? )?(image|photo|picture) of\b/i;

/** Keyword words must come from the facts, the page's approved vocabulary or generic search words. */
function keywordProblems(label: string, keyword: string, facts: Record<string, unknown>, vocab: SearchVocabulary) {
  const errors: string[] = [lengthError(label, keyword, EXTRA_LIMITS.keyword)];
  const allowed = vocabularyWords(vocab);
  const factWords = new Set(words(JSON.stringify(facts)));
  const known = factNumbers(facts);
  const stray = words(keyword).filter((w) => !/^\d/.test(w) && !GENERIC_WORDS.has(w) && !allowed.has(w) && !factWords.has(w));
  if (stray.length) errors.push(`${label} uses ${stray.map((w) => `"${w}"`).join(', ')}, which is not in the facts or the approved vocabulary.`);
  const numbers = numbersIn(keyword.replace(/(\d)\s*br\b/gi, '$1 ')).filter((n) => !known.has(n));
  if (numbers.length) errors.push(`${label} contains ${numbers.join(', ')}, which is not in the facts.`);
  return errors;
}

/** Returns a list of problems with the extras; empty means they can be saved. */
export function validateSeoExtras(
  extras: Partial<SeoExtras>,
  facts: Record<string, unknown>,
  ctx: { title: string; vocab?: SearchVocabulary; photos?: PhotoBrief[] },
): string[] {
  const vocab = ctx.vocab || searchVocabulary(facts);
  const errors: string[] = [];
  const primary = String(extras?.keywords?.primary || '').trim();
  const secondary = Array.isArray(extras?.keywords?.secondary) ? extras.keywords.secondary.map((k) => String(k || '').trim()) : [];
  errors.push(...keywordProblems('The primary keyword', primary, facts, vocab));
  if (secondary.length < EXTRA_LIMITS.secondary[0] || secondary.length > EXTRA_LIMITS.secondary[1])
    errors.push(`Write ${EXTRA_LIMITS.secondary[0]}–${EXTRA_LIMITS.secondary[1]} secondary keywords (got ${secondary.length}).`);
  secondary.forEach((k, i) => errors.push(...keywordProblems(`Secondary keyword ${i + 1}`, k, facts, vocab)));
  if (new Set([primary, ...secondary].map((k) => k.toLowerCase())).size !== 1 + secondary.length)
    errors.push('Keywords must not repeat.');

  // The SEO title carries the page's location: a canonical place name or one of its aliases.
  const placeTerms = vocab.places.flatMap((p) => [p.canonical, ...p.aliases]).filter((t) => t.length > 1);
  const has = (text: string, term: string) => new RegExp(`(^|[^a-z0-9])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`, 'i').test(text);
  if (placeTerms.length && !placeTerms.some((t) => has(ctx.title, t)))
    errors.push(`Put the location in the title, using one of: ${vocab.places.map((p) => p.canonical).join(', ')}.`);
  if (placeTerms.length && !placeTerms.some((t) => has(primary, t)))
    errors.push('The primary keyword must include the location (a place name from the approved vocabulary).');

  const keyFacts = Array.isArray(extras?.keyFacts) ? extras.keyFacts.map((f) => String(f || '').trim()) : [];
  if (keyFacts.length < EXTRA_LIMITS.keyFacts[0] || keyFacts.length > EXTRA_LIMITS.keyFacts[1])
    errors.push(`Write ${EXTRA_LIMITS.keyFacts[0]}–${EXTRA_LIMITS.keyFacts[1]} key facts (got ${keyFacts.length}).`);
  keyFacts.forEach((f, i) => errors.push(lengthError(`Key fact ${i + 1}`, f, EXTRA_LIMITS.keyFact)));

  const photos = ctx.photos || [];
  const alts = Array.isArray(extras?.imageAlts) ? extras.imageAlts : [];
  const byPhoto = new Map(photos.map((p) => [p.photo, p]));
  const seen = new Set<number>();
  alts.forEach((a, i) => {
    const alt = String(a?.alt || '').trim();
    const photo = byPhoto.get(Number(a?.photo));
    if (!photo) return errors.push(`Alt text ${i + 1} is for photo ${a?.photo}, which does not exist.`);
    if (seen.has(photo.photo)) errors.push(`Photo ${photo.photo} has more than one alt text.`);
    seen.add(photo.photo);
    errors.push(lengthError(`The alt text for photo ${photo.photo}`, alt, EXTRA_LIMITS.alt));
    if (ALT_FILLER.test(alt)) errors.push(`Start the alt text for photo ${photo.photo} with what it shows, not "image of" or "photo of".`);
    if (photo.kind === 'render' && !/render|impression|cgi|visuali[sz]ation/i.test(alt))
      errors.push(`Photo ${photo.photo} is a developer render; say so in its alt text (e.g. "Artist's impression of…").`);
  });
  if (photos.length && seen.size < Math.min(photos.length, 30)) errors.push(`Write alt text for every photo (${photos.length} photos, ${seen.size} written).`);

  const titleAr = String(extras?.titleAr || '').trim();
  const metaAr = String(extras?.metaDescriptionAr || '').trim();
  errors.push(lengthError('The Arabic title', titleAr, EXTRA_LIMITS.titleAr), lengthError('The Arabic meta description', metaAr, EXTRA_LIMITS.metaDescriptionAr));
  for (const [label, text] of [['Arabic title', titleAr], ['Arabic meta description', metaAr]] as const) {
    if (text && !ARABIC_LETTERS.test(text)) errors.push(`The ${label} must be written in Arabic.`);
    if (ARABIC_DIGITS.test(text)) errors.push(`Use Western digits (0–9) in the ${label} so numbers can be checked.`);
  }

  errors.push(
    ...groundingProblems(
      [
        ...keyFacts.map((f, i): [string, string] => [`key fact ${i + 1}`, f]),
        ...alts.map((a): [string, string] => [`alt text for photo ${a?.photo}`, String(a?.alt || '')]),
        ['Arabic title', titleAr],
        ['Arabic meta description', metaAr],
      ],
      facts,
    ),
  );
  return errors.filter(Boolean);
}

/**
 * The parts of stored extras that still hold for the record's current facts: each part is kept or
 * dropped on its own, so a changed price hides only the key fact that quotes the old one.
 */
export function currentExtras(extras: any, facts: Record<string, unknown>): Partial<SeoExtras> {
  if (!extras || typeof extras !== 'object') return {};
  const ok = (fields: [string, string][]) => !groundingProblems(fields, facts).length;
  const out: Partial<SeoExtras> = {};
  const vocab = searchVocabulary(facts);
  const primary = String(extras.keywords?.primary || '').trim();
  const secondary = (Array.isArray(extras.keywords?.secondary) ? extras.keywords.secondary : []).map((k: any) => String(k || '').trim());
  const goodKeyword = (k: string) => !!k && !keywordProblems('Keyword', k, facts, vocab).filter(Boolean).length;
  if (goodKeyword(primary)) out.keywords = { primary, secondary: secondary.filter(goodKeyword) };
  const keyFacts = (Array.isArray(extras.keyFacts) ? extras.keyFacts : []).map((f: any) => String(f || '').trim()).filter((f: string) => f && ok([['key fact', f]]));
  if (keyFacts.length) out.keyFacts = keyFacts;
  const alts = (Array.isArray(extras.imageAlts) ? extras.imageAlts : []).filter(
    (a: any) => a && Number(a.photo) > 0 && String(a.alt || '').trim() && ok([['alt text', String(a.alt)]]),
  );
  if (alts.length) out.imageAlts = alts.map((a: any) => ({ photo: Number(a.photo), alt: String(a.alt).trim(), ...(a.src ? { src: String(a.src) } : {}) }));
  const titleAr = String(extras.titleAr || '').trim();
  const metaAr = String(extras.metaDescriptionAr || '').trim();
  if (titleAr && ARABIC_LETTERS.test(titleAr) && !ARABIC_DIGITS.test(titleAr) && ok([['Arabic title', titleAr]])) out.titleAr = titleAr;
  if (metaAr && ARABIC_LETTERS.test(metaAr) && !ARABIC_DIGITS.test(metaAr) && ok([['Arabic meta description', metaAr]])) out.metaDescriptionAr = metaAr;
  return out;
}

/** Profile builder limits for a broker's or agency's headline and short introduction (fields max 120 / 280). */
export const PROFILE_COPY_LIMITS = { headline: [20, 120], intro: [80, 280] } as const;

export type ProfileCopy = { headline: string; intro: string };

/** Checks the SEO-written headline and short introduction with the same grounding rules as the SEO text. */
export function validateProfileCopy(copy: ProfileCopy, facts: Record<string, unknown>): string[] {
  const headline = String(copy?.headline || '').trim();
  const intro = String(copy?.intro || '').trim();
  return [
    lengthError('The headline', headline, PROFILE_COPY_LIMITS.headline),
    lengthError('The short introduction', intro, PROFILE_COPY_LIMITS.intro),
    /emirate0?8/i.test(headline) ? 'Leave the site name out of the headline.' : '',
    ...groundingProblems(
      [
        ['headline', headline],
        ['short introduction', intro],
      ],
      facts,
    ),
  ].filter(Boolean);
}

/** Editor limits for the listing's own title and description (designer-schema: max 100 / 5000). */
export const REWRITE_LIMITS = { listingTitle: [20, 100], listingDescription: [200, 5000] } as const;

export type ListingRewrite = { listingTitle: string; listingDescription: string };

/** Checks the rewritten listing title and description with the same grounding rules as the SEO text. */
export function validateListingRewrite(rewrite: ListingRewrite, facts: Record<string, unknown>): string[] {
  const title = String(rewrite?.listingTitle || '').trim();
  const description = String(rewrite?.listingDescription || '').trim();
  return [
    lengthError('The listing title', title, REWRITE_LIMITS.listingTitle),
    lengthError('The listing description', description, REWRITE_LIMITS.listingDescription),
    ...groundingProblems(
      [
        ['listing title', title],
        ['listing description', description],
      ],
      facts,
    ),
  ].filter(Boolean);
}
