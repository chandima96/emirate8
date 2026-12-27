import 'server-only';
import { result, isRecord } from './result';
import configPromise from '@payload-config';
import { getPayload } from 'payload';
import { clientIp, overLimit, TOO_MANY_REQUESTS } from './rateLimit';

export async function joinWaitlist(body: unknown, requestHeaders: Headers) {
  if (!isRecord(body)) return result({ error: 'Enter a valid email address.' }, { status: 400 });
  if (typeof body.email !== 'string' || body.email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) {
    return result({ error: 'Enter a valid email address.' }, { status: 400 });
  }

  const config = await configPromise;
  const payload = await getPayload({ config });
  // Public form: a shared per-IP limit (security audit L-3).
  if (await overLimit(payload, `waitlist:${clientIp(requestHeaders)}`, 10, 10 * 60)) {
    return result({ error: TOO_MANY_REQUESTS }, { status: 429 });
  }
  try {
    await payload.create({
      collection: 'waitlist-signups',
      overrideAccess: true,
      data: {
        email: body.email.trim().toLowerCase(),
        name: typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '',
        phone: typeof body.phone === 'string' ? body.phone.trim().slice(0, 40) : '',
        role: 'owner',
        source: body.source === 'register' || body.source === 'sell' ? body.source : 'homepage',
      },
    });
  } catch (error) {
    if (error instanceof Error && /duplicate|unique/i.test(error.message)) {
      return result({ ok: true, alreadyJoined: true });
    }
    throw error;
  }
  return result({ ok: true }, { status: 201 });
}
