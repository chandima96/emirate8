'use client';

import { useMemo, type ReactNode } from 'react';
import { Icon } from '@/components/ui/Icon';
import { publicListing } from '@/lib/publicListing';
import { propertyFacts } from '@/lib/seoAgent/facts';
import { SITE_URL } from '@/lib/siteUrl';
import { currentExtras, EXTRA_LIMITS, LIMITS, validateSeoDraft, type SeoExtras } from '@/lib/seoAgent/validate';

type Faq = { question: string; answer: string };
type Seo = { title: string; metaDescription: string; faq: Faq[]; generatedAt?: string } & Partial<
  Omit<SeoExtras, 'imageAlts'> & { imageAlts: { photo: number; alt: string; src?: string }[] }
>;

/** Character count with a small meter: green inside the recommended range, amber outside it. */
function Count({ value, range }: { value: string; range: readonly [number, number] }) {
  const n = (value || '').length;
  const ok = n >= range[0] && n <= range[1];
  return (
    <span
      className={'ml-auto inline-flex items-center gap-1.5 text-2xs font-medium tabular-nums ' + (ok ? 'text-ok' : n ? 'text-warn' : 'text-muted')}
      title={`${n} characters. Recommended ${range[0]}–${range[1]}, so search engines show it in full.`}
    >
      <span className="relative h-1 w-10 overflow-hidden rounded-full bg-line" aria-hidden="true">
        <span className={'absolute inset-y-0 left-0 rounded-full ' + (ok ? 'bg-ok' : 'bg-warn')} style={{ width: Math.min(100, (n / range[1]) * 100) + '%' }} />
      </span>
      {n} / {range[1]} characters
      {!ok && n > 0 && <span className="font-normal">· aim for {range[0]}+</span>}
    </span>
  );
}

function Card({ icon, title, hint, children }: { icon: string; title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,.04)]">
      <div className="mb-3 flex items-start gap-2.5">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-mist text-[13px] text-ink" aria-hidden="true">
          <Icon name={icon} />
        </span>
        <div className="min-w-0">
          <h4 className="text-[13.5px] font-semibold leading-7 text-ink">{title}</h4>
          {hint && <p className="-mt-0.5 text-xs text-muted">{hint}</p>}
        </div>
      </div>
      {children}
    </div>
  );
}

/**
 * Search & AI visibility (Marketing step, its own section after Title & description). Shows the SEO title,
 * meta description and FAQ the SEO assistant wrote for this listing, lets the broker edit them, and runs the
 * assistant again. The same check the public page uses runs as they type: content that quotes a number the
 * listing no longer has (e.g. after a price change) is flagged, and the page won't show it until it's fixed.
 */
