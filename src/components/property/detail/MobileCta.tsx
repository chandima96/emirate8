'use client';

import { useEffect } from 'react';
import { Icon } from '@/components/ui/Icon';
import { contactBroker, waLink } from '@/components/broker/ContactButtons';
import { useEnquiry } from '@/components/providers/EnquiryProvider';
import { digits } from '@/lib/utils';

/** Fixed contact bar on small screens (Email · Call · WhatsApp). Not rendered in preview or for closed listings. */
export function MobileCta({ listing: l, brokers }) {
  const { openEnquiry } = useEnquiry();
  const b = brokers.length === 1 ? contactBroker(brokers[0], l) : null;

  /* Lifts toasts and the footer above the bar while it is on screen */
  useEffect(() => {
    document.body.classList.add('has-mobile-cta');
    return () => document.body.classList.remove('has-mobile-cta');
  }, []);

  return (
    <div className="mobile-cta lg:hidden">
      <button
        type="button"
        className="btn btn-dark flex-1"
        onClick={() => openEnquiry({ kind: 'message', listing: l })}
      >
        <Icon name="envelope" />
        {b ? 'Email' : 'Enquire'}
      </button>
      {!b && (
        <a className="btn btn-outline flex-1" href="#listed-by">
          View brokers
        </a>
      )}
      {b?.phone && (
        <a className="btn btn-outline flex-1" href={`tel:+${digits(b.phone)}`}>
          <Icon name="telephone" />
          Call
        </a>
      )}
      {b?.whatsapp && (
        <a className="btn btn-outline cbtn-wa flex-1" href={waLink(b, l)} target="_blank" rel="noopener">
          <Icon name="whatsapp" />
          WhatsApp
        </a>
      )}
    </div>
  );
}
