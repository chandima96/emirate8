import { ImageResponse } from 'next/og';
import { SITE_NAME } from '@/lib/siteUrl';

/**
 * Branded 1200×630 link-preview card, used as the Open Graph image for pages without a usable photo
 * (see lib/shareImage.ts). `t` is the headline, `s` an optional subtitle.
 */

export const runtime = 'nodejs';

function clean(value: string | null, max: number) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  return text.length > max ? text.slice(0, max - 1).replace(/\s+\S*$/, '') + '…' : text;
}

export function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const title = clean(searchParams.get('t'), 110) || 'Dubai properties from independent brokers';
  const subtitle = clean(searchParams.get('s'), 150);
  const titleSize = title.length > 70 ? 56 : title.length > 40 ? 66 : 78;

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '72px 80px',
          color: '#ffffff',
          backgroundColor: '#02011c',
          backgroundImage:
            'radial-gradient(120% 90% at 100% 0%, rgba(65,201,174,0.30), rgba(2,1,28,0) 55%), radial-gradient(80% 70% at 0% 100%, rgba(99,153,248,0.24), rgba(2,1,28,0) 60%)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', fontSize: 34, fontWeight: 700, letterSpacing: -0.5 }}>
          <div style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: '#41c9ae', marginRight: 16 }} />
          {SITE_NAME}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: titleSize, fontWeight: 700, lineHeight: 1.1, letterSpacing: -1.5 }}>{title}</div>
          {subtitle ? <div style={{ marginTop: 24, fontSize: 32, lineHeight: 1.35, color: 'rgba(255,255,255,0.78)' }}>{subtitle}</div> : null}
        </div>
        <div style={{ display: 'flex', fontSize: 24, color: 'rgba(255,255,255,0.6)' }}>Dubai real estate · Licensed brokers, agencies and developers</div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400' },
    },
  );
}
