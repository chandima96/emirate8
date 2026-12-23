import { currentUser, data, defaultPortfolio, saveUser, uniqueSlug, userById } from '@/lib/store';
import { clone, slugify } from '@/lib/utils';
import { portfolioFromDeveloper, withProfileDefaults } from '@/lib/brokerProfile';

export function portfolioSlugIssue(slug: string, userId: string | number) {
  if (!slug || slug.length < 3) return 'Use at least 3 characters.';
  if (slug.length > 60) return 'Use 60 characters or fewer.';
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return 'Use lowercase letters, numbers and single hyphens only.';
  const available = uniqueSlug(slug, userId);
  return available === slug ? '' : 'This address is already taken. Try ' + available + '.';
}

export function isActivePortfolioListing(listing: { status?: string; display?: { visible?: boolean } }) {
  return listing.status === 'published' && listing.display?.visible !== false;
}

/** Local edits take precedence over the agency dashboard's copy of the same listing. */
export function agencyPortfolioListings(local: any[], agency: any[]) {
  const seen = new Set<string>();
  return [...local, ...agency].filter((listing) => {
    const id = String(listing.id);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/** Sections follow the order in the corresponding portfolio editor. */
export function portfolioSectionCompletion(
  profile: Record<string, any>,
  user: { id: string | number; credentialStatus?: string },
  hasActiveListing: boolean,
  agencyTeam?: any[],
  /** Developers: a company profile like an agency's, without a team. */
  developer = false,
): Record<string, boolean> {
  const hasText = (value: unknown) => Boolean(String(value ?? '').trim());
  const agency = agencyTeam !== undefined;
  const organization = agency || developer;
  const reviews = profile.reviewSources?.length > 0;
  return {
    identity: hasText(profile.displayName) && (organization || hasText(profile.title)) && hasText(profile.headline) && hasText(profile.intro) && !!profile.photo,
    about: hasText(profile.bio) && profile.specialties?.length > 0,
    areas: profile.areas?.length > 0,
    credentials: user.credentialStatus === 'verified',
    contact: hasText(profile.publicEmail) || hasText(profile.publicPhone),
    ...(agency ? {
      portfolio: hasActiveListing,
      team: agencyTeam.some((member) => member.verified && member.isPublic && profile.teamMeta?.[String(member.id)]?.visible !== false),
      reviews,
    } : { reviews, portfolio: hasActiveListing }),
    visibility: profile.isPublic !== false && (agency || !portfolioSlugIssue(profile.slug || '', user.id)),
  };
}

const strip = (p: any) => {
  const c = withProfileDefaults(clone(p || {}));
  delete c.updatedAt;
  delete c.publishedAt;
  delete c.cover;
  delete c.coverPos;
  return c;
};

export function featuredListings() {
  return data().listings.filter((l) => l.display.portfolioFeatured && l.status === 'published');
}
/** Keeps the saved order for listings that are still featured and appends newly featured ones. */
export function featOrder(order: string[] | undefined) {
  const feats = featuredListings();
  const o = (order || []).filter((id) => feats.some((l) => l.id === id));
  feats.forEach((l) => {
    if (o.indexOf(l.id) < 0) o.push(l.id);
  });
  return o;
}
export function startingPortfolio(user: { id: string | number; name: string; type?: string; portfolio?: any; developer?: any }) {
  if (user.portfolio) return user.portfolio;
  // A developer's first portfolio starts from the company profile they already have.
  if (user.type === 'developer') {
    const seed: any = portfolioFromDeveloper(user.developer, user.name);
    seed.slug = seed.slug || slugify(seed.displayName) || 'developer-' + user.id;
    return { ...defaultPortfolio(user, seed), ...seed };
  }
  return defaultPortfolio(user, { slug: uniqueSlug(slugify(user.name), user.id) });
}

export function initDraft() {
  const u = currentUser();
  if (!u.portfolio) {
    u.portfolio = startingPortfolio(u);
    saveUser(u, ['portfolio']);
  }
  const D = withProfileDefaults(clone(u.portfolioDraft || u.portfolio));
  D.featuredOrder = featOrder(D.featuredOrder);
  return D;
}
export function isDirty(D: any) {
  const a = strip(D), b = strip(currentUser().portfolio);
  if (a.featuredOrder && !(b.featuredOrder || []).length && !a.featuredOrder.length) delete a.featuredOrder;
  if (!(b.featuredOrder || []).length && !(a.featuredOrder || []).length) { delete a.featuredOrder; delete b.featuredOrder; }
  return JSON.stringify(a) !== JSON.stringify(b);
}

/** Saves the draft on the user (or clears it when it matches the published profile). Returns false if storage refused it. */
export function persistDraft(next: any) {
  const cur = currentUser();
  if (!cur) return true;
  if (isDirty(next)) cur.portfolioDraft = clone(next);
  else delete cur.portfolioDraft;
  saveUser(cur, ['portfolioDraft']);
  const stored = userById(cur.id);
  return JSON.stringify(stored?.portfolioDraft || null) === JSON.stringify(cur.portfolioDraft || null);
}
