import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Agency Invitation',
  description: 'Accept your invitation to join an agency team on Emirate08.',
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
