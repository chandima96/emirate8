import Link from 'next/link';
import { useAgencyWorkspace } from '@/components/providers/AgencyWorkspaceProvider';
import { agencyPortfolioListings, isActivePortfolioListing, portfolioSectionCompletion, startingPortfolio } from '@/components/profiles/builder/draft';
import { Icon } from '@/components/ui/Icon';
import { data } from '@/lib/store';

export function PortfolioCompletionBanner({ user, agency = false }) {
  const { data: workspace, portfolioTeam, failed } = useAgencyWorkspace();
  const localListings = data(user).listings;
  const sections = agency && !workspace ? [] : Object.entries(portfolioSectionCompletion(
    user.portfolioDraft || startingPortfolio(user),
    user,
    (agency ? agencyPortfolioListings(localListings, workspace.properties) : localListings).some(isActivePortfolioListing),
    agency ? portfolioTeam : undefined,
  ));
  const nextSection = sections.find(([, complete]) => !complete)?.[0];
  const completed = sections.filter(([, complete]) => complete).length;
  const portfolioName = agency ? 'agency portfolio' : 'portfolio';
  const action = !sections.length ? 'Open' : nextSection ? 'Complete' : 'Manage';

  return (
    <section
      aria-labelledby="account-completion-title"
      className="broker-completion relative isolate mx-auto mb-5 grid max-w-[1240px] items-center gap-3 overflow-hidden rounded-lg px-4 py-4 text-white sm:mb-6 sm:grid-cols-[1fr_auto] sm:gap-6 sm:px-6"
      data-incomplete={Boolean(nextSection)}
    >
      <div className="flex min-w-0 items-center gap-3 sm:gap-4">
        <span aria-hidden="true" className="broker-completion__emblem relative size-11 shrink-0 sm:size-14">
          <img src="/images/profile/portfolio-emblem.svg" alt="" width={64} height={64} className="block size-full" />
          {!!sections.length && !nextSection && <Icon name="check-circle-fill" className="absolute right-0 bottom-0 rounded-full bg-navy text-sm leading-none text-mint" />}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="account-completion-title" className="font-display text-xl leading-tight font-semibold text-white">Account completion</h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className="text-sm text-white/90">
              {sections.length ? `${completed} of ${sections.length} ${portfolioName} sections complete`
                : failed ? 'Agency portfolio progress is unavailable.' : 'Loading agency portfolio progress…'}
            </p>
            {!!sections.length && <div aria-hidden="true" className="flex w-28 gap-1">
              {sections.map(([key], index) => (
                <span key={key} className={'h-1.5 flex-1 rounded-full ' + (index < completed ? 'bg-mint' : 'bg-white/25')} />
              ))}
            </div>}
          </div>
        </div>
      </div>
      <Link
        href={nextSection ? '/profile?section=' + nextSection + '#editor' : '/profile#editor'}
        className="btn btn-sage justify-self-start focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
      >
        {action} {portfolioName}
        <Icon name="arrow-right" />
      </Link>
    </section>
  );
}
