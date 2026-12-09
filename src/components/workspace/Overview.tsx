'use client';

import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useSession } from '@/components/providers/SessionProvider';
import { useFeed } from '@/lib/feedClient';
import { isInFeed } from '@/lib/propertyFeed';
import { counts, data, network, plan, relTime } from '@/lib/store';
import { routes } from '@/lib/routes';
import { bi, credText, trialLeft } from './shared';
import { TrialChecklist } from './TrialChecklist';
import { ContactModal, NetworkCard, useSelectToggle } from './network/NetworkBits';
import { BrokerDashboardSkeleton, PropertyCardBones } from './PageSkeletons';
import { DashboardHeader, DashboardMetrics, PanelHeader, RecentListings } from './DashboardPanels';

function AccountRow({
  label,
  icon,
  href,
  children,
}: {
  label: string;
  icon: string;
  href: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className="flex items-center gap-3 px-5 py-3.5 hover:bg-paper">
      <Icon name={icon} className="h-[18px] w-[18px] text-sage-ink" />
      <span className="min-w-0 flex-1 font-medium">{label}</span>
      {children}
    </Link>
  );
}

function Opportunities() {
  const toggle = useSelectToggle();
  const [contactId, setContactId] = useState(null);
  const [tab, setTab] = useState('brokers');
  const [developers, setDevelopers] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const brokers = network()
    .filter((item) => item.available)
    .sort((a, b) => a.listed - b.listed)
    .slice(0, 3);

  useEffect(() => {
    if (tab !== 'developers' || developers !== null) return;
    const controller = new AbortController();
    fetch('/api/role-workspace?developerNetwork=preview', {
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error('Developer properties unavailable');
        return response.json();
      })
      .then((result) => {
        if (!controller.signal.aborted) setDevelopers(result.developerProperties || []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [tab, developers, attempt]);

  return (
    <section aria-labelledby="opportunities-title">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="opportunities-title" className="font-display text-xl font-semibold">
          Property opportunities
        </h2>
        <Button asChild variant="outline" size="sm">
          <Link href={tab === 'brokers' ? '/network' : '/developer-network'}>Browse network</Link>
        </Button>
      </div>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList aria-label="Property source">
          <TabsTrigger value="brokers">Brokers</TabsTrigger>
          <TabsTrigger value="developers">Developers</TabsTrigger>
        </TabsList>
        <TabsContent value="brokers">
          {brokers.length ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {brokers.map((item) => (
                <NetworkCard key={item.id} n={item} onToggle={toggle} onContact={setContactId} />
              ))}
            </div>
          ) : (
            <p className="rounded-lg border border-line bg-white p-5 text-base text-muted">
              No published broker properties are available.
            </p>
          )}
        </TabsContent>
        <TabsContent value="developers">
          {developers === null &&
            (failed ? (
              <Card>
                <CardContent className="flex flex-wrap items-center gap-3">
                  <span role="alert">Developer properties could not be loaded.</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setFailed(false);
                      setAttempt((value) => value + 1);
                    }}
                  >
                    Try again
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <PropertyCardBones label="Loading developer properties…" />
              </div>
            ))}
          {developers?.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {developers.slice(0, 3).map((item) => (
                <NetworkCard key={item.id} n={item} onToggle={toggle} onContact={setContactId} developer />
              ))}
            </div>
          )}
          {developers?.length === 0 && (
            <p className="rounded-lg border border-line bg-white p-5 text-base text-muted">
              No published developer properties are available.
            </p>
          )}
        </TabsContent>
      </Tabs>
      <ContactModal id={contactId} onClose={() => setContactId(null)} />
    </section>
  );
}

