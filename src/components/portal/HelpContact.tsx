'use client';

import { useEffect, useRef, useState } from 'react';
import { Field, invalidProps } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { EMAIL_MAX, isValidEmail } from '@/lib/utils';

const TOPICS = ['Searching & saving', 'Broker or agency account', 'Listing a property', 'Something else'];
const BLANK = { name: '', email: '', topic: TOPICS[0], msg: '', website: '' };

/** Help centre contact form. Posts to /api/contact, which emails the team inbox. */
export function HelpContact() {
  const [v, setV] = useState(BLANK);
  const [err, setErr] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [failure, setFailure] = useState('');
  const doneRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (status === 'sent') doneRef.current?.focus();
  }, [status]);

  const change = (k: keyof typeof BLANK) => (e) => {
    setV((s) => ({ ...s, [k]: e.target.value }));
    setErr((s) => ({ ...s, [k]: '' }));
  };
  const emailError = (value: string) => {
    const t = value.trim();
    if (!t) return 'This field is required.';
    if (!isValidEmail(t)) return 'Enter a valid email address, like name@example.com.';
    return '';
  };
  const submit = async (e) => {
    e.preventDefault();
    if (status === 'sending') return;
    const next: Record<string, string> = {};
    if (!v.name.trim()) next.name = 'This field is required.';
    const emailErr = emailError(v.email);
    if (emailErr) next.email = emailErr;
    if (!v.msg.trim()) next.msg = 'This field is required.';
    setErr(next);
    setFailure('');
    if (Object.keys(next).length) return;

    setStatus('sending');
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: v.name, email: v.email, topic: v.topic, message: v.msg, website: v.website, page: window.location.pathname }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.fields) setErr(data.fields);
        setFailure(data.error || 'We couldn’t send your message. Please try again.');
        setStatus('idle');
        return;
      }
      setStatus('sent');
    } catch {
      setFailure('We couldn’t reach the server. Check your connection and try again.');
      setStatus('idle');
    }
  };

  if (status === 'sent')
    return (
      <div className="py-2" tabIndex={-1} ref={doneRef}>
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-sage">
          <Icon name="check-lg" className="h-5 w-5 text-ink" />
        </span>
        <p className="mt-3 font-display text-[16px] font-semibold text-ink">Thanks — message sent</p>
        <p className="mt-1 text-[13px] text-muted">We’ll reply to {v.email.trim()} as soon as we can.</p>
        <button
          type="button"
          className="tlink mt-4 text-[13px]"
          onClick={() => {
            setV(BLANK);
            setStatus('idle');
          }}
        >
          Send another message
        </button>
      </div>
    );

  const sending = status === 'sending';
  return (
    <form className="mt-5 grid gap-3.5" noValidate onSubmit={submit} aria-busy={sending}>
      <Field id="hc-name" label="Name" error={err.name}>
        <input
          id="hc-name"
          className="input"
          required
          maxLength={100}
          autoComplete="name"
          value={v.name}
          onChange={change('name')}
          {...invalidProps('hc-name', err.name)}
        />
      </Field>
      <Field id="hc-email" label="Email" error={err.email}>
        <input
          id="hc-email"
          type="email"
          className="input"
          required
          maxLength={EMAIL_MAX}
          autoComplete="email"
          inputMode="email"
          value={v.email}
          onChange={change('email')}
          onBlur={() => v.email.trim() && setErr((s) => ({ ...s, email: emailError(v.email) }))}
          {...invalidProps('hc-email', err.email)}
        />
      </Field>
      <Field id="hc-topic" label="Topic">
        <select id="hc-topic" className="select" value={v.topic} onChange={change('topic')}>
          {TOPICS.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </Field>
      <Field id="hc-msg" label="Message" error={err.msg}>
        <textarea
          id="hc-msg"
          className="textarea"
          required
          maxLength={5000}
          value={v.msg}
          onChange={change('msg')}
          {...invalidProps('hc-msg', err.msg)}
        />
      </Field>
      {/* Honeypot: hidden from people and assistive tech; bots that fill it are ignored. */}
      <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, overflow: 'hidden' }}>
        <label htmlFor="hc-website">Website</label>
        <input id="hc-website" tabIndex={-1} autoComplete="off" value={v.website} onChange={change('website')} />
      </div>
      {failure && (
        <p role="alert" className="text-[13px] text-danger">
          {failure}
        </p>
      )}
      <button type="submit" className="btn btn-dark btn-lg w-full" disabled={sending}>
        {sending ? 'Sending…' : 'Send message'}
      </button>
    </form>
  );
}