export function SeoAssistant({ ed }) {
  const l = ed.L;
  const seo: Seo | null = l.seo && typeof l.seo === 'object' ? l.seo : null;
  const run = ed.seo || {};
  const facts = useMemo(() => propertyFacts(publicListing(l)), [l]);
  const problems = useMemo(() => (seo ? validateSeoDraft({ ...seo, faq: seo.faq || [], issues: [] }, facts) : []), [seo, facts]);
  // Extras are checked one by one: anything quoting details the listing no longer has is left off the page.
  const shown = useMemo(() => (seo ? currentExtras(seo, facts) : {}), [seo, facts]);
  const hiddenFacts = (seo?.keyFacts || []).filter((f) => f.trim() && !shown.keyFacts?.includes(f.trim()));
  const keywordList = seo?.keywords ? [seo.keywords.primary, ...(seo.keywords.secondary || [])].filter(Boolean) : [];
  const setSeo = (patch: Partial<Seo>) => ed.set('seo', { ...seo, ...patch });
  const setFaq = (i: number, patch: Partial<Faq>) => setSeo({ faq: (seo?.faq || []).map((f, j) => (i === j ? { ...f, ...patch } : f)) });
  const host = SITE_URL.replace(/^https?:\/\//, '');
  const slug = l.slug || l.id || 'your-listing';
  const generated = seo?.generatedAt ? new Date(seo.generatedAt) : null;

  const generate = async () => {
    if (
      seo &&
      !(await ed.confirm({
        title: 'Write the SEO content again?',
        body: 'The SEO title, meta description, FAQ, keywords, key facts and Arabic title below will be replaced.' + (ed.suggestSeoFields ? ' You can review the suggested listing title and description in their fields.' : ''),
        ok: 'Generate SEO',
        cancel: 'Keep it',
      }))
    )
      return;
    run.run?.();
  };

  const button = (
    <button type="button" className={'btn btn-sm ' + (seo ? 'btn-outline' : 'btn-dark')} disabled={run.busy} onClick={generate}>
      <Icon name={run.busy ? 'hourglass-split' : seo ? 'arrow-repeat' : 'stars'} />
      {run.busy ? 'Writing SEO…' : seo ? 'Regenerate' : 'Generate SEO'}
    </button>
  );

  return (
    <div className="space-y-4" aria-busy={run.busy || undefined}>
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-[14rem] flex-1 text-xs leading-relaxed text-muted">
          How this listing appears in Google and AI assistants — written only from this listing’s details. Generating uses AI credits.
        </p>
        {seo && !run.busy && (
          <span className={'inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-2xs font-semibold ' + (problems.length ? 'bg-warn/10 text-warn' : 'bg-ok-soft text-ok')}>
            <Icon name={problems.length ? 'exclamation-triangle-fill' : 'check-circle-fill'} />
            {problems.length ? 'Needs attention' : generated && !isNaN(+generated) ? 'Ready · ' + generated.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'Ready'}
          </span>
        )}
        {button}
      </div>

      {run.error && (
        <p className="flex items-start gap-2 rounded-lg border border-warn/40 bg-warn/5 px-3 py-2 text-[13px] text-ink" role="alert">
          <Icon name="exclamation-triangle-fill" className="mt-0.5 text-warn" />
          {run.error}
        </p>
      )}

      {!seo && run.busy && (
        <div className="space-y-2.5 rounded-xl border border-line bg-white p-4" aria-hidden="true">
          {[72, 100, 88, 54].map((w, i) => (
            <span key={i} className="block h-3 animate-pulse rounded bg-mist motion-reduce:animate-none" style={{ width: w + '%' }} />
          ))}
        </div>
      )}

      {!seo && !run.busy && (
        <div className="rounded-xl border border-dashed border-line bg-mist/40 px-4 py-5 text-center">
          <span className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-white text-[#4f46e5] shadow-sm" aria-hidden="true">
            <Icon name="search" />
          </span>
          <p className="mt-2 text-[13.5px] font-semibold text-ink">No SEO content yet</p>
          <p className="mx-auto mt-1 max-w-md text-xs text-muted">
            Generate an SEO title, meta description, buyer FAQ, keywords, key facts, photo descriptions and an Arabic title.
          </p>
        </div>
      )}

      {seo && (
        <>
          {problems.length > 0 && (
            <div className="rounded-xl border border-warn/40 bg-warn/5 p-3 text-[13px]" role="status">
              <p className="font-semibold text-ink">Not shown on the public page until this is fixed or regenerated:</p>
              <ul className="mt-1 list-disc pl-5 text-text">
                {problems.slice(0, 5).map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          )}

          <Card icon="google" title="Search result" hint="Preview of how the listing can appear in search results.">
            <div className="mb-4 rounded-lg bg-mist/60 p-3" aria-hidden="true">
              <p className="truncate text-2xs text-muted">{host} › property › {slug}</p>
              <p className="mt-0.5 line-clamp-1 text-[15px] font-medium leading-snug text-[#1a0dab]">{seo.title || 'SEO title'}</p>
              <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-text">{seo.metaDescription || 'Meta description'}</p>
            </div>
            <div className="space-y-3">
              <label className="field block">
                <span className="label flex items-center">
                  SEO title <Count value={seo.title} range={LIMITS.title} />
                </span>
                <input className="input" value={seo.title || ''} maxLength={LIMITS.title[1]} onChange={(e) => setSeo({ title: e.target.value })} />
              </label>
              <label className="field block">
                <span className="label flex items-center">
                  Meta description <Count value={seo.metaDescription} range={LIMITS.metaDescription} />
                </span>
                <textarea
                  className="textarea"
                  rows={3}
                  value={seo.metaDescription || ''}
                  maxLength={LIMITS.metaDescription[1]}
                  onChange={(e) => setSeo({ metaDescription: e.target.value })}
                />
              </label>
            </div>
          </Card>

          <Card icon="patch-question" title={`Questions buyers ask · ${(seo.faq || []).length} / ${LIMITS.faq[1]}`} hint="Shown on the listing page and read by AI assistants.">
            <ol className="space-y-2.5">
              {(seo.faq || []).map((f, i) => (
                <li key={i} className="rounded-lg border border-line p-3">
                  <div className="flex items-start gap-2">
                    <span className="mt-2 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-mist text-2xs font-semibold text-ink" aria-hidden="true">
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1 space-y-2">
                      <input
                        className="input font-medium"
                        aria-label={`Question ${i + 1}`}
                        placeholder="Question"
                        value={f.question}
                        maxLength={LIMITS.question[1]}
                        onChange={(e) => setFaq(i, { question: e.target.value })}
                      />
                      <textarea
                        className="textarea"
                        rows={2}
                        aria-label={`Answer ${i + 1}`}
                        placeholder="Answer"
                        value={f.answer}
                        maxLength={LIMITS.answer[1]}
                        onChange={(e) => setFaq(i, { answer: e.target.value })}
                      />
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      aria-label={`Remove question ${i + 1}`}
                      title="Remove question"
                      onClick={() => setSeo({ faq: seo.faq.filter((_, j) => j !== i) })}
                    >
                      <Icon name="trash3" />
                    </button>
                  </div>
                </li>
              ))}
            </ol>
            {(seo.faq || []).length < LIMITS.faq[1] && (
              <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => setSeo({ faq: [...(seo.faq || []), { question: '', answer: '' }] })}>
                <Icon name="plus" />
                Add a question
              </button>
            )}
          </Card>

          <Card icon="tags" title="Keywords & key facts">
            <div className="space-y-3">
              <label className="field block">
                <span className="label">
                  Search keywords <span className="opt">first is the main phrase, separated by commas</span>
                </span>
                <input
                  className="input"
                  value={keywordList.join(', ')}
                  onChange={(e) => {
                    const [primary = '', ...secondary] = e.target.value.split(',').map((k) => k.trimStart());
                    setSeo({ keywords: { primary, secondary } });
                  }}
                />
              </label>
              {keywordList.length > 0 && (
                <ul className="-mt-1 flex flex-wrap gap-1.5" aria-label="Keywords">
                  {keywordList.map((k, i) => (
                    <li key={k + i} className={'rounded-full px-2.5 py-0.5 text-2xs font-medium ' + (i === 0 ? 'bg-[#ecebff] text-[#4338a8]' : 'bg-mist text-text')}>
                      {i === 0 && <span className="sr-only">Main phrase: </span>}
                      {k}
                    </li>
                  ))}
                </ul>
              )}
              <label className="field block">
                <span className="label">
                  Key facts <span className="opt">one per line, shown on the page and quoted by AI assistants</span>
                </span>
                <textarea
                  className="textarea"
                  rows={Math.min(8, Math.max(3, (seo.keyFacts || []).length + 1))}
                  value={(seo.keyFacts || []).join('\n')}
                  onChange={(e) => setSeo({ keyFacts: e.target.value.split('\n').slice(0, EXTRA_LIMITS.keyFacts[1]) })}
                />
                {hiddenFacts.length > 0 && (
                  <span className="mt-1 block text-xs text-warn">
                    {hiddenFacts.length === 1 ? '1 key fact quotes' : `${hiddenFacts.length} key facts quote`} details this listing no longer has and
                    won’t be shown.
                  </span>
                )}
              </label>
            </div>
          </Card>

          <Card icon="translate" title="Arabic search snippet">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="field block">
                <span className="label flex items-center">
                  Arabic SEO title <Count value={seo.titleAr || ''} range={EXTRA_LIMITS.titleAr} />
                </span>
                <input className="input" dir="rtl" lang="ar" value={seo.titleAr || ''} maxLength={EXTRA_LIMITS.titleAr[1]} onChange={(e) => setSeo({ titleAr: e.target.value })} />
              </label>
              <label className="field block">
                <span className="label flex items-center">
                  Arabic meta description <Count value={seo.metaDescriptionAr || ''} range={EXTRA_LIMITS.metaDescriptionAr} />
                </span>
                <textarea
                  className="textarea"
                  dir="rtl"
                  lang="ar"
                  rows={2}
                  value={seo.metaDescriptionAr || ''}
                  maxLength={EXTRA_LIMITS.metaDescriptionAr[1]}
                  onChange={(e) => setSeo({ metaDescriptionAr: e.target.value })}
                />
              </label>
            </div>
          </Card>

          {(seo.imageAlts || []).length > 0 && (
            <details className="group rounded-xl border border-line bg-white px-4 py-3 text-[13px]">
              <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold text-ink [&::-webkit-details-marker]:hidden">
                <Icon name="images" className="text-muted" />
                Photo descriptions ({seo.imageAlts.length})
                <Icon name="chevron-down" className="ml-auto text-xs transition-transform group-open:rotate-180 motion-reduce:transition-none" />
              </summary>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-text">
                {seo.imageAlts.map((a) => (
                  <li key={a.photo} value={a.photo}>
                    {a.alt}
                  </li>
                ))}
              </ol>
              <p className="mt-2 text-xs text-muted">For search and screen readers. A caption you add to a photo is used instead.</p>
            </details>
          )}
        </>
      )}

      {(run.issues || []).length > 0 && (
        <div className="rounded-xl border border-[#dcdff6] bg-[#f6f6ff] p-4 text-[13px]">
          <p className="flex items-center gap-2 font-semibold text-ink">
            <Icon name="lightbulb" className="text-[#4f46e5]" />
            Ways to make this listing stronger
          </p>
          <ul className="mt-2 space-y-1.5 text-text">
            {run.issues.map((issue: string) => (
              <li key={issue} className="flex gap-2">
                <Icon name="arrow-right-short" className="mt-0.5 shrink-0 text-muted" />
                {issue}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
