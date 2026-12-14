'use client';

import { userMessage } from '@/lib/userError';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function JoinAgencyProperty({ propertyId }: { propertyId: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function join() {
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/role-workspace', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'join-agency-property', propertyId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not add the property.');
      setMessage('Property added.');
      router.refresh();
    } catch (error) {
      setMessage(userMessage(error, 'Could not add the property.'));
    } finally {
      setBusy(false);
    }
  }
  return <div className="text-right">
    <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={join}>{busy ? 'Adding…' : 'Add to my properties'}</button>
    {message && <p role="status" className="mt-1 text-xs">{message}</p>}
  </div>;
}
