'use client';

import { useSession } from '@/components/providers/SessionProvider';
import { brokerFromUser } from '@/lib/store';
import { isAgencyViewer } from '@/lib/memberType';
import { useAgencyWorkspace } from '@/components/providers/AgencyWorkspaceProvider';
import { BrokerPublicProfile } from './BrokerPublicProfile';
import { BrokerProfileBuilder } from './BrokerProfileBuilder';
import { DeveloperProfileEditor } from './DeveloperProfileEditor';

/** /profile — brokers edit their broker profile, agency admins their agency profile, developers their company profile. */
export function ProfileEditor() {
  const { role, user } = useSession();
  const { data, portfolioTeam } = useAgencyWorkspace();
  if (isAgencyViewer(user)) {
    const profile = brokerFromUser({ ...user, name: user.agency?.name || user.name, portfolio: user.portfolioDraft || user.portfolio });
    return <BrokerPublicProfile preview b={{ ...profile, team: portfolioTeam.map(m => ({ ...m, brnVerified: m.verified })) }}
      listings={data?.properties || []} profilePath={'/agencies/' + encodeURIComponent(user.agency.slug || user.agency.agencyId)} />;
  }
  if (role === 'developer') return <DeveloperProfileEditor />;
  return <BrokerProfileBuilder />;
}
