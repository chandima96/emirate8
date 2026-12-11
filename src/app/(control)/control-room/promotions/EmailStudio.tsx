'use client';

import { useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { EMAIL_THEMES, MERGE_TAGS, promotionEmail, type EmailTheme, type PromotionEmailDesign } from '@/lib/promotionEmail';

export type EmailSource = {
  subject: string;
  body: string;
  headline: string;
  summary: string;
  scope: string;
  code: string;
  link: string;
  endsAt: string | null;
  design: PromotionEmailDesign;
};

/* ------------------------------------------------------------------------------------------- */
/* Preview                                                                                      */
/* ------------------------------------------------------------------------------------------- */

/** Inbox row + rendered email, exactly as the server sends it. */
export function EmailPreview({ source, compact = false }: { source: EmailSource; compact?: boolean }) {
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [view, setView] = useState<'html' | 'text'>('html');
  const [name, setName] = useState('Sara Ahmed');
  const [height, setHeight] = useState(640);
  const email = useMemo(
    () =>
      promotionEmail({
        name,
        subject: source.subject,
        body: source.body,
        headline: source.headline || 'Untitled offer',
        summary: source.summary,
        scope: source.scope,
        code: source.code,
        link: source.link,
        endsAt: source.endsAt ? new Date(source.endsAt) : null,
        design: source.design,
      }),
    [name, source],
  );
  // Links open in a new tab instead of inside the frame.
  const srcDoc = email.html.replace('<head>', '<head><base target="_blank">');

  return (
    <div className="rounded-xl border border-line bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
        <div className="flex gap-1" role="group" aria-label="Preview format">
          {(['html', 'text'] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} className={`btn btn-sm ${view === v ? 'btn-dark' : 'btn-outline'}`} onClick={() => setView(v)}>
              {v === 'html' ? 'Designed' : 'Plain text'}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {!compact && (
            <label className="flex items-center gap-1.5 text-xs text-muted">
              Preview as
              <input className="input h-8 w-28 py-1 text-xs" value={name} onChange={(e) => setName(e.target.value)} aria-label="Recipient name for preview" />
            </label>
          )}
          <div className="flex gap-1" role="group" aria-label="Preview width">
            {(['desktop', 'mobile'] as const).map((d) => (
              <button
                key={d}
                type="button"
                title={d === 'desktop' ? 'Desktop width' : 'Phone width'}
                aria-pressed={device === d}
                className={`btn btn-sm ${device === d ? 'btn-dark' : 'btn-outline'}`}
                onClick={() => setDevice(d)}
              >
                <Icon name={d === 'desktop' ? 'laptop' : 'phone'} />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Inbox row: how the email appears in the list before it is opened. */}
      <div className="flex items-start gap-3 border-b border-line px-4 py-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-ink font-display text-sm font-semibold text-white">E8</span>
        <div className="min-w-0 text-sm">
          <p className="flex items-center gap-2">
            <span className="font-semibold">Emirate08</span>
            <span className="text-xs text-muted">to {name.trim() || 'recipient'}</span>
          </p>
          <p className="truncate font-semibold">{email.subject || <span className="text-muted">No subject yet</span>}</p>
          <p className="truncate text-xs text-muted">{email.preheader}</p>
        </div>
      </div>

      <div className="bg-paper p-3">
        {view === 'html' ? (
          <iframe
            title="Email preview"
            srcDoc={srcDoc}
            sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
            className="mx-auto block rounded-lg border border-line bg-white transition-[width] duration-300"
            style={{ width: device === 'mobile' ? 375 : '100%', maxWidth: '100%', height }}
            onLoad={(e) => {
              const doc = e.currentTarget.contentDocument;
              if (doc) setHeight(Math.max(320, doc.documentElement.scrollHeight + 4));
            }}
          />
        ) : (
          <pre
            className="mx-auto max-w-full overflow-auto rounded-lg border border-line bg-white p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap"
            style={{ width: device === 'mobile' ? 375 : '100%' }}
          >
            {email.text}
          </pre>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------- */
/* Editor                                                                                       */
/* ------------------------------------------------------------------------------------------- */

export function EmailStudio({
  source,
  defaults,
  onChange,
}: {
  source: EmailSource;
  defaults: { subject: string; body: string };
  onChange: (patch: { subject?: string; body?: string; design?: Partial<PromotionEmailDesign> }) => void;
}) {
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const { design } = source;
  const setDesign = (patch: Partial<PromotionEmailDesign>) => onChange({ design: patch });
  // The preview always shows something: blank fields fall back to the suggested text.
  const previewSource = { ...source, subject: source.subject || defaults.subject, body: source.body || defaults.body };

  /** Wraps the selection (or inserts at the caret) in the message box. */
  const format = (before: string, after = '', placeholder = '') => {
    const el = bodyRef.current;
    const current = source.body || '';
    const start = el?.selectionStart ?? current.length;
    const end = el?.selectionEnd ?? current.length;
    const selected = current.slice(start, end) || placeholder;
    const next = current.slice(0, start) + before + selected + after + current.slice(end);
    onChange({ body: next });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };
  const bullets = () => {
    const el = bodyRef.current;
    const current = source.body || '';
    const start = current.lastIndexOf('\n', (el?.selectionStart ?? current.length) - 1) + 1;
    const end = el?.selectionEnd ?? current.length;
    const block = current.slice(start, end) || 'First point';
    const listed = block
      .split('\n')
      .map((l) => (/^\s*[-*•]\s+/.test(l) ? l : `- ${l}`))
      .join('\n');
    onChange({ body: current.slice(0, start) + listed + current.slice(end) });
  };

  const highlights = design.highlights;
  const setHighlight = (i: number, value: string) => setDesign({ highlights: highlights.map((h, j) => (j === i ? value : h)) });

  return (
    <div className="grid gap-5 lg:col-span-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="space-y-4 text-sm">
        <div className="flex items-center justify-between gap-3">
          <p className="font-semibold">Email</p>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={!!source.subject && !!source.body}
            title="Fill blank fields with the suggested text so you can edit it"
            onClick={() => onChange({ subject: source.subject || defaults.subject, body: source.body || defaults.body })}
          >
            <Icon name="magic" /> Use suggestion
          </button>
        </div>

        <label className="block">
          <span className="text-xs font-semibold text-muted">Subject line</span>
          <input className="input mt-1" placeholder={defaults.subject} value={source.subject} maxLength={150} onChange={(e) => onChange({ subject: e.target.value })} />
          <span className={`mt-1 block text-2xs ${(source.subject || defaults.subject).length > 70 ? 'text-danger' : 'text-muted'}`}>
            {(source.subject || defaults.subject).length}/70 recommended so it isn’t cut off in the inbox
          </span>
        </label>

        <label className="block">
          <span className="text-xs font-semibold text-muted">Preview text</span>
          <input
            className="input mt-1"
            placeholder={`${source.summary} — ${source.headline || 'headline'}`}
            value={design.preheader}
            maxLength={150}
            onChange={(e) => setDesign({ preheader: e.target.value })}
          />
          <span className="mt-1 block text-2xs text-muted">The grey line shown after the subject in most inboxes.</span>
        </label>

        <div>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <span className="text-xs font-semibold text-muted">Message</span>
            <div className="flex flex-wrap gap-1">
              <button type="button" className="btn btn-outline btn-sm" title="Bold" onClick={() => format('**', '**', 'bold text')}>
                <Icon name="type-bold" />
              </button>
              <button type="button" className="btn btn-outline btn-sm" title="Link" onClick={() => format('[', '](https://)', 'link text')}>
                <Icon name="link-45deg" />
              </button>
              <button type="button" className="btn btn-outline btn-sm" title="Bullet list" onClick={bullets}>
                <Icon name="list-ul" />
              </button>
            </div>
          </div>
          <textarea
            ref={bodyRef}
            className="input mt-1 min-h-[180px] font-[inherit]"
            placeholder={defaults.body}
            value={source.body}
            maxLength={5000}
            onChange={(e) => onChange({ body: e.target.value })}
          />
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="text-2xs text-muted">Insert:</span>
            {MERGE_TAGS.map((tag) => (
              <button key={tag} type="button" className="rounded-md border border-line bg-mist px-1.5 py-0.5 font-mono text-2xs hover:border-ink/40" onClick={() => format(tag)}>
                {tag}
              </button>
            ))}
          </div>
          <p className="mt-1 text-2xs text-muted">Blank line = new paragraph. **bold**, [text](https://…) and lines starting with “- ” become a list.</p>
        </div>

        <div>
          <span className="text-xs font-semibold text-muted">Highlights (checklist under the message)</span>
          <div className="mt-1 space-y-2">
            {highlights.map((h, i) => (
              <div key={i} className="flex gap-2">
                <input className="input" value={h} maxLength={120} placeholder="e.g. Unlimited listings on Gold" onChange={(e) => setHighlight(i, e.target.value)} />
                <button type="button" className="btn btn-outline btn-sm shrink-0" title="Remove" onClick={() => setDesign({ highlights: highlights.filter((_, j) => j !== i) })}>
                  <Icon name="x-lg" />
                </button>
              </div>
            ))}
            {highlights.length < 6 && (
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setDesign({ highlights: [...highlights, ''] })}>
                <Icon name="plus-lg" /> Add highlight
              </button>
            )}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-semibold text-muted">Button label</span>
            <input className="input mt-1" placeholder="Claim the offer" value={design.ctaLabel} maxLength={40} onChange={(e) => setDesign({ ctaLabel: e.target.value })} />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-muted">Banner label</span>
            <input className="input mt-1" placeholder={source.summary} value={design.eyebrow} maxLength={60} onChange={(e) => setDesign({ eyebrow: e.target.value })} />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-xs font-semibold text-muted">Sign-off</span>
            <input className="input mt-1" placeholder="Leave blank for none" value={design.signOff} maxLength={80} onChange={(e) => setDesign({ signOff: e.target.value })} />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <div className="flex items-center gap-2" role="group" aria-label="Colour theme">
            <span className="text-xs font-semibold text-muted">Theme</span>
            {(Object.keys(EMAIL_THEMES) as EmailTheme[]).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={design.theme === key}
                title={EMAIL_THEMES[key].label}
                className={`size-7 rounded-full border-2 ${design.theme === key ? 'border-ink ring-2 ring-ink/20' : 'border-line'}`}
                style={{ background: EMAIL_THEMES[key].bg }}
                onClick={() => setDesign({ theme: key })}
              >
                <span className="sr-only">{EMAIL_THEMES[key].label}</span>
              </button>
            ))}
          </div>
          <label className="check">
            <input type="checkbox" checked={design.showBanner} onChange={(e) => setDesign({ showBanner: e.target.checked })} />
            <span>Offer banner</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={design.showCode} onChange={(e) => setDesign({ showCode: e.target.checked })} />
            <span>Show code</span>
          </label>
        </div>
      </div>

      <div className="xl:sticky xl:top-4 xl:self-start">
        <p className="mb-2 flex items-center gap-2 text-xs font-semibold text-muted">
          <Icon name="eye" /> Live preview
        </p>
        <EmailPreview source={previewSource} />
      </div>
    </div>
  );
}
