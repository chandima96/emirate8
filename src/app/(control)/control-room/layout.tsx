import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Control Room',
  description: 'Emirate08 platform administration.',
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
