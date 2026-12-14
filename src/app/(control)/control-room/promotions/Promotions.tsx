'use client';

import { userMessage } from '@/lib/userError';
import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { ControlCardGridBones } from '@/components/workspace/PageSkeletons';
import {
  AUDIENCE_LABEL,
  PROMO_AUDIENCES,
  PROMO_TIERS,
  TIER_LABEL,
  offerScope,
  offerSummary,
  promotionLink,
  type PlanTier,
  type PromotionKind,
  type PublicPromotion,
} from '@/config/promotions';
import type { AccountPlanAudience } from '@/config/plans';
import { DEFAULT_EMAIL_DESIGN, readEmailDesign, type PromotionEmailDesign } from '@/lib/promotionEmail';
import { EmailPreview, EmailStudio, type EmailSource } from './EmailStudio';

type Promotion = PublicPromotion & {
  id: string | number;
  startsAt: string | null;
  maxRedemptions: number | null;
  redemptions: number;
  active: boolean;
  status: 'live' | 'paused' | 'scheduled' | 'ended' | 'claimed';
  campaign: string;
  emailSubject: string;
  emailBody: string;
  emailDesign: PromotionEmailDesign;
  emailsSent: number;
  lastEmailedAt: string | null;
};

type Draft = {
  id?: Promotion['id'];
  code: string;
  title: string;
  description: string;
  kind: PromotionKind;
  percentOff: string;
  months: string;
  audiences: AccountPlanAudience[];
  tiers: PlanTier[];
  startsAt: string;
  endsAt: string;
  maxRedemptions: string;
  active: boolean;
  campaign: string;
  emailSubject: string;
  emailBody: string;
  emailDesign: PromotionEmailDesign;
};

const EMPTY: Draft = {
  code: '',
  title: '',
  description: '',
  kind: 'free_months',
  percentOff: '',
  months: '',
  audiences: [],
  tiers: [],
  startsAt: '',
  endsAt: '',
  maxRedemptions: '',
  active: true,
  campaign: '',
  emailSubject: '',
  emailBody: '',
  emailDesign: DEFAULT_EMAIL_DESIGN,
};

/* One-click starting points for common offers. */
const PRESETS: Array<{ label: string; draft: Partial<Draft> }> = [
  {
    label: '6 months free · any plan · everyone',
    draft: {
      code: 'SIXFREE',
      title: '6 months free on any Emirate08 plan',
      description: 'Join Emirate08 and pay nothing for your first six months on any Bronze, Silver or Gold plan.',
      kind: 'free_months',
      months: '6',
    },
  },
  {
    label: '6 months free · agencies',
    draft: {
      code: 'AGENCY6',
      title: '6 months free for real estate agencies',
      description: 'Bring your team to Emirate08 and pay nothing for six months on any agency plan.',
      kind: 'free_months',
      months: '6',
      audiences: ['agency'],
    },
  },
  {
    label: '50% off Silver · everyone',
    draft: {
      code: 'SILVER50',
      title: 'Half price on the Silver plan',
      description: 'Get 50% off the Silver plan for your first three paid months.',
      kind: 'percent_off',
      percentOff: '50',
      months: '3',
      tiers: ['silver'],
    },
  },
];

const STATUS_BADGE: Record<Promotion['status'], string> = {
  live: 'badge-ok',
  scheduled: 'badge-warn',
  paused: 'badge-warn',
  ended: 'badge-danger',
  claimed: 'badge-danger',
};

async function request(action: string, values = {}) {
  const response = await fetch('/api/admin', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ action, ...values }),
  });
  const body = await response.json().catch(() => ({ error: `The request failed (${response.status}).` }));
  if (!response.ok || body.error) throw new Error(body.error || 'The request failed.');
  return body;
}

const dubaiDay = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Dubai' }) : '';
const prettyDay = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Dubai' }) : '';

function toDraft(promo: Promotion): Draft {
  return {
    id: promo.id,
    code: promo.code,
    title: promo.title,
    description: promo.description,
    kind: promo.kind,
    percentOff: promo.percentOff?.toString() || '',
    months: promo.months?.toString() || '',
    audiences: promo.audiences,
    tiers: promo.tiers,
    startsAt: dubaiDay(promo.startsAt),
    endsAt: dubaiDay(promo.endsAt),
    maxRedemptions: promo.maxRedemptions?.toString() || '',
    active: promo.active,
    campaign: promo.campaign,
    emailSubject: promo.emailSubject,
    emailBody: promo.emailBody,
    emailDesign: readEmailDesign(promo.emailDesign),
  };
}

