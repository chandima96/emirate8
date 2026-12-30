import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { ImageResponse } from 'next/og';
import { SHARE_BACKGROUNDS, type ShareBackground } from '@/lib/shareImage';
import { SITE_URL } from '@/lib/siteUrl';

const SITE_HOST = new URL(SITE_URL).host.replace(/^www\./, '');

/**
 * Branded 1200×630 link-preview card: a Dubai photo under a dark wash, the Emirate08 logo, and the
 * page's headline. Used as the Open Graph image for public pages and for profiles/listings without a
 * usable photo (see lib/shareImage.ts).
 *
 *   t   headline            s   optional subtitle
 *   bg  background preset (a key of SHARE_BACKGROUNDS; never a URL, so this route fetches nothing external)
 */

export const runtime = 'nodejs';

const W = 1200;
const H = 630;

// The header logo mark (components/layout/Wordmark.tsx), drawn on the navy tile.
const LOGO_MARK =
  'data:image/svg+xml;base64,' +
  Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="3" fill="#1a1835"/><rect x="5" y="9" width="3" height="10" fill="#A9C0AF"/><rect x="10.5" y="4.5" width="3" height="14.5" fill="#FFFFFF"/><rect x="16" y="11.5" width="3" height="7.5" fill="#A9C0AF"/></svg>',
  ).toString('base64');

// Backgrounds are site WebPs, which the card renderer can't decode: convert once per process to JPEG.
const backgrounds = new Map<string, Promise<string | null>>();
function background(key: ShareBackground) {
  if (!backgrounds.has(key)) {
    backgrounds.set(
      key,
      readFile(join(process.cwd(), 'public', 'images', SHARE_BACKGROUNDS[key]))
        .then((buf) => sharp(buf).resize(W, H, { fit: 'cover' }).jpeg({ quality: 78 }).toBuffer())
        .then((jpg) => 'data:image/jpeg;base64,' + jpg.toString('base64'))
        .catch(() => null),
    );
  }
  return backgrounds.get(key)!;
}

function clean(value: string | null, max: number) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  return text.length > max ? text.slice(0, max - 1).replace(/\s+\S*$/, '') + '…' : text;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const title = clean(searchParams.get('t'), 110) || 'Find property and real estate agents in Dubai';
  const subtitle = clean(searchParams.get('s'), 150);
  const bgKey = (searchParams.get('bg') || '') as ShareBackground;
  const bg = await background(bgKey in SHARE_BACKGROUNDS ? bgKey : 'home');
  const titleSize = title.length > 70 ? 54 : title.length > 40 ? 64 : 76;

  const card = new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', backgroundColor: '#02011c', color: '#ffffff' }}>
        {bg ? <img alt="" src={bg} width={W} height={H} style={{ position: 'absolute', top: 0, left: 0, width: W, height: H, objectFit: 'cover' }} /> : null}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: W,
            height: H,
            display: 'flex',
            backgroundImage: 'linear-gradient(100deg, rgba(2,1,28,0.92) 0%, rgba(2,1,28,0.78) 45%, rgba(2,1,28,0.25) 100%)',
          }}
        />
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: '100%', padding: '64px 80px' }}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <img alt="" src={LOGO_MARK} width={56} height={56} style={{ borderRadius: 8, border: '2px solid rgba(255,255,255,0.18)' }} />
            <div style={{ display: 'flex', marginLeft: 18, fontSize: 40, fontWeight: 700, letterSpacing: -1 }}>
              Emirate08
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', maxWidth: 900 }}>
            <div style={{ fontSize: titleSize, fontWeight: 700, lineHeight: 1.08, letterSpacing: -1.5 }}>{title}</div>
            {subtitle ? <div style={{ marginTop: 22, fontSize: 31, lineHeight: 1.35, color: 'rgba(255,255,255,0.85)' }}>{subtitle}</div> : null}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', fontSize: 24, color: 'rgba(255,255,255,0.75)' }}>
            <div style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: '#41c9ae', marginRight: 14 }} />
            {SITE_HOST} · Dubai property, brokers, agencies and developers
          </div>
        </div>
      </div>
    ),
    { width: W, height: H },
  );
  // The renderer only outputs PNG, which is >1 MB with a photo; WhatsApp skips previews much over 300 KB.
  const jpeg = await sharp(Buffer.from(await card.arrayBuffer())).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
  return new Response(new Uint8Array(jpeg), {
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
    },
  });
}
