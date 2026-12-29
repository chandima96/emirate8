'use client';

import { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { updateViewing } from '@/lib/store';
import { userMessage } from '@/lib/userError';
import {
  MAX_SLOTS,
  VIEWING_DURATIONS,
  VIEWING_STATE_LABELS,
  downloadIcs,
  fmtSlot,
  isoToDubaiLocal,
  viewingIcs,
  type Viewing,
} from '@/lib/viewing';

/**
 * Viewing tracker for one enquiry (B5). The broker proposes up to three times or records a time agreed by
 * phone; the buyer confirms one, asks to reschedule, or cancels. Times are entered and shown in Dubai time.
 */
export function ViewingPanel({ enquiry: e, side, readOnly = false }: { enquiry: any; side: 'broker' | 'buyer'; readOnly?: boolean }) {
  const v: Viewing | null = e.viewing || null;
  const [form, setForm] = useState<'' | 'propose' | 'agreed' | 'reschedule' | 'cancel'>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!v && e.kind !== 'viewing') {
    // A message enquiry can still turn into a viewing, from the broker's side.
    if (side !== 'broker' || readOnly || !e.propertyId) return null;
  }
  const state = v?.state || 'requested';

  const act = async (action: string, details: Record<string, unknown> = {}) => {
    setBusy(true);
    setError('');
    try {
      await updateViewing(e.id, action, { ...details, ...(side === 'buyer' ? { as: 'buyer' } : {}) });
      setForm('');
    } catch (err) {
      setError(userMessage(err, 'Could not update the viewing.'));
    } finally {
      setBusy(false);
    }
  };
  const ics = () =>
    v?.confirmed &&
    downloadIcs(
      'viewing.ics',
      viewingIcs({
        uid: `viewing-${e.id}`,
        slot: v.confirmed,
        title: `Viewing: ${e.propertyTitle || 'property'}`,
        description: side === 'buyer' ? `Viewing with ${e.brokerName || 'the broker'}` : `Viewing with ${e.name}${e.phone ? ' · ' + e.phone : ''}`,
        sequence: (v.history || []).length,
      }),
    );
  const can = !readOnly;

  return (
    <div className="mt-4 rounded-lg border border-line bg-mist p-4 text-[13px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-semibold text-ink">
          <Icon name="calendar-event" />
          {v ? VIEWING_STATE_LABELS[state] : e.kind === 'viewing' ? 'Viewing requested' : 'Viewing'}
        </p>
        {v?.updatedAt && <span className="text-xs text-muted">Updated {new Date(v.updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Dubai' })}</span>}
      </div>

      {state === 'requested' && e.preferredDate && <p className="mt-1 text-muted">Buyer’s preference: {e.preferredDate}</p>}
      {state === 'requested' && side === 'buyer' && <p className="mt-1 text-muted">Waiting for the broker to propose times.</p>}

      {state === 'proposed' && (
        <ul className="mt-2 grid gap-2">
          {v!.slots.map((slot) => (
            <li key={slot.start} className="flex flex-wrap items-center justify-between gap-2 rounded border border-line bg-white px-3 py-2">
              <span>{fmtSlot(slot)}</span>
              {side === 'buyer' && can && (
                <button type="button" className="btn btn-dark btn-sm" disabled={busy} onClick={() => act('confirm', { start: slot.start })}>
                  Confirm this time
                </button>
              )}
            </li>
          ))}
          {side === 'broker' && <li className="text-xs text-muted">Waiting for the buyer to choose a time.</li>}
        </ul>
      )}

      {state === 'confirmed' && v?.confirmed && (
        <p className="mt-2 font-display text-[15px] font-semibold text-ink">{fmtSlot(v.confirmed)}</p>
      )}
      {state === 'reschedule_requested' && (
        <p className="mt-1 text-muted">
          {side === 'buyer' ? 'You asked for other times. Waiting for the broker.' : 'The buyer asked for other times. Propose new ones.'}
        </p>
      )}
      {state === 'cancelled' && (
        <p className="mt-1 text-muted">Cancelled by {v?.cancelledBy === (side === 'buyer' ? 'buyer' : 'broker') ? 'you' : v?.cancelledBy === 'buyer' ? 'the buyer' : 'the broker'}.</p>
      )}
      {v?.note && <p className="mt-2 text-text">Note: {v.note}</p>}

      {can && !form && (
        <div className="mt-3 flex flex-wrap gap-2">
          {state === 'confirmed' && (
            <button type="button" className="btn btn-outline btn-sm" onClick={ics}>
              <Icon name="calendar-plus" />
              Add to calendar
            </button>
          )}
          {side === 'broker' && (
            <>
              <button type="button" className="btn btn-dark btn-sm" disabled={busy} onClick={() => setForm('propose')}>
                {state === 'proposed' ? 'Change times' : state === 'confirmed' ? 'Reschedule' : 'Propose times'}
              </button>
              {state !== 'confirmed' && (
                <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => setForm('agreed')}>
                  Record agreed time
                </button>
              )}
            </>
          )}
          {side === 'buyer' && ['proposed', 'confirmed'].includes(state) && (
            <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => setForm('reschedule')}>
              {state === 'proposed' ? 'None of these work' : 'Ask to reschedule'}
            </button>
          )}
          {v && state !== 'cancelled' && (
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setForm('cancel')}>
              Cancel viewing
            </button>
          )}
        </div>
      )}

      {form === 'propose' || form === 'agreed' ? (
        <SlotForm
          single={form === 'agreed'}
          busy={busy}
          initial={v?.slots?.map((s) => isoToDubaiLocal(s.start)) || []}
          onCancel={() => setForm('')}
          onSubmit={(slots, duration, note) => act(form === 'agreed' ? 'set_confirmed' : 'propose', { slots, duration, note })}
        />
      ) : form ? (
        <NoteForm
          label={form === 'cancel' ? 'Cancel viewing' : 'Ask for other times'}
          placeholder={form === 'cancel' ? 'Reason (optional)' : 'Which days or times suit you? (optional)'}
          busy={busy}
          onCancel={() => setForm('')}
          onSubmit={(note) => act(form, { note })}
        />
      ) : null}
      {error && (
        <p className="err mt-2" role="alert">
          <Icon name="exclamation-circle" className="h-3.5 w-3.5" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

function SlotForm({ single, busy, initial, onCancel, onSubmit }) {
  const count = single ? 1 : MAX_SLOTS;
  const [slots, setSlots] = useState<string[]>(Array.from({ length: count }, (_, i) => initial[i] || ''));
  const [duration, setDuration] = useState(60);
  const [note, setNote] = useState('');
  // Earliest time offered in the picker: 30 minutes from when the form opened (the server re-checks).
  const [min] = useState(() => isoToDubaiLocal(new Date(Date.now() + 30 * 60 * 1000).toISOString()));
  const chosen = slots.filter(Boolean);
  return (
    <form
      className="mt-3 grid gap-3 rounded border border-line bg-white p-3"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (chosen.length) onSubmit(chosen, duration, note.trim());
      }}
    >
      <p className="text-xs text-muted">
        {single ? 'The time you agreed with the buyer' : `Up to ${MAX_SLOTS} times`} — Dubai time (GST, UTC+4).
      </p>
      <div className="grid gap-2 sm:grid-cols-3">
        {slots.map((value, i) => (
          <div key={i}>
            <label className="sr-only" htmlFor={`slot-${i}`}>
              Time {i + 1}
            </label>
            <input
              id={`slot-${i}`}
              type="datetime-local"
              className="input"
              min={min}
              step={900}
              value={value}
              onChange={(e) => setSlots((s) => s.map((x, j) => (j === i ? e.target.value : x)))}
            />
          </div>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-[160px_minmax(0,1fr)]">
        <div>
          <label className="sr-only" htmlFor="slot-duration">
            Duration
          </label>
          <select id="slot-duration" className="select" value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
            {VIEWING_DURATIONS.map((d) => (
              <option key={d} value={d}>
                {d} minutes
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="sr-only" htmlFor="slot-note">
            Note for the buyer
          </label>
          <input id="slot-note" className="input" maxLength={500} placeholder="Note for the buyer, e.g. meeting point (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </div>
      <div className="flex gap-2">
        <button type="submit" className="btn btn-dark btn-sm" disabled={busy || !chosen.length}>
          {single ? 'Confirm viewing' : 'Send times'}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>
          Back
        </button>
      </div>
    </form>
  );
}

function NoteForm({ label, placeholder, busy, onCancel, onSubmit }) {
  const [note, setNote] = useState('');
  return (
    <form
      className="mt-3 grid gap-2 rounded border border-line bg-white p-3"
      onSubmit={(ev) => {
        ev.preventDefault();
        onSubmit(note.trim());
      }}
    >
      <label className="sr-only" htmlFor="viewing-note">
        {placeholder}
      </label>
      <input id="viewing-note" className="input" maxLength={500} placeholder={placeholder} value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="flex gap-2">
        <button type="submit" className="btn btn-dark btn-sm" disabled={busy}>
          {label}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>
          Back
        </button>
      </div>
    </form>
  );
}
