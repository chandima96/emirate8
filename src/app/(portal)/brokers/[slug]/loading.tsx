import { BrokerPortfolioSkeleton } from '@/components/portal/BrokerPortfolio';

/** Shown at once on navigation while the portfolio and its listings load on the server. */
export default function PortfolioLoading() {
  return <BrokerPortfolioSkeleton />;
}
