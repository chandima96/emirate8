'use client';

import { useMemo } from 'react';
import { Icon } from '@/components/ui/Icon';
import { publicListing } from '@/lib/publicListing';
import { propertyFacts } from '@/lib/seoAgent/facts';
import { currentExtras, EXTRA_LIMITS, LIMITS, validateSeoDraft, type SeoExtras } from '@/lib/seoAgent/validate';

type Faq = { question: string; answer: string };
type Seo = { title: string; metaDescription: string; faq: Faq[]; generatedAt?: string } & Partial<
  Omit<SeoExtras, 'imageAlts'> & { imageAlts: { photo: number; alt: string; src?: string }[] }
>;

/**
 * Search & AI visibility (Marketing › Title & description). Shows the SEO title, meta description and FAQ
 * the SEO assistant wrote for this listing, lets the broker edit them, and runs the assistant again.
 * The same check the public page uses runs as they type: content that quotes a number the listing no
 * longer has (e.g. after a price change) is flagged, and the page won't show it until it's fixed.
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

  return (
    <section className="mt-6 rounded-lg border border-line p-4" aria-labelledby="seo-assistant">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-xl">
          <h3 id="seo-assistant" className="text-[15px] font-semibold text-ink">
            Search &amp; AI visibility
          </h3>
          <p className="mt-1 text-xs text-muted">
            An SEO title, meta description, FAQ, search keywords, key facts, photo descriptions and Arabic title for
            search engines and AI assistants, written only from this listing’s details. Generating SEO uses AI credits.
          </p>
        </div>
        <button type="button" className="btn btn-outline btn-sm" disabled={run.busy} onClick={generate}>
          <Icon name={run.busy ? 'hourglass-split' : 'stars'} />
          {run.busy ? 'Writing SEO…' : seo ? 'Regenerate SEO' : 'Generate SEO'}
        </button>
      </div>

      {run.error && (
        <p className="mt-3 text-[13px] text-warn" role="alert">
          {run.error}
        </p>
      )}

      {seo && (
        <div className="mt-4 space-y-4">
          {problems.length > 0 && (
            <div className="rounded-md border border-warn/40 bg-warn/5 p-3 text-[13px]" role="status">
              <p className="font-semibold text-ink">Not shown on the public page until this is fixed or regenerated:</p>
              <ul className="mt-1 list-disc pl-5 text-text">
                {problems.slice(0, 5).map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          )}
          <label className="field block">
            <span className="label">
              SEO title <span className="opt">{(seo.title || '').length} / {LIMITS.title[1]}</span>
            </span>
            <input className="input" value={seo.title || ''} maxLength={LIMITS.title[1]} onChange={(e) => setSeo({ title: e.target.value })} />
          </label>
          <label className="field block">
            <span className="label">
              Meta description <span className="opt">{(seo.metaDescription || '').length} / {LIMITS.metaDescription[1]}</span>
            </span>
            <textarea
              className="textarea"
              rows={3}
              value={seo.metaDescription || ''}
              maxLength={LIMITS.metaDescription[1]}
              onChange={(e) => setSeo({ metaDescription: e.target.value })}
            />
          </label>
          <fieldset>
            <legend className="label">Questions buyers ask ({(seo.faq || []).length} / {LIMITS.faq[1]})</legend>
            <div className="mt-2 space-y-3">
              {(seo.faq || []).map((f, i) => (
                <div key={i} className="rounded-md border border-line p-3">
                  <div className="flex items-start gap-2">
                    <input
                      className="input flex-1"
                      aria-label={`Question ${i + 1}`}
                      value={f.question}
                      maxLength={LIMITS.question[1]}
                      onChange={(e) => setFaq(i, { question: e.target.value })}
                    />
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      aria-label={`Remove question ${i + 1}`}
                      onClick={() => setSeo({ faq: seo.faq.filter((_, j) => j !== i) })}
                    >
                      <Icon name="x" />
                    </button>
                  </div>
                  <textarea
                    className="textarea mt-2"
                    rows={2}
                    aria-label={`Answer ${i + 1}`}
                    value={f.answer}
                    maxLength={LIMITS.answer[1]}
                    onChange={(e) => setFaq(i, { answer: e.target.value })}
                  />
                </div>
              ))}
            </div>
            {(seo.faq || []).length < LIMITS.faq[1] && (
              <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => setSeo({ faq: [...(seo.faq || []), { question: '', answer: '' }] })}>
                <Icon name="plus" />
                Add a question
              </button>
            )}
          </fieldset>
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
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="field block">
              <span className="label">
                Arabic SEO title <span className="opt">{(seo.titleAr || '').length} / {EXTRA_LIMITS.titleAr[1]}</span>
              </span>
              <input className="input" dir="rtl" lang="ar" value={seo.titleAr || ''} maxLength={EXTRA_LIMITS.titleAr[1]} onChange={(e) => setSeo({ titleAr: e.target.value })} />
            </label>
            <label className="field block">
              <span className="label">
                Arabic meta description <span className="opt">{(seo.metaDescriptionAr || '').length} / {EXTRA_LIMITS.metaDescriptionAr[1]}</span>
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
          {(seo.imageAlts || []).length > 0 && (
            <details className="text-[13px]">
              <summary className="cursor-pointer font-semibold text-ink">Photo descriptions for search and screen readers ({seo.imageAlts.length})</summary>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-text">
                {seo.imageAlts.map((a) => (
                  <li key={a.photo} value={a.photo}>
                    {a.alt}
                  </li>
                ))}
              </ol>
              <p className="mt-1 text-xs text-muted">A caption you add to a photo is used instead.</p>
            </details>
          )}
        </div>
      )}

      {(run.issues || []).length > 0 && (
        <div className="mt-4 text-[13px]">
          <p className="font-semibold text-ink">Ways to make this listing stronger</p>
          <ul className="mt-1 list-disc pl-5 text-text">
            {run.issues.map((issue: string) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