export function Overview() {
  const { user, role } = useSession();
  const feed = useFeed();
  if (!user || role !== 'broker') return <BrokerDashboardSkeleton />;

  const c = counts(user);
  const p = plan(user);
  const workspace = data(user);
  const recent = workspace.listings
    .slice()
    .sort((a, b) => (Date.parse(b.updatedAt || b.createdAt) || 0) - (Date.parse(a.updatedAt || a.createdAt) || 0))
    .slice(0, 5);
  const [credential, credentialClass] = credText(user);
  const portfolio =
    user.portfolio?.isPublic === false ? 'Private' : user.portfolioDraft ? 'Unpublished changes' : 'Live';
  const feedCount = network().filter((item) => item.available && isInFeed(feed.config, item.id)).length;
  const feedLabel =
    feed.status === 'ready'
      ? feedCount + (feedCount === 1 ? ' property' : ' properties')
      : feed.status === 'error' || feed.status === 'unavailable'
        ? 'Unavailable'
        : 'Loading…';

  return (
    <div className="mx-auto max-w-[1240px] space-y-5 sm:space-y-6">
      <DashboardHeader role="Broker" name={user.portfolio?.displayName || user.name}>
        <Button asChild variant="secondary">
          <Link href="/listings/new">
            <Icon name="plus-lg" />
            Add property
          </Link>
        </Button>
        <Button asChild variant="outline" className="border-white/40 bg-ink/55 text-white hover:bg-ink">
          <Link href="/network">Browse network</Link>
        </Button>
      </DashboardHeader>
      <TrialChecklist user={user} audience="broker" />
      <DashboardMetrics
        items={[
          {
            label: 'Published listings',
            value: c.published,
            note: p.listings ? 'Of ' + p.listings + ' on your plan' : 'Fair use plan',
            icon: 'buildings',
            href: '/listings?status=published',
          },
          {
            label: 'Drafts & pending',
            value: c.draft + c.pending,
            note: c.pending + ' awaiting verification',
            icon: 'pencil-square',
            href: '/listings?status=draft',
          },
          { label: 'Open enquiries', value: c.enquiries, note: 'Awaiting a reply', icon: 'inbox', href: '/enquiries' },
          {
            label: 'Network properties',
            value: c.network,
            note: 'Available to browse',
            icon: 'diagram-3',
            href: '/network',
          },
        ]}
      />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <RecentListings title="My recent listings" listings={recent} hrefFor={(item) => routes.listing(item.id)} />
        <Card>
          <PanelHeader title="Workspace details" />
          <div className="divide-y divide-line border-t border-line">
            <AccountRow label="Credentials" icon="shield-check" href="/account#credentials">
              <Badge className={credentialClass}>{credential}</Badge>
            </AccountRow>
            <AccountRow label="Membership" icon="gem" href="/subscription">
              <span className="text-right text-sm">
                {p.name}
                {(user.trialState === 'active' || user.trialState === 'awaiting-approval') && ' · free trial'}
                {user.trialState === 'active' && (
                  <small className="block text-xs text-muted">{trialLeft(user)} days left</small>
                )}
              </span>
            </AccountRow>
            <AccountRow label="Public portfolio" icon="person-badge" href="/brokers/me">
              <Badge className={portfolio === 'Live' ? 'badge-ok' : 'badge-muted'}>{portfolio}</Badge>
            </AccountRow>
            <AccountRow label="Property feed API" icon="broadcast" href="/selected">
              <span className="text-right text-sm">
                {feedLabel}
                {feed.status === 'ready' && !feed.key && <small className="block text-xs text-muted">No API key</small>}
              </span>
            </AccountRow>
          </div>
          <div className="border-t border-line px-5 py-3">
            <Button asChild variant="outline" size="sm">
              <Link href="/profile">Edit portfolio</Link>
            </Button>
          </div>
        </Card>
      </div>
      <Opportunities key={user.id} />
      <Card>
        <PanelHeader title="Recent activity" />
        <CardContent className="border-t border-line py-2">
          {workspace.activity.length ? (
            <ol className="divide-y divide-line">
              {workspace.activity.slice(0, 6).map((item, index) => (
                <li key={item.at + '-' + index} className="flex items-start gap-3 py-3">
                  <Icon name={bi(item.icon || 'clock-history')} className="mt-1 h-4 w-4 text-sage-ink" />
                  <span className="min-w-0 flex-1 text-base">{item.text}</span>
                  <span className="shrink-0 text-xs text-muted">{relTime(item.at)}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="py-4 text-base text-muted">No activity yet.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
