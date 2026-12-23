'use client';

import { userMessage } from '@/lib/userError';
import { useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { readAiResponse } from '@/components/ai/AiCredits';
import { brokerFacts } from '@/lib/seoAgent/facts';
import { LIMITS, validateSeoDraft } from '@/lib/seoAgent/validate';

type Faq = { question: string; answer: string };
type Seo = { title: string; metaDescription: string; faq: Faq[]; generatedAt?: string };
type Copy = { headline: string; intro: string };

/**
 * Search & AI visibility for a broker or agency portfolio (Visibility & Optimization), the profile
 * counterpart of the listing editor's SEO assistant. Shows the SEO title, meta description and FAQ the
 * SEO assistant wrote from the profile, lets the member edit them, and runs the assistant again. The
 * content is saved on the draft as `seo` and goes live with Publish. The check the public page uses runs
 * as they type: text that quotes a number the profile doesn't have is flagged, and the page won't show it.
 *
 * The same run also writes an SEO-optimised professional headline and short introduction (brokers and
 * agencies alike). They are offered as a suggestion; `onCopy` puts them into the Identity fields only
 * when the member chooses to.
 *
 * `profile` is the draft as the public page shows it (privacy choices applied); `agency` is the agency
 * dashboard.
 */
export function ProfileSeo({
  seo,
  profile,
  agency,
  onChange,
  onCopy,
  confirm,
}: {
  seo: Seo | null;
  profile: any;
  agency: boolean;
  onChange: (seo: Seo) => void;
  onCopy: (copy: Copy) => void;
  confirm: (o: { title: string; body: string; ok: string; cancel: string }) => Promise<boolean>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [issues, setIssues] = useState<string[]>([]);
  const [copy, setCopy] = useState<Copy | null>(null);
  // `profile.type` is 'developer' on a developer portfolio (brokerFromUser), which also counts as a company here.
  const developer = profile?.type === 'developer';
  const facts = useMemo(() => brokerFacts({ ...profile, type: developer ? 'developer' : agency ? 'agency' : 'broker' }), [profile, agency, developer]);
  const problems = useMemo(() => (seo ? validateSeoDraft({ ...seo, faq: seo.faq || [], issues: [] }, facts) : []), [seo, facts]);
  const setSeo = (patch: Partial<Seo>) => onChange({ title: '', metaDescription: '', faq: [], ...seo, ...patch });
  const setFaq = (i: number, patch: Partial<Faq>) => setSeo({ faq: (seo?.faq || []).map((f, j) => (i === j ? { ...f, ...patch } : f)) });

  const generate = async () => {
    if (
      seo &&
      !(await confirm({
        title: 'Write the SEO content again?',
        body: 'The SEO title, meta description and FAQ below will be replaced.',
        ok: 'Generate SEO',
        cancel: 'Keep it',
      }))
    )
      return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/profile-seo', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ profile }),
      });
      const out = await readAiResponse(response);
      if (!response.ok) throw new Error(out.error || 'SEO could not be written.');
      onChange(out.seo);
      setIssues(Array.isArray(out.issues) ? out.issues : []);
      setCopy(out.copy?.headline && out.copy?.intro ? out.copy : null);
    } catch (e) {
      setError(userMessage(e, 'SEO could not be written.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <p className="sub-h" id="profile-seo">
        Search &amp; AI visibility
      </p>
      <div className="field">
        <p className="hint" style={{ marginTop: 0 }}>
          An SEO title, meta description and FAQ for search engines and AI assistants, written only from this
          {developer ? ' company’s' : agency ? ' agency’s' : ' profile’s'} details, like the SEO on your listings, plus an SEO-optimised
          professional headline and short introduction you can apply to Identity. It goes live when you publish.
          Generating SEO uses AI credits.
        </p>
        <div className="media-actions">
          <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={generate}>
            <Icon name={busy ? 'hourglass-split' : 'stars'} />
            {busy ? 'Writing SEO…' : seo ? 'Regenerate SEO' : 'Generate SEO'}
          </button>
        </div>
        {error && (
          <p className="hint" style={{ color: 'var(--warn)' }} role="alert">
            {error}
          </p>
        )}
      </div>

      {copy && (
        <div className="field" role="status" style={{ border: '1px solid var(--line)', borderRadius: 8, padding: 12 }}>
          <p className="hint" style={{ marginTop: 0, fontWeight: 600 }}>
            SEO-optimised headline and short introduction
          </p>
          <p className="label" style={{ marginBottom: 2 }}>Professional headline</p>
          <p className="hint" style={{ marginTop: 0 }}>{copy.headline}</p>
          <p className="label" style={{ marginBottom: 2 }}>Short introduction</p>
          <p className="hint" style={{ marginTop: 0 }}>{copy.intro}</p>
          <div className="media-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                onCopy(copy);
                setCopy(null);
              }}
            >
              <Icon name="check2" />
              Use these in Identity
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCopy(null)}>
              Keep mine
            </button>
          </div>
        </div>
      )}

      {seo && (
        <>
          {problems.length > 0 && (
            <div className="field" role="status">
              <p className="hint" style={{ color: 'var(--warn)', fontWeight: 600 }}>
                Not shown on the public page until this is fixed or regenerated:
              </p>
              <ul className="hint" style={{ listStyle: 'disc', paddingLeft: 20 }}>
                {problems.slice(0, 5).map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="field">
            <label className="label" htmlFor="seo-title">
              SEO title <span className="opt">{(seo.title || '').length} / {LIMITS.title[1]}</span>
            </label>
            <input id="seo-title" className="input" value={seo.title || ''} maxLength={LIMITS.title[1]} onChange={(e) => setSeo({ title: e.target.value })} />
          </div>
          <div className="field">
            <label className="label" htmlFor="seo-meta">
              Meta description <span className="opt">{(seo.metaDescription || '').length} / {LIMITS.metaDescription[1]}</span>
            </label>
            <textarea
              id="seo-meta"
              className="textarea"
              rows={3}
              value={seo.metaDescription || ''}
              maxLength={LIMITS.metaDescription[1]}
              onChange={(e) => setSeo({ metaDescription: e.target.value })}
            />
          </div>
          <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="label">
              Questions clients ask ({(seo.faq || []).length} / {LIMITS.faq[1]})
            </legend>
            {(seo.faq || []).map((f, i) => (
              <div key={i} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: 12, marginTop: 8 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                  <input
                    className="input"
                    style={{ flex: 1 }}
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
                  className="textarea"
                  style={{ marginTop: 8 }}
                  rows={2}
                  aria-label={`Answer ${i + 1}`}
                  value={f.answer}
                  maxLength={LIMITS.answer[1]}
                  onChange={(e) => setFaq(i, { answer: e.target.value })}
                />
              </div>
            ))}
            {(seo.faq || []).length < LIMITS.faq[1] && (
              <button type="button" className="btn btn-outline btn-sm" style={{ marginTop: 10 }} onClick={() => setSeo({ faq: [...(seo.faq || []), { question: '', answer: '' }] })}>
                <Icon name="plus" />
                Add a question
              </button>
            )}
          </fieldset>
        </>
      )}

      {issues.length > 0 && (
        <div className="field">
          <p className="hint" style={{ fontWeight: 600 }}>
            Ways to make this profile stronger
          </p>
          <ul className="hint" style={{ listStyle: 'disc', paddingLeft: 20 }}>
            {issues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
