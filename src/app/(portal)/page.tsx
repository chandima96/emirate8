import Image from 'next/image';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { DubaiHeroBackdrop } from '@/components/portal/DubaiHeroBackdrop';
import { HeroSearch } from '@/components/portal/HeroSearch';
import { RecentListings } from '@/components/portal/RecentListings';
import { HomePurposeProvider } from '@/components/portal/HomePurpose';
import { BudgetExplorer } from '@/components/portal/BudgetExplorer';
import { QueryToasts } from '@/components/portal/QueryToasts';
import { IMG, PIMG } from '@/config/images';
import agentBanner from './AgentBanner.module.css';
import homePaths from './HomePaths.module.css';
import { pageShareMetadata } from '@/lib/shareImage';

export const metadata = {
  title: { absolute: 'Emirate08 — Find Property and Real Estate Agents in Dubai' },
  description:
    'Search homes for sale and rent across Dubai, discover verified brokers and agencies, and save the listings you love.',
  ...pageShareMetadata({
    title: 'Emirate08 — Find Property and Real Estate Agents in Dubai',
    description: 'Search homes for sale and rent across Dubai, discover verified brokers and agencies, and save the listings you love.',
    path: '/',
    bg: 'home',
    cardTitle: 'Find property and real estate agents in Dubai',
    cardSubtitle: 'Homes for sale and rent · Verified brokers and agencies',
  }),
};

const POPULAR = ['Dubai Marina', 'Downtown Dubai', 'Palm Jumeirah', 'Dubai Hills Estate'];

const PATHS = [
  {
    icon: 'house-door',
    image: 'prop-courtyard-residences.webp',
    title: 'Buy a home',
    text: 'Browse ready and off-plan homes with photos, sizes, permits and the broker behind each listing.',
    href: '/properties?purpose=sale',
    cta: 'Browse homes',
  },
  {
    icon: 'key',
    image: 'prop-marina-interior.webp',
    title: 'Rent a home',
    text: 'Filter annual rentals by community, bedrooms and budget, then message the listing broker directly.',
    href: '/properties?purpose=rent',
    cta: 'Find rentals',
  },
  {
    icon: 'tag',
    image: 'prop-villa.webp',
    title: 'Sell a home',
    text: 'Read the selling guide and find a broker who already lists in your community.',
    href: '/sell',
    cta: 'See your options',
  },
];

const COMMUNITIES = [
  ['Dubai Marina', 'dubai-marina'],
  ['Downtown Dubai', 'downtown-aerial'],
  ['Palm Jumeirah', 'palm-jumeirah'],
  ['Business Bay', 'business-bay'],
];

const q = (v) => '/properties?q=' + encodeURIComponent(v);

