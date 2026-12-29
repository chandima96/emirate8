/* Property comparison (B4): the comparable facts of a listing, from fields the listing editor already stores. */
import { fmtAED, fmtDate, fmtNumber, fmtPrice, fmtSize } from './listingFormat';
import { handoverYear, listingDeveloper } from './propertySearch';

export const MAX_COMPARE = 4;

const positive = (v: any) => (Number(v) > 0 ? Number(v) : null);

/** AED per sq ft: the stored figure, or price ÷ size. Null when either is missing (price on request, no size). */
export function pricePerSqft(l: any) {
  const stored = positive(l?.pricePerSqft);
  if (stored) return stored;
  const price = positive(l?.price);
  const size = positive(l?.size);
  return price && size ? Math.round(price / size) : null;
}

/** Service charge per sq ft per year (sale listings). */
export function serviceChargeRate(l: any) {
  return positive(l?.serviceChargePerSqft) ?? positive(l?.serviceCharge);
}

/** Annual service charge: the stored total, or rate × size. */
export function serviceChargeAnnual(l: any) {
  const stored = positive(l?.serviceChargeAnnual);
  if (stored) return stored;
  const rate = serviceChargeRate(l);
  const size = positive(l?.size);
  return rate && size ? Math.round(rate * size) : null;
}

/** Payment plan milestones as short lines (“20% · On booking”). */
export function paymentPlanLines(l: any) {
  const plan = (l?.completion === 'offplan' && Array.isArray(l?.offplan?.plan) ? l.offplan.plan : []) as any[];
  return plan
    .filter((m) => Number(m?.pct) > 0)
    .map((m) => `${Math.round(Number(m.pct) * 100) / 100}% · ${[m.label, m.due].filter(Boolean).join(', ') || 'Milestone'}`);
}

export function handoverLabel(l: any) {
  if (l?.completion !== 'offplan') return l?.completionYear ? `Ready (built ${l.completionYear})` : 'Ready';
  if (l?.handoverDate) return fmtDate(l.handoverDate);
  if (l?.offplan?.handover) return l.offplan.handover;
  const year = handoverYear(l);
  return year ? String(year) : '';
}

export type CompareRow = { key: string; label: string; value: (l: any) => string | string[]; best?: (l: any) => number | null };

/** Rows of the comparison table. `best` marks the lowest value in the row (cheapest per sq ft, lowest charge). */
export const COMPARE_ROWS: CompareRow[] = [
  { key: 'price', label: 'Price', value: (l) => fmtPrice(l) },
  {
    key: 'ppsf',
    label: 'Price per sq ft',
    value: (l) => (pricePerSqft(l) ? fmtAED(pricePerSqft(l)!) : ''),
    best: pricePerSqft,
  },
  { key: 'size', label: 'Size', value: (l) => fmtSize(l) },
  {
    key: 'rooms',
    label: 'Bedrooms · bathrooms',
    value: (l) =>
      [l.beds === 0 ? 'Studio' : l.beds ? `${l.beds} bed` : '', l.baths ? `${l.baths} bath` : ''].filter(Boolean).join(' · '),
  },
  { key: 'type', label: 'Type', value: (l) => l.type || '' },
  { key: 'location', label: 'Location', value: (l) => [l.community, l.area, l.emirate].filter(Boolean).join(', ') },
  { key: 'status', label: 'Completion', value: (l) => (l.completion === 'offplan' ? 'Off-plan' : 'Ready') },
  { key: 'handover', label: 'Handover', value: handoverLabel },
  { key: 'developer', label: 'Developer', value: (l) => listingDeveloper(l) },
  {
    key: 'scRate',
    label: 'Service charge',
    value: (l) => (serviceChargeRate(l) ? `AED ${fmtNumber(serviceChargeRate(l))} per sq ft / year` : ''),
    best: serviceChargeRate,
  },
  {
    key: 'scAnnual',
    label: 'Service charge (annual)',
    value: (l) => (serviceChargeAnnual(l) ? `${fmtAED(serviceChargeAnnual(l)!)} / year` : ''),
    best: serviceChargeAnnual,
  },
  { key: 'plan', label: 'Payment plan', value: (l) => [...paymentPlanLines(l), ...(l.postHandover ? ['Includes post-handover payments'] : [])] },
  { key: 'furnishing', label: 'Furnishing', value: (l) => l.furnishing || '' },
];
