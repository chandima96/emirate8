import Link from 'next/link';
import { IMG } from '@/config/images';
import { pageShareMetadata } from '@/lib/shareImage';

export const metadata = {
  title: 'Sell Your Property in Dubai',
  description:
    'A practical guide to selling property in Dubai and how to find a broker who already lists in your community.',
  ...pageShareMetadata({
    title: 'Sell Your Property in Dubai',
    description: 'A practical guide to selling property in Dubai and how to find a broker who already lists in your community.',
    path: '/sell',
    bg: 'sell',
    cardSubtitle: 'Find a broker who already lists in your community',
  }),
};

const STEPS = [
  [
    '01',
    'Create an account',
    'Sign up as a property owner in a few minutes. It’s free, and your details stay private until you choose a broker.',
  ],
  [
    '02',
    'Add your property',
    'Enter the community, type, size and asking price, and upload a few photos. You can edit it any time.',
  ],
  [
    '03',
    'Assign your brokers',
    'Pick one broker or several who already list in your community. Check their BRN and agency, then agree terms (usually Form A).',
  ],
  [
    '04',
    'Get it sold',
    'Your broker gets the advertising permit, markets the property and brings offers. Accept one and complete transfer at a trustee office.',
  ],
];

export default function SellPage() {
  return (
    <>
      <section className="border-b border-line bg-white" aria-labelledby="sell-h">
        <div className="wrap grid items-center gap-8 py-10 sm:py-14 lg:grid-cols-2 lg:gap-14">
          <div>
            <p className="eyebrow">Sell</p>
            <h1 id="sell-h" className="h1 mt-4">
              Selling in Dubai, <em className="f font-normal">step by step</em>
            </h1>
            <p className="lead mt-4 max-w-[520px]">
              Most sales in Dubai run through a licensed broker. Start by finding one who already lists in your
              community, then follow the guide below.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/agents" className="btn btn-dark btn-lg">
                Find a selling agent
              </Link>
              <a href="#guide" className="btn btn-outline btn-lg">
                Read the guide
              </a>
            </div>
          </div>
          <img
            src={IMG + 'dubai-hills.webp'}
            alt="Villas and green space in Dubai Hills Estate"
            className="aspect-[4/3] w-full rounded-lg object-cover"
            width="1280"
            height="960"
          />
        </div>
      </section>
      <section id="guide" className="wrap scroll-mt-24 py-12 sm:py-16" aria-labelledby="guide-h">
        <h2 id="guide-h" className="h2">
          The selling guide
        </h2>
        <p className="mt-2 max-w-[620px] text-[14px] text-muted">
          General information only — confirm current requirements and fees with your broker and the Dubai Land
          Department.
        </p>
        <ol className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {STEPS.map(([n, title, text]) => (
            <li key={n} className="acard p-6">
              <span className="font-display text-[13px] font-semibold text-muted">{n}</span>
              <h3 className="h4 mt-3">{title}</h3>
              <p className="mt-2 text-[14px] leading-[1.6] text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
