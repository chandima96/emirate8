'use client';

import { isAgencyViewer } from '@/lib/memberType';

import { useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { useFeedback } from '@/components/providers/FeedbackProvider';
import { useStoreVersion } from '@/hooks/useStore';
import { Modal } from '@/components/ui/Modal';
import { Field } from '@/components/ui/Field';
import { currentUser, inbox, relTime, setEnquiryStatus } from '@/lib/store';
import { routes } from '@/lib/routes';
import { Paragraphs } from './shared';
import { ViewingPanel } from '@/components/enquiries/ViewingPanel';
import { ENQUIRY_STATUS_LABELS } from '@/lib/viewing';

const FILTERS = [
  ['all', 'All'],
  ['new', 'New'],
  ['in_progress', 'In progress'],
  ['replied', 'Replied'],
  ['closed', 'Closed'],
];
const STATUS_BADGE = { new: 'badge-sage', in_progress: 'badge-muted', replied: 'badge-ok', closed: 'badge-muted' };
const statusOf = (e) => (ENQUIRY_STATUS_LABELS[e.status] ? e.status : 'new');

/** Inbox of enquiries and viewing requests sent to the signed-in broker (old enquiries.html + enquiries.js). */
export function Enquiries() {
  useStoreVersion();
  const { toast } = useFeedback();
  const [filter, setFilter] = useState('all');
  const all = inbox();
  const count = Object.fromEntries(
    FILTERS.map(([k]) => [k, k === 'all' ? all.length : all.filter((e) => statusOf(e) === k).length]),
  );
  const list = all.filter((e) => filter === 'all' || statusOf(e) === filter);

  const [replying, setReplying] = useState(null);

  // The buyer sees this status on their Saved › Enquiries page (B5).
  const changeStatus = (e, status) => {
    setEnquiryStatus(e.id, status);
    toast(`Marked as ${ENQUIRY_STATUS_LABELS[status].toLowerCase()}. The buyer sees this status.`);
  };

  return (
    <div className="mx-auto max-w-[1100px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="h2 text-[24px] lg:text-[28px]">Enquiries</h1>
          <p className="mt-1 text-[14px] text-muted">Messages and viewing requests from buyers and tenants.</p>
        </div>
        <Link href="/agents" className="btn btn-outline">
          <Icon name="box-arrow-up-right" />
          View public directory
        </Link>
      </div>
      <p className="mt-5 flex items-start gap-2 rounded-lg border border-line bg-mist px-4 py-3 text-[13px]">
        <Icon name="info-circle" className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          Enquiries sent to you from your public portfolio and listings. If you manage an agency, enquiries sent to
          your agency&apos;s brokers also appear here. Try sending one from{' '}
          <Link className="link" href="/brokers/me">
            your portfolio
          </Link>
          . Buyers see the status you set and can confirm viewing times you propose.
        </span>
      </p>
      <div className="mt-6 flex items-center gap-2 border-b border-line" role="tablist" aria-label="Filter enquiries">
        {FILTERS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            className="tab"
            role="tab"
            id={'eq-tab-' + k}
            aria-selected={filter === k}
            aria-controls="eq-panel"
            onClick={() => setFilter(k)}
          >
            {label} <span className="count ml-1">{count[k]}</span>
          </button>
        ))}
      </div>
      <div className="mt-5 grid gap-3" role="tabpanel" id="eq-panel" aria-labelledby={'eq-tab-' + filter}>
        {list.length ? (
          list.map((e) => {
            const status = statusOf(e);
            const readOnly = isAgencyViewer(currentUser());
            return (
              <article key={e.id} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-display text-[16px] font-semibold text-ink">{e.name}</p>
                    <p className="text-[13px] text-muted">
                      <a className="link" href={'mailto:' + e.email}>
                        {e.email}
                      </a>
                      {e.phone ? ' · ' + e.phone : ''} · {relTime(e.at)}
                    </p>
                  </div>
                  <span className={'badge ' + STATUS_BADGE[status]}>{ENQUIRY_STATUS_LABELS[status]}</span>
                </div>
                {e.scope === 'agency' ? (
                  <p className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-muted">
                    <span className="badge badge-muted">
                      <Icon name="person" className="mr-1 h-3 w-3" />
                      For {e.brokerName || 'your broker'}
                    </span>
                    {e.brokerEmail && (
                      <a className="link" href={'mailto:' + e.brokerEmail}>
                        {e.brokerEmail}
                      </a>
                    )}
                  </p>
                ) : (
                  e.agencyName && (
                    <p className="mt-3 text-[13px] text-muted">
                      <span className="badge badge-muted">
                        <Icon name="building" className="mr-1 h-3 w-3" />
                        Shared with {e.agencyName}
                      </span>
                    </p>
                  )
                )}
                <p className="mt-3 text-[13px] text-muted">
                  {e.kind === 'viewing' && <span className="badge badge-sage mr-1">Viewing request</span>}
                  {e.propertyId ? (
                    <Link className="link" href={routes.property({ id: e.propertyId })}>
                      {e.propertyTitle}
                    </Link>
                  ) : e.scope === 'agency' ? (
                    'General enquiry from the broker portfolio'
                  ) : (
                    'General enquiry from your portfolio'
                  )}
                  {e.preferredDate ? ' · Preferred: ' + e.preferredDate : ''}
                </p>
                <div className="mt-2 space-y-2 text-[14px] leading-[1.6] text-text">
                  <Paragraphs text={e.message} />
                </div>
                <ViewingPanel enquiry={e} side="broker" readOnly={readOnly} />
                {!readOnly && <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button type="button" className="btn btn-dark btn-sm" onClick={() => setReplying(e)}>
                    <Icon name="envelope" />
                    Reply by email
                  </button>
                  <label className="sr-only" htmlFor={'eq-status-' + e.id}>
                    Status
                  </label>
                  <select
                    id={'eq-status-' + e.id}
                    className="select h-9 w-auto text-[13px]"
                    value={status}
                    onChange={(ev) => changeStatus(e, ev.target.value)}
                  >
                    {Object.entries(ENQUIRY_STATUS_LABELS).map(([value, text]) => (
                      <option key={value} value={value}>
                        {text}
                      </option>
                    ))}
                  </select>
                </div>}
              </article>
            );
          })
        ) : (
          <div className="rounded-lg border border-dashed border-line bg-white p-10 text-center">
            <Icon name="inbox" className="mx-auto h-6 w-6 text-muted" />
            <p className="mt-3 font-display text-[17px] font-semibold text-ink">
              {filter === 'all' ? 'No enquiries yet' : 'Nothing here'}
            </p>
            <p className="mt-1 text-[13px] text-muted">
              Enquiries sent from public profiles and property pages appear here.
            </p>
          </div>
        )}
      </div>
      <ReplyDialog
        enquiry={replying}
        onClose={() => setReplying(null)}
        onSent={() => {
          setReplying(null);
          toast('Reply opened in your email. Marked as replied.');
        }}
      />
    </div>
  );
}

