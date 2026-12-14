'use client';

import { userMessage } from '@/lib/userError';
import { useState } from 'react';
import { useSession } from '@/components/providers/SessionProvider';
import { updateAccountAction } from '@/app/actions';
import { uploadRegistrationEvidence } from '@/lib/mediaClient';
import { BrokerRegistrationPanel } from '@/components/auth/BrokerRegistrationPanel';
import { UploadField, type PickedFile } from '@/components/auth/UploadField';
import { Icon } from '@/components/ui/Icon';

export function AgencyBrokerVerification() {
  const { user } = useSession();
  const credentials = user?.credentials || {};
  const [name, setName] = useState(user?.name || '');
  const [brn, setBrn] = useState(credentials.brn || '');
  const [expiry, setExpiry] = useState(credentials.expiry || '');
  const [card, setCard] = useState<PickedFile>(() => {
    const saved = credentials.cardFile;
    return saved ? { ...saved, name: saved.filename || saved.name || 'RERA card', type: saved.mimetype || saved.type } : null;
  });
  const [cardError, setCardError] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const rejected = user?.credentialStatus === 'rejected';

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    if (name.trim().length < 3 || !/\s/.test(name.trim())) return setError('Enter your first and last name as shown on your RERA card.');
    if (!/^\d{3,8}$/.test(brn.trim())) return setError('Enter your BRN (numbers only).');
    if (!expiry || new Date(expiry) <= new Date()) return setError('Enter a future RERA card expiry date.');
    if (cardError) return;
    if (!card) return setCardError('Upload a copy of your RERA card.');
    setBusy(true);
    try {
      const cardFile = card.file ? await uploadRegistrationEvidence(card.file, card.name) : credentials.cardFile;
      const result = await updateAccountAction({
        name: name.trim(),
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
    <BrokerRegistrationPanel agencyName={user?.agency?.name} step="credentials">
      <h1 className="h2">{rejected ? 'Update your RERA credentials' : 'Verify your broker credentials'}</h1>
      <p className="lead mt-3">Enter the details from your RERA card and upload a copy for review.</p>
      {rejected && (
        <div className="mt-5 rounded-lg border border-danger/20 bg-danger-soft p-4 text-sm text-danger">
          <p className="font-semibold">Changes requested</p>
          <p className="mt-1 break-words">{user.credentialReview?.reason || 'Check your card details and submit them again.'}</p>
        </div>
      )}
      <form className="mt-7 grid gap-5 sm:grid-cols-2" onSubmit={submit}>
        <label className="block min-w-0 sm:col-span-2">
          <span className="label">Full name on RERA card</span>
          <input className="input" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required />
        </label>
        <label className="block min-w-0">
          <span className="label">Broker registration number (BRN)</span>
          <input className="input" inputMode="numeric" value={brn} onChange={(event) => setBrn(event.target.value)} required />
        </label>
        <label className="block min-w-0">
          <span className="label">RERA card expiry date</span>
          <input className="input" type="date" value={expiry} onChange={(event) => setExpiry(event.target.value)} required />
        </label>
        <UploadField
          id="rera-card" labelId="rera-card-label" label="RERA card document" title="Upload your RERA card"
          file={card} error={cardError} onError={setCardError}
          onFile={(file) => { setCard(file); setCardError(''); }}
        />
        <div className="border-t border-line pt-5 sm:col-span-2">
          {error && <p className="mb-3 text-sm text-danger" role="alert">{error}</p>}
          <button className="btn btn-dark btn-lg w-full sm:w-auto" type="submit" disabled={busy}>
            {busy ? 'Submitting…' : rejected ? 'Resubmit credentials' : 'Submit for review'}
            {!busy && <Icon name="arrow-right" />}
          </button>
        </div>
      </form>
    </BrokerRegistrationPanel>
  );
}
