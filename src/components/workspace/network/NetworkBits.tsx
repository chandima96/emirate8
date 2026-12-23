'use client';

import { isAgencyViewer } from '@/lib/memberType';

import { Fragment, useCallback, useState } from 'react';
import Link from 'next/link';
import { Modal } from '@/components/ui/Modal';
import { Icon } from '@/components/ui/Icon';
import { useFeedback } from '@/components/providers/FeedbackProvider';
import { currentUser, fmtPrice, fmtSpecs, listingUrl, log, network } from '@/lib/store';
import { excludeFromFeed, inFeed, includeInFeed, useFeed } from '@/lib/feedClient';
import { isInFeed } from '@/lib/propertyFeed';
import { copyText } from '@/lib/share';
import { cx } from '@/lib/utils';

/* Shared broker-network renderers (old network.js: permitBadge, specLine, selectBtn, card, contact modal). */

export const netUrl = (id) => '/network/' + encodeURIComponent(id);
export const agencyOf = (n) => n.broker?.agencyName || (n.developerName ? 'Developer' : 'Independent broker');

/** Who to contact about a network record: its listing broker, or the developer for owner-direct inventory. */
export function contactOf(n) {
  const b = n.broker || {};
  const name = String(b.name || n.developerName || n.owner?.name || 'Listing team').trim();
  const words = name.split(' ').filter(Boolean);
  const initials = words.map((p) => p[0]).join('').slice(0, 2).toUpperCase();
  return { name, first: words[0] || name, initials, brn: b.brn || '', phone: String(b.phone || ''), email: String(b.email || '') };
}

export function PermitBadge({ n }) {
  return n.permitStatus === 'verified' ? (
    <span className="badge badge-ok">
      <Icon name="patch-check-fill" className="h-3 w-3" />
      Permit listed
    </span>
  ) : (
    <span className="badge badge-warn">
      <Icon name="clock" className="h-3 w-3" />
      Permit pending
    </span>
  );
}

export function SpecLine({ n }) {
  return fmtSpecs(n).map((s, i) => (
    <Fragment key={i}>
      {i > 0 && <span className="mx-1.5 text-line">|</span>}
      {s}
    </Fragment>
  ));
}

/** Add / remove a network property from the broker's property feed API, with toasts. */
export function useSelectToggle() {
  const { toast } = useFeedback();
  return useCallback(
    async (id) => {
      const adding = !inFeed(id);
      const ok = await (adding ? includeInFeed(id) : excludeFromFeed(id));
      if (!ok) {
        toast('Your property feed could not be updated. Try again.', { icon: 'exclamation-circle' });
        return;
      }
      toast(
        adding ? (
          <>
            Added to your property feed.{' '}
            <Link className="underline" href="/selected">
              View feed
            </Link>
          </>
        ) : (
          'Removed from your property feed.'
        ),
        { icon: adding ? 'plus-circle' : 'dash-circle' },
      );
    },
    [toast],
  );
}

/** Feed toggle for independent brokers; renders nothing for accounts without the feed API. */
export function SelectButton({ n, small = undefined, className = undefined, onToggle }) {
  const feed = useFeed();
  if (feed.status !== 'ready' || isAgencyViewer(currentUser())) return null;
  const on = isInFeed(feed.config, n.id);
  return (
    <button
      type="button"
      className={cx('btn', small && 'btn-sm', className, on ? 'btn-dark' : 'btn-outline')}
      aria-pressed={on}
      onClick={() => onToggle(n.id, n)}
      title={on ? 'In your property feed — click to remove' : 'Add to your property feed'}
    >
      <Icon name={on ? 'broadcast' : 'plus-lg'} />
      {on ? 'In feed' : 'Add to feed'}
    </button>
  );
}