export default function HomePage() {
  return (
    <div>
      <QueryToasts />
      <HomePurposeProvider>
      {/* HERO */}
      <section className="home-hero relative isolate grid overflow-hidden bg-black" aria-labelledby="hero-title">
        <DubaiHeroBackdrop />
        <div className="wrap flex flex-col items-center justify-center py-5 text-center [@media(max-height:30rem)]:py-2">
          <h1
            id="hero-title"
            className="font-display text-[34px] leading-[1.08] font-semibold tracking-[-0.03em] text-white sm:text-[min(52px,9dvh)] lg:text-[min(60px,9dvh)]"
          >
            Find the right place <em className="f font-normal">in Dubai.</em>
          </h1>
          <p className="mt-4 max-w-[520px] text-[15px] leading-[1.6] text-white/85 sm:text-[17px]">
            Homes for sale and rent, listed by licensed brokers you can look up.
          </p>
          <div className="mt-8 w-full max-w-[640px] [@media(max-height:30rem)]:mt-2">
            <HeroSearch />
            <p className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[13px] text-white/80">
              <span className="mr-1">Popular:</span>
              {POPULAR.map((p) => (
                <Link
                  key={p}
                  href={q(p)}
                  className="rounded-full border border-white/25 bg-white/10 px-3 py-1 font-semibold text-white backdrop-blur-md transition-colors hover:border-white/40 hover:bg-white/20"
                >
                  {p}
                </Link>
              ))}
            </p>
          </div>
        </div>
      </section>

      <RecentListings />
      </HomePurposeProvider>
      <BudgetExplorer />

      {/* BUY / RENT / SELL */}
      <section className="pb-16 sm:pb-20" aria-labelledby="paths-title">
        <div className="wrap">
          <h2 id="paths-title" className="sr-only">
            Buy, rent or sell
          </h2>
          <div className="grid gap-4 md:grid-cols-3">
            {PATHS.map((p) => (
              <article key={p.href} className={homePaths.card}>
                <div className={homePaths.photo}>
                  <Image
                    src={PIMG + p.image}
                    alt=""
                    fill
                    sizes="(min-width: 1280px) 390px, (min-width: 768px) 33vw, 100vw"
                    className="object-cover"
                  />
                </div>
                <div className={homePaths.details}>
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-display text-xl leading-tight font-semibold tracking-[-0.03em] text-ink sm:text-[22px]">
                      {p.title}
                    </h3>
                    <Icon name={p.icon} className="text-[20px] text-muted" />
                  </div>
                  <p className="mt-2 flex-1 text-[14px] leading-relaxed text-text">{p.text}</p>
                  <Link
                    href={p.href}
                    className="btn mt-5 min-h-11 self-start gap-3 bg-navy/90 text-white backdrop-blur-sm hover:bg-navy-hover active:bg-navy-pressed"
                  >
                    {p.cta}
                    <Icon name="arrow-right" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* AGENT CTA */}
      <section className="pb-16 sm:pb-20" aria-labelledby="agent-cta">
        <div className="wrap">
          <div className={`${agentBanner.panel} on-dark relative isolate overflow-hidden rounded-2xl`}>
            <img
              src={IMG + 'downtown-dubai.webp'}
              alt="Burj Khalifa above Downtown Dubai"
              className={agentBanner.skyline}
              loading="lazy"
              width="1300"
              height="863"
            />
            <div className="relative px-6 pb-8 sm:px-10 sm:pb-10 md:flex md:min-h-[360px] md:w-[55%] md:flex-col md:justify-center md:py-12 lg:min-h-[400px] lg:px-14">
              <p className="eyebrow">Find an agent</p>
              <h2 id="agent-cta" className="mt-4 font-display text-[30px] leading-[1.08] font-semibold tracking-[-0.035em] text-balance sm:text-4xl lg:text-[42px]">
                Work with a broker who knows <em className="f font-normal">the community</em>
              </h2>
              <p className="mt-4 max-w-[410px] text-[15px] leading-relaxed text-white/75">
                Every profile shows the broker’s registration number, agency, languages and current listings.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href="/agents" className="btn btn-lg rounded-lg bg-mint text-ink-deep hover:bg-mint-hover">
                  Find an agent
                  <Icon name="arrow-right" className="h-4 w-4" />
                </Link>
                <Link href="/agents?view=agencies" className="btn btn-lg btn-outline-light rounded-lg bg-white/5">
                  Browse agencies
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* COMMUNITIES */}
      <section className="pb-16 sm:pb-20" aria-labelledby="comm-title">
        <div className="wrap">
          <p className="eyebrow">Explore communities</p>
          <h2 id="comm-title" className="h3 mt-3">
            Start with a neighbourhood
          </h2>
          <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {COMMUNITIES.map(([name, img]) => (
              <Link
                key={name}
                href={q(name)}
                className="group relative block aspect-[4/5] overflow-hidden rounded-lg bg-mist sm:aspect-[4/3]"
              >
                <img
                  src={IMG + img + '.webp'}
                  alt=""
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                  loading="lazy"
                />
                <span className="absolute inset-0 bg-gradient-to-t from-ink-deep/70 to-transparent" />
                <span className="absolute bottom-3 left-3 font-display text-[16px] font-semibold text-white sm:text-[18px]">
                  {name}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
