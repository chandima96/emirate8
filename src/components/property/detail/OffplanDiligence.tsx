import { Icon } from '@/components/ui/Icon';
import { fmtDate } from '@/lib/listingFormat';

/**
 * 04c′ — off-plan due diligence (B6): developer-reported construction progress, the handover date history,
 * and the project and escrow references. References show “Verified by Emirate08 on [date]” only after staff
 * checked them (Properties.offplanVerification); otherwise they are labelled as supplied and not verified.
 * Nothing here implies a DLD endorsement.
 */
export function OffplanDiligence({ listing: l }) {
  if (l.completion !== 'offplan') return null;
  const progress = l.constructionProgress && Number.isFinite(Number(l.constructionProgress.pct)) ? l.constructionProgress : null;
  const pct = progress ? Math.max(0, Math.min(100, Number(progress.pct))) : null;
  const history = (Array.isArray(l.handoverHistory) ? l.handoverHistory : []).filter((h) => h?.handover);
  const verified = l.offplanVerification?.verifiedAt ? l.offplanVerification : null;
  const project = verified?.projectNumber || l.projectNumber || '';
  const escrow = verified?.escrowReference || l.escrowRef || '';
  if (pct == null && history.length < 2 && !project && !escrow) return null;
  const moved = history.length > 1;

  return (
    <section className="mt-8" aria-labelledby="h-dd">
      <h2 id="h-dd" className="h3">
        Off-plan due diligence
      </h2>
      <p className="mt-1 text-[13px] text-muted">
        What the developer and listing broker report about this project. Check the details with the developer before you pay.
      </p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {pct != null && (
          <div className="rounded-lg border border-line bg-white p-4">
            <p className="text-[13px] font-semibold text-ink">Construction progress</p>
            <p className="mt-1 font-display text-[24px] font-semibold text-ink">{Math.round(pct * 10) / 10}%</p>
            <div
              className="mt-2 h-2 overflow-hidden rounded-full bg-mist"
              role="progressbar"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Construction progress"
            >
              <span className="block h-full bg-ink" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-2 text-xs text-muted">
              Developer-reported{progress.source ? ` · ${progress.source}` : ''}
              {progress.date ? ` · updated ${fmtDate(progress.date)}` : ''}. Not verified by Emirate08.
            </p>
          </div>
        )}
        {history.length > 0 && (
          <div className="rounded-lg border border-line bg-white p-4">
            <p className="text-[13px] font-semibold text-ink">Handover date</p>
            <p className="mt-1 font-display text-[18px] font-semibold text-ink">{history[history.length - 1].handover}</p>
            {moved ? (
              <>
                <p className="mt-1 text-xs text-muted">
                  Changed {history.length - 1} time{history.length === 2 ? '' : 's'} since first listed.
                </p>
                <ol className="mt-2 space-y-1 text-[13px]">
                  {[...history].reverse().map((h, i) => (
                    <li key={i} className={i ? 'text-muted line-through decoration-line' : 'text-ink'}>
                      {h.handover} <span className="text-xs text-muted no-underline">· {h.at ? `from ${fmtDate(h.at)}` : ''}</span>
                    </li>
                  ))}
                </ol>
              </>
            ) : (
              <p className="mt-1 text-xs text-muted">Unchanged since {history[0].at ? fmtDate(history[0].at) : 'first listed'}.</p>
            )}
          </div>
        )}
        {(project || escrow) && (
          <div className="rounded-lg border border-line bg-white p-4 md:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[13px] font-semibold text-ink">Project and escrow references</p>
              {verified ? (
                <span className="badge badge-ok">
                  <Icon name="patch-check" className="mr-1 h-3 w-3" />
                  Verified by Emirate08 on {fmtDate(verified.verifiedAt)}
                </span>
              ) : (
                <span className="badge badge-muted">Supplied by the advertiser · not yet verified</span>
              )}
            </div>
            <dl className="mt-3 grid gap-2 text-[13px] sm:grid-cols-2">
              {project && (
                <div>
                  <dt className="text-xs text-muted">DLD project number</dt>
                  <dd className="font-semibold text-ink">{project}</dd>
                </div>
              )}
              {escrow && (
                <div>
                  <dt className="text-xs text-muted">Escrow account</dt>
                  <dd className="font-semibold text-ink">{escrow}</dd>
                </div>
              )}
            </dl>
            <p className="mt-3 text-xs text-muted">
              {verified
                ? 'Emirate08 staff checked these references on the date shown. This is not an endorsement by the Dubai Land Department or the developer.'
                : 'Emirate08 has not checked these references. Ask the developer for the escrow account details before paying.'}{' '}
              Off-plan payments in Dubai should go to the project escrow account, not to a broker or a personal account.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
