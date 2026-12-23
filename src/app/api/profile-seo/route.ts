import { agencyBrokerReview, REVIEW_REQUIRED } from '@/lib/agencyBrokerReview';
import { NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import { getSession } from '@/lib/server/session';
import { creditsAfter, startAiRequest } from '@/lib/server/aiCredits';
import { runSeoAgentFor } from '@/lib/server/seoAgent/agent';
import { searchDataEnabled, searchTermsFor } from '@/lib/server/searchTerms';
import { brokerFacts, brokerPath } from '@/lib/seoAgent/facts';

export const runtime = 'nodejs';
export const maxDuration = 300;

/*
 * SEO for a broker, agency or developer portfolio in the profile builder: runs the SEO content agent on the draft
 * profile and returns `seo` (SEO title, meta description and FAQ, saved on the portfolio as `seo`) and
 * `issues` (what would make the profile stronger), plus `copy`: an SEO-written professional headline and
 * short introduction the member can apply to the Identity fields (brokers and agencies alike). The public page checks the saved text again against
 * the published profile, the same way a listing's `seo` is checked. Charged to the member's AI credits
 * (feature `profile_seo`).
 */
export async function POST(request: Request) {
  const session = await getSession(request.headers);
  if (agencyBrokerReview(session.data.user)) return NextResponse.json({ error: REVIEW_REQUIRED }, { status: 403 });
  const user = session.data.user;
  if (!user) return NextResponse.json({ error: 'Sign in to edit your profile.' }, { status: 401 });
  if (!['broker', 'agency', 'developer'].includes(user.type))
    return NextResponse.json({ error: 'Your account does not have a public portfolio.' }, { status: 403 });
  if (!process.env.ANTHROPIC_API_KEY)
    return NextResponse.json({ error: 'SEO assistance is currently unavailable.' }, { status: 503 });

  const body = await request.json().catch(() => null);
  const profile = body?.profile;
  if (!profile || typeof profile !== 'object') return NextResponse.json({ error: 'Send the profile to write SEO for.' }, { status: 400 });

  // The profile as the public page shows it (the builder applies the privacy choices before sending).
  const agency = user.type === 'agency' && user.agency?.agencyRole !== 'agency_broker';
  const developer = user.type === 'developer';
  const facts = brokerFacts({ ...profile, type: developer ? 'developer' : agency ? 'agency' : 'broker' });
  if (!facts.name || !((facts.areasCovered as string[] | undefined)?.length || facts.intro))
    return NextResponse.json({ error: 'Add your name, service areas and a short introduction first, then generate SEO.' }, { status: 422 });

  const slug = String(profile.slug || '');
  const path = developer
    ? '/developers/' + encodeURIComponent(slug)
    : agency
      ? '/agencies/' + encodeURIComponent(String(user.agency?.slug || user.agency?.agencyId || slug))
      : brokerPath(slug);

  const gate = await startAiRequest(user);
  if (gate.blocked) return gate.blocked;
  const ctx = gate.ctx;
  try {
    const result = await runSeoAgentFor({ kind: 'broker', path, area: '', facts, hash: '' }, null, {
      ctx,
      feature: 'profile_seo',
      profileCopy: true,
      searchTerms: searchDataEnabled() ? () => searchTermsFor({ path, facts }, request.signal) : undefined,
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(240_000)]),
    });
    const credits = await creditsAfter(ctx);
    if ('error' in result) {
      console.error('[profile-seo] no content:', result.error);
      return NextResponse.json({ error: 'SEO could not be written for this profile. Try again, or add more details first.', credits }, { status: 502 });
    }
    const { title, metaDescription, faq, issues, headline, intro, keywords, keyFacts, titleAr, metaDescriptionAr } = (
      result as Extract<typeof result, { ok: true }>
    ).draft;
    return NextResponse.json(
      {
        seo: { title, metaDescription, faq, keywords, keyFacts, titleAr, metaDescriptionAr, generatedAt: new Date().toISOString() },
        copy: headline && intro ? { headline, intro } : null,
        issues,
        credits,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    const credits = await creditsAfter(ctx);
    if (error instanceof Anthropic.RateLimitError) return NextResponse.json({ error: 'SEO assistance is busy. Please try again shortly.', credits }, { status: 429 });
    const timedOut = error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name);
    console.error('[profile-seo] failed:', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: timedOut ? 'Writing SEO took too long. Please try again.' : 'SEO could not be written. Please try again.', credits }, { status: timedOut ? 504 : 502 });
  }
}