export function NetworkCard({ n, bulk = undefined, bulkChecked = undefined, onBulk = undefined, onContact, onToggle, developer = false }) {
  const feed = useFeed();
  const selected = isInFeed(feed.config, n.id);
  const href = developer ? listingUrl(n) : netUrl(n.id);
  const contactName = n.broker?.name || n.developerName || 'Developer';
  return (
    <article className="card group flex flex-col overflow-hidden">
      <div className="relative aspect-[4/3] overflow-hidden bg-mist">
        <Link href={href} tabIndex={-1} aria-hidden="true">
          <img src={n.images?.[0] || n.featured || ''} alt="" className="img-cover zoom-img" loading="lazy" />
        </Link>
        {bulk && (
          <label className="absolute top-3 left-3 flex h-8 w-8 cursor-pointer items-center justify-center rounded bg-white/95 shadow-card">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#04022e]"
              aria-label={'Choose ' + n.title + ' to add to your feed'}
              disabled={selected}
              checked={!selected && !!bulkChecked}
              onChange={(e) => onBulk(n.id, e.target.checked)}
            />
          </label>
        )}
        <span className="demo-tag absolute bottom-3 left-3">Illustrative photo</span>
        <span className="absolute top-3 right-3 rounded-sm bg-white/95 px-1.5 py-0.5 text-2xs font-semibold text-ink">
          {n.purpose === 'rent' ? 'For rent' : 'For sale'}
        </span>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <p className="font-display text-[17px] font-semibold text-ink">{fmtPrice(n)}</p>
          {n.completion === 'offplan' && <span className="badge badge-sage">Off-plan</span>}
        </div>
        <h3 className="mt-1 text-[14px] leading-snug font-semibold text-ink">
          <Link href={href} className="hover:underline">
            {n.title}
          </Link>
        </h3>
        <p className="mt-1 flex items-center gap-1 text-xs text-muted">
          <Icon name="geo-alt" className="h-3.5 w-3.5" />
          {[n.area, n.emirate].filter(Boolean).join(', ')}
        </p>
        <p className="mt-2 text-xs text-text">
          <SpecLine n={n} />
        </p>
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-ink">{contactName}</p>
            <p className="truncate text-2xs text-muted">{developer ? 'Developer' : agencyOf(n)}</p>
          </div>
          <PermitBadge n={n} />
        </div>
        <div className="mt-3 grid grid-cols-[1fr_auto_auto] gap-2">
          <SelectButton n={n} small onToggle={onToggle} />
          <Link href={href} className="btn btn-ghost btn-sm">
            Details
          </Link>
          {!developer && <button
            type="button"
            className="btn btn-ghost btn-sm h-8 w-8 px-0"
            onClick={() => onContact(n.id)}
            aria-label={'Contact ' + contactName}
          >
            <Icon name="chat-square-text" />
          </button>}
        </div>
      </div>
    </article>
  );
}

function ContactBody({ n, onClose }) {
  const { toast } = useFeedback();
  const contact = contactOf(n);
  const first = contact.first;
  const [msg, setMsg] = useState(
    'Hello ' +
      first +
      ', I’m interested in your listing “' +
      n.title +
      '” (' +
      n.area +
      ', ' +
      fmtPrice(n) +
      ') on Emirate08. Is it still available, and are you open to co-broking? Thank you.',
  );
  const copy = () => {
    const done = () => {
      toast('Message copied. Paste it into your email or WhatsApp.');
      log('Prepared a message for ' + contact.name + ' about “' + n.title + '”', 'chat-square-text');
    };
    copyText(msg).then(done, () => {
      (document.getElementById('ct-msg') as HTMLInputElement)?.select();
      toast('Select the message and copy it manually.', { icon: 'exclamation-circle' });
    });
  };
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-2xs font-semibold tracking-[.12em] text-muted uppercase">Contact listing broker</p>
          <h2 id="ct-title" className="h3 mt-1.5">
            {contact.name}
          </h2>
          <p className="text-[13px] text-muted">
            {[agencyOf(n), contact.brn].filter(Boolean).join(' · ')}
          </p>
        </div>
        <button type="button" className="btn btn-ghost h-9 w-9 px-0" onClick={onClose} aria-label="Close">
          <Icon name="x-lg" />
        </button>
      </div>
      <div className="mt-4 rounded-lg border border-line bg-paper p-3 text-xs text-muted">
        Regarding <span className="font-semibold text-ink">{n.title}</span>
      </div>
      {(contact.phone || contact.email) && (
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {contact.phone && (
        <a className="btn btn-outline" href={'tel:' + contact.phone.replace(/\s/g, '')}>
          <Icon name="telephone" />
          {contact.phone}
        </a>
        )}
        {contact.email && (
        <a
          className="btn btn-outline"
          href={
            'mailto:' +
            contact.email +
            '?subject=' +
            encodeURIComponent('Emirate08 enquiry: ' + n.title) +
            '&body=' +
            encodeURIComponent(msg)
          }
        >
          <Icon name="envelope" />
          Email
        </a>
        )}
      </div>
      )}
      <div className="field mt-4">
        <label className="label" htmlFor="ct-msg">
          Message
        </label>
        <textarea id="ct-msg" className="textarea" value={msg} onChange={(e) => setMsg(e.target.value)} />
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-2xs text-muted">Copy the message and send it by email or WhatsApp.</p>
        <button type="button" className="btn btn-dark" onClick={copy}>
          <Icon name="copy" />
          Copy message
        </button>
      </div>
    </>
  );
}

/** Contact-the-listing-broker dialog. `id` is a network record id (null = closed). */
export function ContactModal({ id, onClose }) {
  const n = id ? network(id) : null;
  return (
    <Modal open={!!n} onClose={onClose} labelledBy="ct-title" panelClassName="p-6" initialFocus="a[href]">
      {n && <ContactBody key={n.id} n={n} onClose={onClose} />}
    </Modal>
  );
}
