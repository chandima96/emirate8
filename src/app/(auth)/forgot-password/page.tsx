import { Suspense } from 'react';
import { ForgotPassword } from '@/components/auth/ForgotPassword';

export const metadata = {
  title: 'Reset Your Password',
  description: 'Reset the password for your Emirate08 account.',
};

export default function ForgotPasswordPage() {
  // useSearchParams (the ?token= from the reset email) needs a Suspense boundary.
  return (
    <Suspense fallback={<div className="min-h-screen bg-paper" />}>
      <ForgotPassword />
    </Suspense>
  );
}