function draftPreview(draft: Draft): PublicPromotion {
  return {
    code: draft.code || 'CODE',
    title: draft.title,
    description: draft.description,
    kind: draft.kind,
    percentOff: Number(draft.percentOff) || null,
    months: Number(draft.months) || null,
    audiences: draft.audiences,
    tiers: draft.tiers,
    endsAt: draft.endsAt || null,
  };
}

function defaultEmail(draft: Draft) {
  const promo = draftPreview(draft);
  return {
    subject: `${offerSummary(promo)}: ${draft.title}`.slice(0, 150),
    body: `${draft.description || draft.title}\n\nThe offer applies to ${offerScope(promo)}. Create your account, choose your plan and the offer is applied automatically at checkout.`,
  };
}

function emailSource(
  promo: PublicPromotion,
  values: { subject: string; body: string; design: PromotionEmailDesign },
  siteUrl: string,
  campaign?: string,
): EmailSource {
  return {
    ...values,
    headline: promo.title,
    summary: offerSummary(promo),
    scope: offerScope(promo),
    code: promo.code,
    link: promotionLink(siteUrl || (typeof window !== 'undefined' ? window.location.origin : ''), promo.code, 'email', campaign),
    endsAt: promo.endsAt ? `${promo.endsAt.slice(0, 10)}T23:59:59+04:00` : null,
  };
}

function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-outline btn-sm shrink-0"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          window.setTimeout(() => setDone(false), 1500);
        } catch {
          window.prompt('Copy this text:', text);
        }
      }}
    >
      <Icon name={done ? 'check-lg' : 'clipboard'} /> {done ? 'Copied' : label}
    </button>
  );
}

