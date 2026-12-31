import sharp from 'sharp';
import { SITE_URL } from '@/lib/siteUrl';

/**
 * A site photo re-encoded for link previews: 1200×630 JPEG (cover crop) under ~200 KB.
 *
 * Many listing and profile photos are WebP or SVG, which WhatsApp (and some other chat apps) won't show
 * in a link preview. lib/shareImage.ts points og:image here for those; JPEG/PNG are linked directly.
 *
 *   src  absolute URL of the photo. Only our own site and public object storage are fetched, so this
 *        route can't be used as an open image proxy.
 */

export const runtime = 'nodejs';

const W = 1200;
const H = 630;
const MAX_BYTES = 15 * 1024 * 1024;

function allowedSource(raw: string | null): URL | null {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const hosts = new Set([new URL(SITE_URL).host]);
  if (process.env.S3_PUBLIC_URL) {
    try {
      hosts.add(new URL(process.env.S3_PUBLIC_URL).host);
    } catch {}
  }
  if (hosts.has(url.host)) return url;
  if (/\.supabase\.co$/i.test(url.hostname) && url.pathname.startsWith('/storage/v1/object/public/')) return url;
  return null;
}

export async function GET(request: Request) {
  const src = allowedSource(new URL(request.url).searchParams.get('src'));
  if (!src) return new Response('Bad image source', { status: 400 });

  try {
    const res = await fetch(src, { headers: { Accept: 'image/*' }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return new Response('Image not found', { status: 404 });
    const input = Buffer.from(await res.arrayBuffer());
    if (input.length > MAX_BYTES) return new Response('Image too large', { status: 413 });
    const image = sharp(input, { density: 144 }).rotate();
    const { width = W, height = H } = await image.metadata();
    // Landscape photos fill the card; portraits and square avatars (broker photos) sit whole on the
    // brand navy instead of being cropped to a strip across the face.
    const portrait = width / height < 1.3;
    const jpeg = await image
      .resize(W, H, portrait ? { fit: 'contain', background: '#02011c' } : { fit: 'cover' })
      .flatten({ background: '#02011c' })
      .jpeg({ quality: 80 })
      .toBuffer();
    return new Response(new Uint8Array(jpeg), {
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
      },
    });
  } catch {
    return new Response('Image unavailable', { status: 502 });
  }
}
