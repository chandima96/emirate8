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

/** URL of the generated branded fallback card. */
export function shareCardUrl(title: string, subtitle?: string) {
  const params = new URLSearchParams({ t: title.slice(0, 120) });
  if (subtitle) params.set('s', subtitle.slice(0, 160));
  return absoluteUrl('/og?' + params.toString());
}

type ShareImageOptions = {
  /** Candidate image srcs in priority order (primary image first). */
  candidates: unknown[];
  /** Alt text for the image (usually the page's subject). */
  alt: string;
  /** Title and subtitle for the fallback card. */
  cardTitle: string;
  cardSubtitle?: string;
  /** Maximum number of real photos to list (platforms use the first). */
  max?: number;
};

/** Open Graph image entries: the usable real images, or the branded fallback card. */
export function shareImages({ candidates, alt, cardTitle, cardSubtitle, max = 4 }: ShareImageOptions) {
  const srcs = [...new Set(candidates.map((c: any) => (typeof c === 'string' ? c : c?.src || c?.url || '')).filter(isShareableImage))]
    .slice(0, max)
    .map((src) => absoluteUrl(src));
  if (srcs.length) return srcs.map((url) => ({ url, alt }));
  return [{ url: shareCardUrl(cardTitle, cardSubtitle), alt, type: 'image/png', ...OG_SIZE }];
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
