'use client';

import { Icon } from '@/components/ui/Icon';
import { Avatar, VerifiedBadge } from '@/components/broker/Avatar';
import { contactBroker, waLink } from '@/components/broker/ContactButtons';
import { useEnquiry } from '@/components/providers/EnquiryProvider';
import { brokerUrl } from '@/lib/store';
import { digits } from '@/lib/utils';
import { PLink, inertProps, isClosed } from './shared';

/** 04e — sticky contact card: broker, Contact / Call / WhatsApp, viewing request, portfolio link. */
export function ContactSidebar({ listing: l, brokers, preview }) {
  const { openEnquiry } = useEnquiry();
  const single = brokers.length === 1 ? contactBroker(brokers[0], l) : null;
  const directContact = single || (l.contactOverride ? contactBroker({}, l) : null);
  const closed = isClosed(l);
  const inert = inertProps(preview);
  const enquire = (kind) => (preview ? inert : { onClick: () => openEnquiry({ kind, listing: l }) });

  return (
    <aside className="space-y-4 lg:sticky lg:top-[92px] lg:self-start" aria-label="Property contacts">
      <div className="card p-5">
        <ul className="grid gap-3">
          {brokers.map((b) => (
            <li key={b.id ?? b.slug ?? b.name}>
              <PLink preview={preview} href={brokerUrl(b)} className="flex items-center gap-3">
                <Avatar person={b} size={48} />
                <div className="min-w-0">
                  <p className="font-display text-[16px] font-semibold text-ink hover:underline">{b.name}</p>
                  <p className="text-xs text-muted">{b.title || 'Real estate broker'}</p>
                  <VerifiedBadge broker={b} />
                </div>
              </PLink>
            </li>
          ))}
        </ul>
        {!closed && (
          <>
            <button type="button" className="btn btn-dark btn-lg mt-4 w-full" {...enquire('message')}>
              <Icon name="envelope" />
              {single ? 'Contact the broker' : 'Enquire about this property'}
            </button>
            {(directContact?.phone || directContact?.whatsapp) && (
              <div className="mt-2 grid auto-cols-fr grid-flow-col gap-2">
                {directContact.phone && (
                  <a
                    className="btn btn-outline"
                    href={preview ? '#' : `tel:+${digits(directContact.phone)}`}
                    {...inert}
                  >
                    <Icon name="telephone" />
                    {single ? 'Call' : 'Call listing contact'}
                  </a>
                )}
                {directContact.whatsapp && (
                  <a
                    className="btn btn-outline cbtn-wa"
                    href={preview ? '#' : waLink(directContact, l)}
                    {...(preview ? inert : { target: '_blank', rel: 'noopener' })}
                  >
                    <Icon name="whatsapp" />
                    {single ? 'WhatsApp' : 'WhatsApp listing contact'}
                  </a>
                )}
              </div>
            )}
          </>
        )}
      </div>
      {!closed && (
        <div className="rounded-lg bg-sage-soft p-5">
          <p className="font-display text-[15px] font-semibold text-ink">Visit with the broker</p>
          <p className="mt-1 text-[13px] leading-[1.55] text-text">
            Choose a day that suits you and the broker will confirm a viewing time.
          </p>
          <button
            type="button"
            className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink underline underline-offset-4"
            {...enquire('viewing')}
          >
            <Icon name="calendar-check" className="h-4 w-4" />
            Request a viewing
          </button>
        </div>
      )}
      {single ? (
        <div className="rounded-lg bg-mist p-5">
          <p className="font-display text-[15px] font-semibold text-ink">
            More from {(single.name || '').split(' ')[0] || 'this broker'}
          </p>
          <p className="mt-1 text-[13px] leading-[1.55] text-text">
            See every active listing, credentials and the communities this broker covers.
          </p>
          <PLink
            preview={preview}
            href={brokerUrl(single)}
            className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink underline underline-offset-4"
          >
            View broker portfolio
            <Icon name="arrow-right" className="h-3.5 w-3.5" />
          </PLink>
        </div>
      ) : (
        <PLink preview={preview} href="#listed-by" className="btn btn-outline w-full">
          View broker contact details
        </PLink>
      )}
    </aside>
  );
}
