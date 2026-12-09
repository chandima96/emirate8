'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSession } from '@/components/providers/SessionProvider';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { Icon } from '@/components/ui/Icon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { inbox, relTime } from '@/lib/store';
import { routes } from '@/lib/routes';
import {
  DashboardHeader,
  DashboardMetrics,
  PanelHeader,
  RecentListings,
  type DashboardListing,
} from './DashboardPanels';
import { AgencyDashboardSkeleton } from './PageSkeletons';
import { TrialChecklist } from './TrialChecklist';

type TeamMember = { id: string | number; name: string; email: string; photo?: string; agencyRole: string };
type Invitation = {
  id: string | number;
  name?: string;
  email: string;
  status: string;
  role: string;
  expiresAt?: string;
};
type AgencyData = {
  properties: DashboardListing[];
  team: TeamMember[];
  invitations: Invitation[];
  notifications: { id: string | number; title: string; message: string; read: boolean; createdAt: string }[];
};

function TeamPanel({ members, invitations }: { members: TeamMember[]; invitations: Invitation[] }) {
  return (
    <Card>
      <PanelHeader title="Agency team" href="/agency-team" action="Manage team" />
      <CardContent className="pt-0">
        <Tabs defaultValue="members">
          <TabsList aria-label="Agency team">
            <TabsTrigger value="members">
              Members <span className="tabular-nums">{members.length}</span>
            </TabsTrigger>
            <TabsTrigger value="invitations">
              Invitations <span className="tabular-nums">{invitations.length}</span>
            </TabsTrigger>
          </TabsList>
          <TabsContent value="members">
            {members.length ? (
              <ul className="divide-y divide-line">
                {members.slice(0, 5).map((member) => (
                  <li key={member.id} className="flex items-center gap-3 py-3">
                    <UserAvatar user={member} />
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{member.name}</p>
                      <p className="text-sm text-muted capitalize">
                        {member.agencyRole?.replace('agency_', '') || 'Broker'}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-3 text-base text-muted">Your team members will appear here when they join.</p>
            )}
          </TabsContent>
          <TabsContent value="invitations">
            {invitations.length ? (
              <ul className="divide-y divide-line">
                {invitations.slice(0, 5).map((invite) => (
                  <li key={invite.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{invite.name || invite.email}</p>
                      {invite.name && <p className="truncate text-sm text-muted">{invite.email}</p>}
                    </div>
                    <Badge className="badge-warn">Pending</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-3 text-base text-muted">No pending invitations.</p>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}

function AgencyOverview({ user }: { user: ReturnType<typeof useSession>['user'] }) {
  const [data, setData] = useState<AgencyData | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/role-workspace?agencyDashboard=1', {
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error('Agency dashboard unavailable');
        return response.json() as Promise<AgencyData>;
      })
      .then((result) => {
        if (controller.signal.aborted) return;
        const now = Date.now();
        const invitations = result.invitations.filter(
          (item) => item.status === 'pending' && (!item.expiresAt || Date.parse(item.expiresAt) > now),
        );
        setData({ ...result, invitations });
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [attempt]);

  if (!data && !failed) return <AgencyDashboardSkeleton />;

  const agencyName = user.agency?.name || user.credentials?.agencyName || user.name;
  const header = (
    <>
    <DashboardHeader role="Agency" name={agencyName}>
      <Button asChild variant="secondary">
        <Link href="/agency-team">
          <Icon name="people" />
          Manage team
        </Link>
      </Button>
      <Button asChild variant="outline" className="border-white/40 bg-ink/55 text-white hover:bg-ink">
        <Link href="/profile">Agency portfolio</Link>
      </Button>
    </DashboardHeader>
    <TrialChecklist user={user} audience="agency" />
    </>
  );
  if (failed)
    return (
      <div className="mx-auto max-w-[1240px] space-y-5">
        {header}
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <p role="alert">Your agency dashboard could not be loaded.</p>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setFailed(false);
                setAttempt((value) => value + 1);
              }}
            >
              Try again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  const { properties, team, invitations: pending, notifications } = data;
  const openEnquiries = inbox(user).filter((item) => item.status !== 'replied').length;
  const unread = notifications.filter((item) => !item.read).length;

  return (
    <div className="mx-auto max-w-[1240px] space-y-5 sm:space-y-6">
      {header}
      <DashboardMetrics
        items={[
          {
            label: 'Agency properties',
            value: properties.length,
            note: properties.filter((item) => item.status === 'published').length + ' published',
            icon: 'buildings',
            href: '/listings',
          },
          {
            label: 'Team members',
            value: team.length,
            note: pending.length + (pending.length === 1 ? ' pending invitation' : ' pending invitations'),
            icon: 'people',
            href: '/agency-team',
          },
          {
            label: 'Open enquiries',
            value: openEnquiries,
            note: 'Awaiting a reply',
            icon: 'inbox',
            href: '/enquiries',
          },
          {
            label: 'Unread updates',
            value: unread,
            note: 'Workspace notifications',
            icon: 'bell',
            href: '/notifications',
          },
        ]}
      />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <RecentListings
          title="Recent properties"
          listings={properties.slice(0, 6)}
          hrefFor={(item) => {
            if (item.status === 'published' && item.display?.visible !== false && item.slug)
              return routes.property(item);
            return String(item.ownerMemberId) === String(user.id) ? routes.listing(item.id) : null;
          }}
        />
        <TeamPanel members={team} invitations={pending} />
      </div>
      <Card>
        <PanelHeader title="Recent notifications" href="/notifications" action="View notifications" />
        <CardContent className="border-t border-line py-2">
          {notifications.length ? (
            <ul className="divide-y divide-line">
              {notifications.slice(0, 4).map((item) => (
                <li key={item.id} className="flex items-start gap-3 py-3">
                  <Icon name={item.read ? 'envelope-open' : 'envelope'} className="mt-1 h-4 w-4 text-sage-ink" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{item.title}</p>
                    <p className="mt-1 text-sm text-muted">{item.message}</p>
                  </div>
                  <span className="shrink-0 text-xs text-muted">{relTime(item.createdAt)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-4 text-base text-muted">No notifications yet.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function AgencyDashboard() {
  const { user, role } = useSession();
  return user && role === 'agency' ? <AgencyOverview key={user.id} user={user} /> : <AgencyDashboardSkeleton />;
}
