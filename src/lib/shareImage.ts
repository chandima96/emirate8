import { SITE_NAME, absoluteUrl } from '@/lib/siteUrl';

/**
 * Link-preview images (Open Graph / Twitter) for shared pages.
 *
 * Facebook, WhatsApp, LinkedIn, X and most chat apps only render raster images (JPEG/PNG/WebP/GIF),
 * fetched from an absolute public URL. SVGs and data: URLs are dropped; when nothing usable is left,
 * the page gets a branded 1200×630 card from /og carrying its own title instead of no image at all.
 */

const OG_SIZE = { width: 1200, height: 630 };

/** True when a crawler can fetch and render this image src in a link preview. */
export function isShareableImage(src: unknown): src is string {
  if (typeof src !== 'string' || !src.trim()) return false;
  if (/^(data|blob):/i.test(src)) return false;
  // Strip query/hash before checking the extension.
  const path = src.split(/[?#]/)[0].toLowerCase();
  return !/\.svgz?$/.test(path);
}

/** Background photos for the branded card (files in public/images). Keys are the only accepted `bg` values. */
export const SHARE_BACKGROUNDS = {
  home: 'hero-dubai.webp',
  properties: 'downtown-dubai.webp',
  agents: 'business-bay.webp',
  developers: 'downtown-aerial.webp',
  professionals: 'register-architecture.webp',
  sell: 'palm-jumeirah.webp',
  info: 'cta-dubai-dusk.webp',
  marina: 'dubai-marina.webp',
  palm: 'palm-jumeirah.webp',
  downtown: 'downtown-dubai.webp',
  hills: 'dubai-hills.webp',
  'business-bay': 'business-bay.webp',
} as const;
export type ShareBackground = keyof typeof SHARE_BACKGROUNDS;

/** Card background for a community / area name, else the given default. */
export function backgroundForArea(area: string | undefined, fallback: ShareBackground = 'properties'): ShareBackground {
  const a = String(area || '').toLowerCase();
  if (/marina|jbr|jumeirah beach residence/.test(a)) return 'marina';
  if (/palm/.test(a)) return 'palm';
  if (/downtown|burj khalifa/.test(a)) return 'downtown';
  if (/hills/.test(a)) return 'hills';
  if (/business bay/.test(a)) return 'business-bay';
  return fallback;
}

/** URL of the generated branded card (photo background, logo, headline). */
export function shareCardUrl(title: string, subtitle?: string, bg?: ShareBackground) {
  const params = new URLSearchParams({ t: title.slice(0, 120) });
  if (subtitle) params.set('s', subtitle.slice(0, 160));
  if (bg && bg !== 'home') params.set('bg', bg);
  return absoluteUrl('/og?' + params.toString());
}

/** URL of a photo re-encoded as a 1200×630 JPEG for link previews (see app/og/photo/route.ts). */
export function sharePhotoUrl(src: string) {
  return absoluteUrl('/og/photo?' + new URLSearchParams({ src }).toString());
}

/** A branded card as an Open Graph image entry. */
export function shareCard(title: string, subtitle?: string, bg?: ShareBackground, alt?: string) {
  return { url: shareCardUrl(title, subtitle, bg), alt: alt || title, type: 'image/jpeg', ...OG_SIZE };
}

type ShareImageOptions = {
  /** Candidate image srcs in priority order (primary image first). */
  candidates: unknown[];
  /** Alt text for the image (usually the page's subject). */
  alt: string;
  /** Title and subtitle for the fallback card. */
  cardTitle: string;
  cardSubtitle?: string;
  cardBackground?: ShareBackground;
  /** Maximum number of real photos to list (platforms use the first). */
  max?: number;
};

/** Open Graph image entries: the usable real images, or the branded fallback card. */
export function shareImages({ candidates, alt, cardTitle, cardSubtitle, cardBackground, max = 4 }: ShareImageOptions) {
  const srcs = [...new Set(candidates.map((c: any) => (typeof c === 'string' ? c : c?.src || c?.url || '')).filter(isShareableImage))]
    .slice(0, max)
    .map((src) => absoluteUrl(src));
  // Photos go through /og/photo, which serves them as 1200×630 JPEGs: WhatsApp drops WebP previews.
  if (srcs.length) return srcs.map((src) => ({ url: sharePhotoUrl(src), alt, type: 'image/jpeg', ...OG_SIZE }));
  return [shareCard(cardTitle, cardSubtitle, cardBackground, alt)];
}

/** The `openGraph` + `twitter` metadata blocks for a shared page. */
export function shareMetadata({
  title,
  description,
  url,
  type = 'website',
  images,
}: {
  title: string;
  description: string;
  url: string;
  type?: 'website' | 'profile' | 'article';
  images: ReturnType<typeof shareImages>;
}) {
  return {
    openGraph: { type, siteName: SITE_NAME, locale: 'en_AE', title, description, url, images },
    twitter: { card: 'summary_large_image' as const, title, description, images: images.map((i) => ({ url: i.url, alt: i.alt })) },
  };
}

/**
 * Share metadata for a common public page (home, search, directories, guides, legal): the branded card
 * with a Dubai photo, the logo and the page's headline.
 */
export function pageShareMetadata({
  title,
  description,
  path,
  bg = 'home',
  cardTitle,
  cardSubtitle,
}: {
  title: string;
  description: string;
  path: string;
  bg?: ShareBackground;
  cardTitle?: string;
  cardSubtitle?: string;
}) {
  return shareMetadata({
    title,
    description,
    url: absoluteUrl(path),
    images: [shareCard(cardTitle || title, cardSubtitle, bg, title)],
  });
}
