'use client';

import { userMessage } from '@/lib/userError';
import { useState } from 'react';
import { useSession } from '@/components/providers/SessionProvider';
import { updateAccountAction } from '@/app/actions';
import { uploadRegistrationEvidence } from '@/lib/mediaClient';

export function AgencyBrokerVerification() {
  const { user } = useSession();
  const credentials = user?.credentials || {};
  const [name, setName] = useState(user?.name || '');
  const [brn, setBrn] = useState(credentials.brn || '');
  const [expiry, setExpiry] = useState(credentials.expiry || '');
  const [mobile, setMobile] = useState(user?.mobile || '');
  const [card, setCard] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');


  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    if (name.trim().length < 3 || !/\s/.test(name.trim())) return setError('Enter your first and last name as shown on your RERA card.');
    if (!/^\d{3,8}$/.test(brn.trim())) return setError('Enter your BRN (numbers only).');
    if (!expiry || new Date(expiry) <= new Date()) return setError('Enter a future RERA card expiry date.');
    if (!mobile.trim()) return setError('Enter your mobile number.');
    if (!card && !credentials.cardFile) return setError('Upload a copy of your RERA card.');
    setBusy(true);
    try {
      const cardFile = card ? await uploadRegistrationEvidence(card, card.name) : credentials.cardFile;
      const result = await updateAccountAction({
        name: name.trim(),
        mobile: mobile.trim(),
        credentials: { ...credentials, brn: brn.trim(), expiry, cardFile },
        credentialStatus: 'pending',
      });
      if (!result.ok) throw new Error(result.error || 'Could not submit your credentials.');
      window.location.replace('/dashboard');
    } catch (cause) {
      setError(userMessage(cause, 'Could not submit your credentials.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <p className="eyebrow">Agency broker onboarding</p>
      <h1 className="h2 mt-2">Verify your broker credentials</h1>
      <p className="mt-3 max-w-2xl text-sm text-muted">Submit your RERA credentials for review. Your broker workspace opens after approval.</p>
      {user?.credentialStatus === 'rejected' && <p className="mt-4 text-sm text-danger">Update your credentials and submit them for review again. {user.credentialReview?.reason}</p>}
      <form className="mt-6 grid gap-5 rounded-xl border border-line bg-white p-5 sm:grid-cols-2 sm:p-7" onSubmit={submit}>
        <label className="block min-w-0">
          <span className="label">Full name (as shown on your RERA card)</span>
          <input className="input" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required />
        </label>
        <label className="block min-w-0">
          <span className="label">UAE mobile number</span>
          <input className="input" type="tel" autoComplete="tel" value={mobile} onChange={(event) => setMobile(event.target.value)} required />
        </label>
        <label className="block min-w-0">
          <span className="label">RERA BRN</span>
          <input className="input" inputMode="numeric" value={brn} onChange={(event) => setBrn(event.target.value)} required />
        </label>
        <label className="block min-w-0">
          <span className="label">RERA card expiry date</span>
          <input className="input" type="date" value={expiry} onChange={(event) => setExpiry(event.target.value)} required />
        </label>
        <div className="min-w-0 sm:col-span-2">
          <label className="label" htmlFor="rera-card">RERA card document</label>
          <input
            id="rera-card"
            className="input"
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            aria-describedby="rera-card-help"
            onChange={(event) => setCard(event.target.files?.[0] || null)}
          />
          <div id="rera-card-help" className="mt-2 space-y-1 text-xs text-muted">
            <p>PDF, JPG or PNG, up to 10 MB.</p>
            {credentials.cardFile && !card && (
              <p className="break-all">Previously submitted: {credentials.cardFile.filename || credentials.cardFile.name || 'RERA card'}</p>
            )}
          </div>
        </div>
        <div className="border-t border-line pt-4 sm:col-span-2">
          {error && <p className="mb-3 text-sm text-danger" role="alert">{error}</p>}
          <button className="btn btn-dark w-full sm:w-auto" type="submit" disabled={busy}>
            {busy ? 'Submitting…' : user?.credentialStatus === 'rejected' ? 'Resubmit credentials' : 'Submit credentials for verification'}
          </button>
        </div>
      </form>
    </main>
  );
}
