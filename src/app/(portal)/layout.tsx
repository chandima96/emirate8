import { MarketHeader } from '@/components/layout/MarketHeader';
import Script from 'next/script';
import { MarketFooter } from '@/components/layout/MarketFooter';
import { ROLE_SCRIPT, SITE_JSON_LD, SiteProviders, metadata, siteHtmlClassName, viewport } from '../SiteDocument';

export { metadata, viewport };

/** Public portal: mega-menu header (account shortcuts live in its profile menu) and footer. */
export default function PortalLayout({ children }) {
  return (
    <html lang="en" className={siteHtmlClassName} suppressHydrationWarning>
      <head><Script id="embed-role-class" strategy="beforeInteractive">{ROLE_SCRIPT}</Script></head>
      <body className="bg-paper font-sans text-ink antialiased">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: SITE_JSON_LD }} />
    <SiteProviders>
      <MarketHeader />
      <div className="mkt-shell">
        <main id="main">{children}</main>
        <MarketFooter />
      </div>
    </SiteProviders>
      </body>
    </html>
  );
}
