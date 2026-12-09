import 'server-only';
import type { Payload } from 'payload';
import { PLAN_CATALOG, effectivePlan, planIdForAudience, type AccountPlanAudience } from '@/config/plans';
import { creditPeriod } from '@/lib/aiCreditMath';
import { memberRole } from './roleWorkspace/member';

/** Fields an admin can change in the Plans collection; everything else comes from PLAN_CATALOG. */
const STORED = ['seats', 'listings', 'selections', 'aiCredits'] as const;

/**
 * The plan a member works with right now: the catalogue entry, overridden by the admin-edited Plans
 * document, then by the trial package while the member is on trial (see src/config/plans.ts).
 */
export async function memberPlan(payload: Payload, member: Record<string, any>, audience?: AccountPlanAudience) {
  const role = audience || (memberRole(member) as AccountPlanAudience);
  const planId = planIdForAudience(member.plan, ['broker', 'agency', 'developer'].includes(role) ? role : 'broker');
  const base = PLAN_CATALOG[planId];
  const found = await payload.find({ collection: 'plans', where: { slug: { equals: planId } }, limit: 1, depth: 0, overrideAccess: true });
  const doc = found.docs[0] as Record<string, any> | undefined;
  const stored: Record<string, unknown> = {};
  for (const key of STORED) {
    // A blank limit in the Plans collection means unlimited; a missing document keeps the catalogue value.
    if (doc && key in doc && (doc[key] === null || typeof doc[key] === 'number')) stored[key] = doc[key];
  }
  return effectivePlan({ ...base, ...stored }, member.profile);
}

/** Start of the current calendar month in Dubai, for "per month" limits (same month as AI credits). */
export const monthStart = (now = new Date()) => creditPeriod(now).start;

export const limitLabel = (plan: { name?: string; trial?: string }) =>
  plan.trial === 'active' || plan.trial === 'awaiting-approval' ? 'free trial' : `${plan.name} plan`;