function Toggle<T extends string>({
  options,
  value,
  labels,
  onChange,
  allLabel,
}: {
  options: readonly T[];
  value: T[];
  labels: Record<T, string>;
  onChange: (next: T[]) => void;
  allLabel: string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        aria-pressed={value.length === 0}
        className={`btn btn-sm ${value.length === 0 ? 'btn-dark' : 'btn-outline'}`}
        onClick={() => onChange([])}
      >
        {allLabel}
      </button>
      {options.map((option) => {
        const on = value.includes(option);
        return (
          <button
            key={option}
            type="button"
            aria-pressed={on}
            className={`btn btn-sm ${on ? 'btn-dark' : 'btn-outline'}`}
            onClick={() => {
              const next = on ? value.filter((v) => v !== option) : [...value, option];
              onChange(next.length === options.length ? [] : next);
            }}
          >
            {labels[option]}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------------------------------- */
/* Editor                                                                                       */
/* ------------------------------------------------------------------------------------------- */

function PromotionEditor({
  initial,
  claimed,
  siteUrl,
  onSaved,
  onCancel,
}: {
  initial: Draft;
  claimed: boolean;
  siteUrl: string;
  onSaved: (promotion: Promotion) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(initial);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const preview = draftPreview(draft);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const email = defaultEmail(draft);
      const body = await request('save-promotion', {
        ...draft,
        emailSubject: draft.emailSubject || email.subject,
        emailBody: draft.emailBody || email.body,
      });
      onSaved(body.promotion);
    } catch (err) {
      setError(userMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="rounded-xl border border-line bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">{draft.id ? 'Edit offer' : 'New offer'}</p>
          <h3 className="mt-2 font-display text-xl font-semibold">{draft.title || 'Untitled offer'}</h3>
          <p className="mt-1 text-sm text-muted">
            {offerSummary(preview)} · {offerScope(preview)}
          </p>
        </div>
        {!draft.id && (
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((preset) => (
              <button key={preset.label} type="button" className="btn btn-outline btn-sm" onClick={() => setDraft({ ...EMPTY, ...preset.draft })}>
                <Icon name="magic" /> {preset.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <label className="block text-sm">
          <span className="font-semibold">Offer code</span>
          <input
            className="input mt-1.5 uppercase"
            value={draft.code}
            maxLength={32}
            placeholder="SIXFREE"
            disabled={claimed}
            onChange={(e) => set({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '') })}
          />
          <span className="mt-1 block text-xs text-muted">
            {claimed ? 'Locked: this offer has been claimed.' : 'Part of the link. Letters, numbers and dashes.'}
          </span>
        </label>
        <label className="block text-sm">
          <span className="font-semibold">Headline</span>
          <input className="input mt-1.5" value={draft.title} maxLength={80} onChange={(e) => set({ title: e.target.value })} />
          <span className="mt-1 block text-xs text-muted">Shown on the offer page and in the email.</span>
        </label>
        <label className="block text-sm lg:col-span-2">
          <span className="font-semibold">Description</span>
          <textarea className="input mt-1.5 min-h-[72px]" value={draft.description} maxLength={500} onChange={(e) => set({ description: e.target.value })} />
        </label>

        <fieldset className="text-sm">
          <legend className="font-semibold">Offer type</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" aria-pressed={draft.kind === 'free_months'} className={`btn btn-sm ${draft.kind === 'free_months' ? 'btn-dark' : 'btn-outline'}`} onClick={() => set({ kind: 'free_months' })}>
              Free months
            </button>
            <button type="button" aria-pressed={draft.kind === 'percent_off'} className={`btn btn-sm ${draft.kind === 'percent_off' ? 'btn-dark' : 'btn-outline'}`} onClick={() => set({ kind: 'percent_off' })}>
              Percentage off
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-3">
            {draft.kind === 'percent_off' && (
              <label className="block">
                <span className="text-xs text-muted">Discount (%)</span>
                <input className="input mt-1 w-28" type="number" min={1} max={100} value={draft.percentOff} onChange={(e) => set({ percentOff: e.target.value })} />
              </label>
            )}
            <label className="block">
              <span className="text-xs text-muted">{draft.kind === 'free_months' ? 'Free months' : 'For how many paid months (blank = always)'}</span>
              <input className="input mt-1 w-28" type="number" min={1} max={36} value={draft.months} onChange={(e) => set({ months: e.target.value })} />
            </label>
          </div>
          <p className="mt-2 text-xs text-muted">
            {draft.kind === 'free_months'
              ? 'New members’ standard 30-day trial counts as the first free month.'
              : 'The discount starts after the 30-day trial and applies to each monthly invoice.'}
          </p>
        </fieldset>

        <div className="space-y-4 text-sm">
          <div>
            <p className="font-semibold">Account types</p>
            <div className="mt-2">
              <Toggle options={PROMO_AUDIENCES} value={draft.audiences} labels={AUDIENCE_LABEL} onChange={(audiences) => set({ audiences })} allLabel="Any user type" />
            </div>
          </div>
          <div>
            <p className="font-semibold">Plans</p>
            <div className="mt-2">
              <Toggle options={PROMO_TIERS} value={draft.tiers} labels={TIER_LABEL} onChange={(tiers) => set({ tiers })} allLabel="Any plan" />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3 lg:col-span-2">
          <label className="block">
            <span className="font-semibold">Starts</span>
            <input className="input mt-1.5" type="date" value={draft.startsAt} onChange={(e) => set({ startsAt: e.target.value })} />
          </label>
          <label className="block">
            <span className="font-semibold">Ends</span>
            <input className="input mt-1.5" type="date" value={draft.endsAt} onChange={(e) => set({ endsAt: e.target.value })} />
          </label>
          <label className="block">
            <span className="font-semibold">Claim limit</span>
            <input className="input mt-1.5" type="number" min={1} placeholder="No limit" value={draft.maxRedemptions} onChange={(e) => set({ maxRedemptions: e.target.value })} />
          </label>
          <label className="block">
            <span className="font-semibold">Campaign name</span>
            <input
              className="input mt-1.5"
              placeholder={draft.code.toLowerCase() || 'spring-2027'}
              value={draft.campaign}
              onChange={(e) => set({ campaign: e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '') })}
            />
          </label>
          <label className="check col-span-2 mt-6 self-start sm:col-span-1">
            <input type="checkbox" checked={draft.active} onChange={(e) => set({ active: e.target.checked })} />
            <span>Active (accepting sign-ups)</span>
          </label>
        </div>

        <div className="border-t border-line pt-5 lg:col-span-2">
          <EmailStudio
            source={emailSource(preview, { subject: draft.emailSubject, body: draft.emailBody, design: draft.emailDesign }, siteUrl, draft.campaign || undefined)}
            defaults={defaultEmail(draft)}
            onChange={({ subject, body, design }) =>
              setDraft((d) => ({
                ...d,
                ...(subject !== undefined ? { emailSubject: subject } : {}),
                ...(body !== undefined ? { emailBody: body } : {}),
                ...(design ? { emailDesign: { ...d.emailDesign, ...design } } : {}),
              }))
            }
          />
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-5 rounded-lg border border-danger/20 bg-danger-soft px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <button type="button" className="btn btn-outline" onClick={onCancel}>
          Cancel
        </button>
        <button className="btn btn-dark" disabled={saving}>
          {saving ? 'Saving…' : draft.id ? 'Save offer' : 'Create offer'}
        </button>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------------------------------- */
/* Share: links, ad copy and email                                                              */
/* ------------------------------------------------------------------------------------------- */

function AdLine({ label, text, max }: { label: string; text: string; max: number }) {
  const over = text.length > max;
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border border-line px-3 py-2">
      <div className="min-w-0">
        <p className="text-2xs font-semibold tracking-wide text-muted uppercase">
          {label} · <span className={over ? 'text-danger' : ''}>{text.length}/{max}</span>
        </p>
        <p className="mt-0.5 text-sm break-words">{text}</p>
      </div>
      <CopyButton text={text} />
    </div>
  );
}

function SharePanel({ promo, siteUrl, onSent, onEdit }: { promo: Promotion; siteUrl: string; onSent: () => void; onEdit: () => void }) {
  const campaign = promo.campaign || undefined;
  const links = [
    { channel: 'link' as const, label: 'Direct link', icon: 'link-45deg', hint: 'WhatsApp, social posts, anywhere.' },
    { channel: 'email' as const, label: 'Email', icon: 'envelope', hint: 'utm_source=newsletter · utm_medium=email' },
    { channel: 'google' as const, label: 'Google Ads', icon: 'google', hint: 'Final URL · utm_source=google · utm_medium=cpc' },
    { channel: 'meta' as const, label: 'Meta Ads', icon: 'meta', hint: 'Website URL · utm_source=facebook · utm_medium=paid_social' },
  ];
  const summary = offerSummary(promo);
  const google = {
    headlines: [summary.replace(/^./, (c) => c.toUpperCase()), 'Emirate08 for UAE Brokers', `Code ${promo.code}`].map((h) => h.slice(0, 40)),
    descriptions: [
      `${summary.replace(/^./, (c) => c.toUpperCase())} on ${offerScope(promo)}. Sign up in minutes.`,
      'List properties, grow your broker network and use AI listing tools on Emirate08.',
    ],
  };
  const meta = {
    primary: `${promo.title}. ${promo.description || `${summary} on ${offerScope(promo)}.`}`,
    headline: `${summary.replace(/^./, (c) => c.toUpperCase())} on Emirate08`,
  };

  const [segments, setSegments] = useState<string[]>([]);
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [recipients, setRecipients] = useState('');
  const [sending, setSending] = useState<'' | 'test' | 'send'>('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    request('promotion-recipients')
      .then((body) => setCounts(body.counts))
      .catch(() => setCounts({}));
  }, []);
  const manualCount = useMemo(() => new Set(recipients.split(/[\s,;]+/).filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))).size, [recipients]);
  const estimated = manualCount + segments.reduce((sum, s) => sum + (counts?.[s] || 0), 0);

  const send = async (test: boolean) => {
    if (!test && !window.confirm(`Send “${promo.emailSubject}” to about ${estimated.toLocaleString()} recipient(s)?`)) return;
    setSending(test ? 'test' : 'send');
    setMessage(null);
    try {
      const body = await request('send-promotion-email', { id: promo.id, test, segments, recipients });
      setMessage({
        ok: !body.failed?.length,
        text: `${test ? 'Test sent to your email.' : `Sent to ${body.sent.toLocaleString()} recipient(s).`}${body.failed?.length ? ` ${body.failed.length} failed: ${body.failed.slice(0, 5).join(', ')}` : ''}`,
      });
      if (!test) {
        setRecipients('');
        onSent();
      }
    } catch (err) {
      setMessage({ ok: false, text: userMessage(err) });
    } finally {
      setSending('');
    }
  };

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <section className="rounded-xl border border-line bg-white p-6">
        <p className="eyebrow">Links</p>
        <h3 className="mt-2 font-display text-xl font-semibold">Share {promo.code}</h3>
        <p className="mt-1 text-sm text-muted">
          Each link opens the offer page and tags visits for Google Analytics. Sign-ups from it get the offer at checkout.
        </p>
        <div className="mt-5 space-y-3">
          {links.map((item) => {
            const url = promotionLink(siteUrl, promo.code, item.channel, campaign);
            return (
              <div key={item.channel} className="rounded-lg border border-line p-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="flex items-center gap-2 text-sm font-semibold">
                    <Icon name={item.icon} /> {item.label}
                  </p>
                  <div className="flex gap-2">
                    {item.channel === 'link' && (
                      <a className="btn btn-outline btn-sm" href={url} target="_blank" rel="noopener noreferrer">
                        <Icon name="box-arrow-up-right" /> Open
                      </a>
                    )}
                    <CopyButton text={url} />
                  </div>
                </div>
                <p className="mt-2 truncate font-mono text-xs text-muted" title={url}>
                  {url}
                </p>
                <p className="mt-1 text-2xs text-muted">{item.hint}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="rounded-xl border border-line bg-white p-6">
        <p className="eyebrow">Ad copy</p>
        <h3 className="mt-2 font-display text-xl font-semibold">Suggested text</h3>
        <p className="mt-1 text-sm text-muted">Google limits headlines to 30 and descriptions to 90 characters. Edit in the ad tool if a line is over.</p>
        <p className="mt-5 flex items-center gap-2 text-sm font-semibold">
          <Icon name="google" /> Google responsive search ad
        </p>
        <div className="mt-2 space-y-2">
          {google.headlines.map((text, i) => (
            <AdLine key={`h${i}`} label={`Headline ${i + 1}`} text={text} max={30} />
          ))}
          {google.descriptions.map((text, i) => (
            <AdLine key={`d${i}`} label={`Description ${i + 1}`} text={text} max={90} />
          ))}
        </div>
        <p className="mt-5 flex items-center gap-2 text-sm font-semibold">
          <Icon name="meta" /> Meta ad
        </p>
        <div className="mt-2 space-y-2">
          <AdLine label="Primary text" text={meta.primary} max={125} />
          <AdLine label="Headline" text={meta.headline} max={40} />
        </div>
      </section>

      <section className="rounded-xl border border-line bg-white p-6 xl:col-span-2">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="eyebrow">Email</p>
            <h3 className="mt-2 font-display text-xl font-semibold">{promo.emailSubject || 'No subject yet'}</h3>
            <p className="mt-1 text-sm text-muted">
              {promo.emailsSent ? `Sent ${promo.emailsSent.toLocaleString()} so far · last ${prettyDay(promo.lastEmailedAt)}` : 'Not sent yet.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-outline btn-sm" onClick={onEdit}>
              <Icon name="pencil" /> Edit email
            </button>
            <button type="button" className="btn btn-outline btn-sm" disabled={!!sending} onClick={() => send(true)}>
              <Icon name="send" /> {sending === 'test' ? 'Sending…' : 'Send test to me'}
            </button>
          </div>
        </div>
        {promo.emailSubject && promo.emailBody ? (
          <div className="mt-4">
            <EmailPreview
              compact
              source={emailSource(promo, { subject: promo.emailSubject, body: promo.emailBody, design: readEmailDesign(promo.emailDesign) }, siteUrl, promo.campaign || undefined)}
            />
          </div>
        ) : (
          <p className="mt-4 rounded-lg bg-mist px-4 py-3 text-sm text-muted">Write the email before sending it.</p>
        )}
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div className="space-y-2 text-sm">
            <p className="font-semibold">Audiences</p>
            {[
              ['waitlist', 'Waitlist sign-ups'],
              ['opted-in', 'Buyer accounts opted in to product news'],
            ].map(([id, label]) => (
              <label key={id} className="check">
                <input
                  type="checkbox"
                  checked={segments.includes(id)}
                  onChange={(e) => setSegments((s) => (e.target.checked ? [...s, id] : s.filter((x) => x !== id)))}
                />
                <span>
                  {label} <span className="text-muted">({counts ? (counts[id] ?? 0).toLocaleString() : '…'})</span>
                </span>
              </label>
            ))}
            <p className="text-xs text-muted">Only people who signed up for updates. Members who turned off product news are left out.</p>
          </div>
          <label className="block text-sm">
            <span className="font-semibold">Other recipients</span>
            <textarea
              className="input mt-1.5 min-h-[96px]"
              placeholder="name@agency.ae, another@broker.ae"
              value={recipients}
              onChange={(e) => setRecipients(e.target.value)}
            />
            <span className="mt-1 block text-xs text-muted">Separate with commas or new lines. Only add people who agreed to hear from you.</span>
          </label>
        </div>
        {message && (
          <p
            role={message.ok ? 'status' : 'alert'}
            className={`mt-4 rounded-lg px-4 py-3 text-sm ${message.ok ? 'border border-sage/30 bg-sage/10' : 'border border-danger/20 bg-danger-soft text-danger'}`}
          >
            {message.text}
          </p>
        )}
        <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
          <span className="text-sm text-muted">About {estimated.toLocaleString()} recipient(s)</span>
          <button
            type="button"
            className="btn btn-dark"
            disabled={!!sending || !estimated || promo.status !== 'live'}
            title={promo.status !== 'live' ? 'Only live offers can be emailed.' : undefined}
            onClick={() => send(false)}
          >
            <Icon name="envelope" /> {sending === 'send' ? 'Sending…' : 'Send email'}
          </button>
        </div>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------- */
/* Section                                                                                      */
/* ------------------------------------------------------------------------------------------- */

export function Promotions() {
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [siteUrl, setSiteUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<Draft | null>(null);
  const [sharing, setSharing] = useState<Promotion['id'] | null>(null);

  const apply = (body: { promotions: Promotion[]; siteUrl?: string }) => {
    setPromotions(body.promotions);
    setSiteUrl(body.siteUrl || window.location.origin);
  };
  const load = async () => {
    try {
      apply(await request('promotions'));
    } catch (err) {
      setError(userMessage(err));
    }
  };
  useEffect(() => {
    let alive = true;
    request('promotions')
      .then((body) => alive && apply(body))
      .catch((err) => alive && setError(userMessage(err)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const act = async (action: string, values: Record<string, unknown>, done: string) => {
    setError('');
    setNotice('');
    try {
      await request(action, values);
      setNotice(done);
      await load();
    } catch (err) {
      setError(userMessage(err));
    }
  };

  // After saving, the offer stays open on its share panel so its links are ready to copy.
  const saved = async (promotion: Promotion) => {
    setEditing(null);
    setNotice(`Offer ${promotion.code} saved.`);
    await load();
    setSharing(promotion.id);
  };

  return (
    <section className="mt-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Marketing</p>
          <h2 className="mt-2 font-display text-2xl font-semibold">Membership offers</h2>
          <p className="mt-2 text-sm text-muted">
            Create offers, then share them by email or as the landing link for Google and Meta ads. The offer is applied at
            Stripe checkout.
          </p>
        </div>
        {!editing && (
          <button
            className="btn btn-dark"
            onClick={() => {
              setSharing(null);
              setEditing({ ...EMPTY });
            }}
          >
            <Icon name="plus-lg" /> New offer
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-lg border border-sage/30 bg-sage/10 px-4 py-3 text-sm">
          {notice}
        </p>
      )}

      {/* New offers open at the top; existing offers expand in place below. */}
      {editing && editing.id == null && (
        <PromotionEditor
          key="new"
          initial={editing}
          claimed={false}
          siteUrl={siteUrl}
          onCancel={() => setEditing(null)}
          onSaved={saved}
        />
      )}

      {loading ? (
        <ControlCardGridBones count={3} label="Loading offers…" className="grid gap-5 md:grid-cols-2 xl:grid-cols-3" />
      ) : promotions.length === 0 && !editing ? (
        <div className="rounded-xl border border-dashed border-line bg-white p-10 text-center">
          <Icon name="gift" className="text-2xl text-muted" />
          <p className="mt-3 font-semibold">No offers yet</p>
          <p className="mt-1 text-sm text-muted">Start from a template such as “6 months free” or “50% off Silver”.</p>
          <button className="btn btn-dark mt-5" onClick={() => setEditing({ ...EMPTY })}>
            <Icon name="plus-lg" /> New offer
          </button>
        </div>
      ) : (
        <ul className="space-y-3">
          {promotions.map((promo) => {
            const isEditing = editing?.id === promo.id;
            const open = sharing === promo.id || isEditing;
            const toggle = () => {
              setEditing(null);
              setSharing(open ? null : promo.id);
            };
            return (
              <li key={promo.id} className={`rounded-xl border bg-white transition-shadow ${open ? 'border-ink/30 shadow-card' : 'border-line'}`}>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
                  <button
                    type="button"
                    className="flex min-w-[240px] flex-1 items-center gap-3 text-left"
                    aria-expanded={open}
                    aria-controls={`offer-${promo.id}`}
                    onClick={toggle}
                  >
                    <Icon name="chevron-right" className={`shrink-0 text-muted transition-transform ${open ? 'rotate-90' : ''}`} />
                    <span className="min-w-0">
                      <span className="block font-semibold">{promo.title}</span>
                      <span className="block text-xs text-muted">
                        <span className="font-mono">{promo.code}</span> · {offerSummary(promo)} · <span className="first-letter:uppercase">{offerScope(promo)}</span>
                      </span>
                    </span>
                  </button>
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted">
                    <span>
                      <Icon name="calendar-event" /> {promo.startsAt ? prettyDay(promo.startsAt) : 'Now'} – {promo.endsAt ? prettyDay(promo.endsAt) : 'No end'}
                    </span>
                    <span className="tabular-nums">
                      <Icon name="people" /> {promo.redemptions.toLocaleString()}
                      {promo.maxRedemptions ? ` / ${promo.maxRedemptions.toLocaleString()}` : ''} claimed
                    </span>
                    <span className={`badge capitalize ${STATUS_BADGE[promo.status]}`}>{promo.status}</span>
                  </div>
                  <div className="ml-auto flex gap-2">
                    <button className={`btn btn-sm ${sharing === promo.id ? 'btn-dark' : 'btn-outline'}`} onClick={() => {
                      setEditing(null);
                      setSharing(sharing === promo.id ? null : promo.id);
                    }}>
                      <Icon name="share" /> Share
                    </button>
                    <button
                      className={`btn btn-sm ${isEditing ? 'btn-dark' : 'btn-outline'}`}
                      onClick={() => {
                        setSharing(null);
                        setEditing(isEditing ? null : toDraft(promo));
                      }}
                    >
                      <Icon name="pencil" /> Edit
                    </button>
                    <button
                      className="btn btn-outline btn-sm"
                      onClick={() =>
                        act('save-promotion', { ...toDraft(promo), active: !promo.active }, promo.active ? `${promo.code} paused.` : `${promo.code} resumed.`)
                      }
                    >
                      {promo.active ? 'Pause' : 'Resume'}
                    </button>
                    {promo.redemptions === 0 && (
                      <button
                        className="btn btn-outline btn-sm text-danger"
                        onClick={() => {
                          if (window.confirm(`Delete offer ${promo.code}? Links to it will stop working.`)) {
                            if (open) {
                              setSharing(null);
                              setEditing(null);
                            }
                            void act('delete-promotion', { id: promo.id }, `${promo.code} deleted.`);
                          }
                        }}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
                {open && (
                  <div id={`offer-${promo.id}`} className="offer-expand border-t border-line bg-paper/60 p-4 sm:p-5">
                    {isEditing ? (
                      <PromotionEditor
                        key={String(promo.id)}
                        initial={editing!}
                        claimed={promo.redemptions > 0}
                        siteUrl={siteUrl}
                        onCancel={() => setEditing(null)}
                        onSaved={saved}
                      />
                    ) : (
                      <SharePanel
                        key={String(promo.id)}
                        promo={promo}
                        siteUrl={siteUrl}
                        onSent={load}
                        onEdit={() => {
                          setSharing(null);
                          setEditing(toDraft(promo));
                        }}
                      />
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
