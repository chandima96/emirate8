import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Change Password',
  description: 'Choose a new password for your Emirate08 account.',
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