const replySubject = (e) => 'Re: ' + (e.propertyTitle || 'your Emirate08 enquiry');

/** Compose links for the broker's own email: Gmail or Outlook on the web, or the device's mail app. */
function composeLinks(e, subject, body) {
  const to = e.email || '';
  const q = (params) => new URLSearchParams(params).toString();
  return {
    gmail: 'https://mail.google.com/mail/?' + q({ view: 'cm', fs: '1', to, su: subject, body }),
    outlook: 'https://outlook.live.com/mail/0/deeplink/compose?' + q({ to, subject, body }),
    mailto:
      'mailto:' +
      encodeURIComponent(to) +
      '?subject=' +
      encodeURIComponent(subject) +
      (body ? '&body=' + encodeURIComponent(body) : ''),
  };
}

/**
 * Write a reply, then send it from the broker's own email (Gmail, Outlook or the device's mail app).
 * Nothing is sent by Emirate08. Opening a reply marks the enquiry as replied.
 */
function ReplyDialog({ enquiry: e, onClose, onSent }) {
  const { toast } = useFeedback();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [openFor, setOpenFor] = useState(null);

  // Fresh draft each time the dialog opens for an enquiry.
  if (e && openFor !== e.id) {
    const u = currentUser();
    const first = (e.name || '').split(' ')[0];
    setOpenFor(e.id);
    setSubject(replySubject(e));
    const about = e.propertyTitle ? ` about ${e.propertyTitle}` : '';
    setMessage([`Hello ${first || 'there'},`, '', `Thank you for your enquiry${about}.`, '', 'Best regards,', u?.name || ''].join('\n').trim());
  }
  if (!e && openFor !== null) setOpenFor(null);

  const opened = () => {
    if (e.status !== 'replied') setEnquiryStatus(e.id, 'replied');
    onSent();
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`To: ${e.email}\nSubject: ${subject}\n\n${message}`);
      toast('Reply copied');
    } catch {
      toast('Could not copy. Select the text and copy it instead.');
    }
  };
  const links = e ? composeLinks(e, subject, message) : null;

  return (
    <Modal open={!!e} onClose={onClose} labelledBy="reply-title" panelClassName="sm:max-w-[560px]">
      {e && (
        <>
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <h2 id="reply-title" className="h4">
                Reply to {e.name}
              </h2>
              <p className="mt-0.5 truncate text-xs text-muted">{e.email}</p>
            </div>
            <button type="button" className="btn btn-ghost h-9 w-9 shrink-0 px-0" onClick={onClose} aria-label="Close">
              <Icon name="x-lg" />
            </button>
          </div>
          <div className="grid gap-3.5 p-5">
            <Field id="reply-subject" label="Subject">
              <input
                id="reply-subject"
                name="subject"
                className="input"
                value={subject}
                onChange={(ev) => setSubject(ev.target.value)}
              />
            </Field>
            <Field id="reply-msg" label="Message">
              <textarea
                id="reply-msg"
                name="message"
                className="textarea"
                rows={8}
                value={message}
                onChange={(ev) => setMessage(ev.target.value)}
              />
            </Field>
            <p className="text-2xs text-muted">
              Your reply opens in your own email, ready to send, and the enquiry is marked as replied.
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              <a className="btn btn-dark" href={links.gmail} target="_blank" rel="noopener" onClick={opened}>
                <Icon name="google" />
                Gmail
              </a>
              <a className="btn btn-outline" href={links.outlook} target="_blank" rel="noopener" onClick={opened}>
                <Icon name="microsoft" />
                Outlook
              </a>
              <a className="btn btn-outline" href={links.mailto} onClick={opened}>
                <Icon name="envelope" />
                Mail app
              </a>
            </div>
            <button type="button" className="link justify-self-start text-[13px]" onClick={copy}>
              Copy reply to clipboard
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
