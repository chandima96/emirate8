import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { Wordmark } from './Wordmark';
import { FooterSkyline } from './FooterSkyline';
import { FOOTER_COLUMNS } from '@/config/navigation';
import styles from './MarketFooter.module.css';

export function MarketFooter() {
  return (
    <footer className={styles.footer}>
      <FooterSkyline />
      <div className={styles.water}>
        <div className="wrap grid gap-10 pt-16 pb-12 sm:pt-20 sm:pb-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.3fr)] lg:gap-12">
          <div>
            <Wordmark dark size="text-[26px]" />
            <p className="mt-4 max-w-[28ch] text-[14px] leading-relaxed">
              Dubai property, listed by licensed brokers and agencies.
            </p>
            <ul className="mt-5 space-y-2 text-[13px]">
              <li className="flex items-center gap-2">
                <Icon name="envelope" className="h-4 w-4 text-mint" />
                <Link href="/help#contact" className={styles.link}>
                  Contact our team
                </Link>
              </li>
              <li className="flex items-center gap-2">
                <Icon name="geo-alt" className="h-4 w-4 text-mint" />
                Dubai, United Arab Emirates
              </li>
            </ul>
            <div className="mt-5 flex gap-2" aria-label="Social media">
              {[
                ['instagram', 'Instagram'],
                ['linkedin', 'LinkedIn'],
                ['youtube', 'YouTube'],
              ].map(([icon, label]) => (
                <Link key={icon} className={styles.social} href="/help#social" aria-label={label + ' (link to be confirmed)'}>
                  <Icon name={icon} className="h-4 w-4" />
                </Link>
              ))}
            </div>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-4">
            {FOOTER_COLUMNS.map(([title, links]) => (
              <div key={title}>
                <h2 className="text-2xs font-semibold tracking-[.12em] text-mint uppercase">{title}</h2>
                <ul className="mt-4 space-y-2.5 text-[14px]">
                  {links.map(([label, href]) => (
                    <li key={label}>
                      <Link className={styles.link} href={href}>
                        {label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className="border-t border-white/15">
          <div className="wrap flex flex-col gap-2 py-5 text-xs text-white/80 lg:flex-row lg:items-center lg:justify-between">
            <p>
              &copy; {new Date().getFullYear()} Emirate08. Listings and professionals shown are sample records; photos are
              illustrative.
            </p>
            <p>
              Photography via Wikimedia Commons · Map data &copy; OpenStreetMap contributors ·{' '}
              <Link className="underline" href="/terms#credits">
                Credits
              </Link>
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
