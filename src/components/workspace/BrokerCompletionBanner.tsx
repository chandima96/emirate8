import Link from 'next/link';
import { isActivePortfolioListing, portfolioSectionCompletion, startingPortfolio } from '@/components/profiles/builder/draft';
import { Icon } from '@/components/ui/Icon';
import { data } from '@/lib/store';

export function BrokerCompletionBanner({ user }) {
  const sections = Object.entries(portfolioSectionCompletion(
    user.portfolioDraft || startingPortfolio(user),
    user,
    data(user).listings.some(isActivePortfolioListing),
  ));
  const nextSection = sections.find(([, complete]) => !complete)?.[0];
  const completed = sections.filter(([, complete]) => complete).length;

  return (
    <section
      aria-labelledby="account-completion-title"
      className="broker-completion relative isolate mx-auto mb-5 grid max-w-[1240px] items-center gap-3 rounded-lg px-4 py-4 text-white sm:mb-6 sm:grid-cols-[1fr_auto] sm:gap-6 sm:px-6"
      data-incomplete={Boolean(nextSection)}
    >
      <div className="flex min-w-0 items-center gap-4">
        <span className="hidden size-11 shrink-0 items-center justify-center rounded-lg border border-mint/45 bg-mint/10 text-mint sm:flex">
          <Icon name={nextSection ? 'person-vcard' : 'patch-check'} className="text-xl" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="account-completion-title" className="font-display text-xl leading-tight font-semibold text-white">Account completion</h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className="text-sm text-white/90">{completed} of {sections.length} portfolio sections complete</p>
            <div aria-hidden="true" className="flex w-28 gap-1">
              {sections.map(([key], index) => (
                <span key={key} className={'h-1.5 flex-1 rounded-full ' + (index < completed ? 'bg-mint' : 'bg-white/25')} />
              ))}
            </div>
          </div>
        </div>
      </div>
      <Link
        href={nextSection ? '/profile?section=' + nextSection + '#editor' : '/profile#editor'}
        className="btn btn-sage justify-self-start focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
      >
        {nextSection ? 'Complete portfolio' : 'Manage portfolio'}
        <Icon name="arrow-right" />
      </Link>
    </section>
  );
}
