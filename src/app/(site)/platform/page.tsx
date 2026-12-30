import { PlatformPage } from '@/components/platform/PlatformPage';
import { pageShareMetadata } from '@/lib/shareImage';

export const metadata = {
  title: { absolute: 'Emirate08 Platform — A Connected Workspace for UAE Brokers' },
  description:
    'Create your professional broker profile, manage property listings, and discover opportunities across a growing network of UAE real estate professionals.',
  ...pageShareMetadata({
    title: 'Emirate08 Platform — A Connected Workspace for UAE Brokers',
    description: 'Create your professional broker profile, manage property listings, and discover opportunities across a growing network of UAE real estate professionals.',
    path: '/platform',
    bg: 'professionals',
    cardTitle: 'A connected workspace for UAE brokers',
    cardSubtitle: 'Profiles, listings and a network of UAE real estate professionals',
  }),
};

export default function Platform() {
  return <PlatformPage />;
}
