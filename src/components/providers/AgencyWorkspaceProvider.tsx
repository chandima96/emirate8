'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import type { DashboardListing } from '@/components/workspace/DashboardPanels';

export type AgencyTeamMember = {
  id: string | number; name: string; email: string; photo?: string; agencyRole: string;
  verified: boolean; isPublic: boolean; slug?: string; title?: string;
};
export type AgencyInvitation = {
  id: string | number; name?: string; email: string; status: string; role: string; expiresAt?: string;
};
type AgencyWorkspace = {
  loadedAt: number;
  properties: (DashboardListing & { brokerId?: string | number })[];
  team: AgencyTeamMember[];
  invitations: AgencyInvitation[];
  notifications: { id: string | number; title: string; message: string; read: boolean; createdAt: string }[];
};

const AgencyWorkspaceContext = createContext({
  data: null as AgencyWorkspace | null,
  portfolioTeam: [] as AgencyTeamMember[],
  failed: false,
  reload: async () => {},
});

export const useAgencyWorkspace = () => useContext(AgencyWorkspaceContext);

/** Share the agency's inventory and roster between its progress banner and workspace pages. */
export function AgencyWorkspaceProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const dataPage = ['/agency-dashboard', '/agency-team', '/profile'].includes(pathname) ? pathname : '';
  const [data, setData] = useState<AgencyWorkspace | null>(null);
  const [failed, setFailed] = useState(false);
  const request = useRef<AbortController | null>(null);
  const reload = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setFailed(false);
    try {
      const response = await fetch('/api/role-workspace?agencyDashboard=1', {
        credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
      });
      if (!response.ok) throw new Error('Agency workspace unavailable');
      const result: Omit<AgencyWorkspace, 'loadedAt'> = await response.json();
      if (!controller.signal.aborted) setData({ ...result, loadedAt: Date.now() });
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    }
  }, []);

  useEffect(() => {
    if (dataPage || !request.current) void reload();
  }, [dataPage, reload]);
  useEffect(() => () => {
    request.current?.abort();
    request.current = null;
  }, []);

  const portfolioTeam = data?.team.filter((member) => member.agencyRole === 'agency_broker') || [];
  return <AgencyWorkspaceContext.Provider value={{ data, portfolioTeam, failed, reload }}>{children}</AgencyWorkspaceContext.Provider>;
}
