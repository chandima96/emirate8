'use client';

import { createContext, useContext, useEffect, useRef, type ComponentProps } from 'react';
import { Icon } from './Icon';
import { AiBadge, Field } from './Field';

export type AiFieldState = 'filled' | 'edited' | 'missing' | 'suggestion' | 'kept';
export type AiSuggestion = { value: any; sources?: string[]; options?: { value: any; sources: string[] }[] };
export type AiReviewValue = { states: Record<string, AiFieldState>; suggestions: Record<string, AiSuggestion>; use: (id: string) => void; keep: (id: string) => void; select: (id: string, value: any) => void; ran?: boolean };

const isBlankValue = (value: unknown) =>
  value == null || value === '' || value === false || (Array.isArray(value) && !value.length) ||
  (typeof value === 'object' && !Array.isArray(value) && 'raw' in (value as any) && ((value as any).raw == null || (value as any).raw === ''));

/** State for a field after an AI run: an explicit state wins; otherwise blank = missing, filled = not from AI. */
function stateFor(review: AiReviewValue, id: string, hasValue: boolean, value: unknown): AiFieldState | undefined {
  if (review.suggestions?.[id]) return 'suggestion';
  if (review.states?.[id]) return review.states[id];
  if (!review.ran || !hasValue) return undefined;
  return isBlankValue(value) ? 'missing' : 'kept';
}

/** Badge-only status for list widgets (amenities, photos, milestones…) after an AI run. */
export function AiStatus({ id, value, optional }: { id: string; value: unknown; optional?: boolean }) {
  const review = useContext(AiReviewContext);
  const state = review && typeof review === 'object' && 'states' in review ? stateFor(review, id, true, value) : undefined;
  return state ? <AiBadge state={state} optional={optional ? 'optional' : undefined} /> : null;
}
export const AiReviewContext = createContext<AiReviewValue>({ states: {}, suggestions: {}, use: () => {}, keep: () => {}, select: () => {} });

export function AiField(allProps: ComponentProps<typeof Field> & { value?: unknown }) {
  // Passing `value` (even blank) opts the field into the "missing / not from AI" states after an AI run.
  const { value, ...props } = allProps;
  const hasValue = Object.prototype.hasOwnProperty.call(allProps, 'value');
  const contextValue = useContext(AiReviewContext);
  // Keep fields resilient to a stale provider value during Next.js Fast Refresh.
  const review: AiReviewValue = contextValue && typeof contextValue === 'object' && 'states' in contextValue
    ? contextValue
    : { states: contextValue as unknown as Record<string, AiFieldState>, suggestions: {}, use: () => {}, keep: () => {}, select: () => {} };
  const id = props.id || '';
  const suggestion = review.suggestions?.[id];
  const state = stateFor(review, id, !!hasValue, value);
  const valueText = (value: any) => Array.isArray(value) ? value.map((item) => typeof item === 'object' && item ? [item.label, item.value].filter(Boolean).join(': ') : item).join(', ') : value && typeof value === 'object' ? Object.entries(value).map(([key, item]) => `${key}: ${item}`).join(', ') : String(value ?? '');
  const activeValue = suggestion?.value;
  return <Field {...props} aiState={state}>
    {props.children}
    {suggestion && <div className="mt-2 rounded-md border border-[#c6c5f5] bg-[#f5f6ff] p-3 text-xs text-[#344078]">
      <p><Icon name="stars" className="mr-1 text-[#5142c6]" />AI suggestion: <span className="font-semibold">{valueText(activeValue)}</span></p>
      {suggestion.options && suggestion.options.length > 1 && <select className="select mt-2" aria-label="Choose an AI suggestion" value={suggestion.options.findIndex((option) => JSON.stringify(option.value) === JSON.stringify(activeValue))} onChange={(event) => review.select(id, suggestion.options![Number(event.target.value)].value)}>{suggestion.options.map((option, index) => <option key={index} value={index}>{valueText(option.value)} — {option.sources.join(', ')}</option>)}</select>}
      {suggestion.sources?.length ? <p className="mt-1 text-muted">From {suggestion.sources.join(', ')}</p> : null}
      <div className="mt-2 flex gap-2"><button type="button" className="btn btn-dark btn-sm" onClick={() => review.use(id)}>Use suggestion</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => review.keep(id)}>Keep mine</button></div>
    </div>}
  </Field>;
}

export function AiNotice({ filled, edited, missing = 0, review = 0, onUndo, onReview }: { filled: number; edited: number; missing?: number; review?: number; onUndo: () => void; onReview: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    if (box.top < 0 || box.bottom > window.innerHeight) {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    }
  }, []);
  const counts = [
    { label: 'Filled by AI', count: filled, icon: 'stars', color: 'text-[#5142a7]' },
    { label: 'Edited by you', count: edited, icon: 'pencil', color: 'text-muted' },
    { label: 'Required fields to complete', count: missing, icon: 'exclamation-circle', color: 'text-danger' },
    { label: 'Suggestions to review', count: review, icon: 'lightbulb', color: 'text-warn' },
  ];
  return (
    <div ref={ref} className="aif-glass aif-glass-results p-5">
      <div role="status">
        <h3 className="text-base font-semibold text-ink">Autofill results</h3>
        <dl className="mt-3 divide-y divide-line">
          {counts.filter(({ count }) => count > 0).map(({ label, count, icon, color }) => (
            <div key={label} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <dt className="flex items-center gap-2.5"><Icon name={icon} className={color} />{label}</dt>
              <dd className="font-semibold tabular-nums">{count}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="mt-4 grid gap-2">
        <button type="button" className="btn btn-outline" onClick={onReview}>Review listing details<Icon name="arrow-right" /></button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onUndo}><Icon name="arrow-counterclockwise" />Undo AI changes</button>
      </div>
    </div>
  );
}
