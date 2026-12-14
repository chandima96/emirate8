import 'server-only';
import { NextResponse } from 'next/server';
import { userMessage } from '@/lib/userError';
import type { MutationResult } from './result';

export async function readBody(request: Request) {
  try {
    return { ok: true, value: await request.json() };
  } catch {
    return { ok: false, value: null };
  }
}

export function cookieOptions(cookie: NonNullable<MutationResult['cookie']>) {
  return {
    ...cookie,
    value: cookie.value || '',
    expires: cookie.expires ? new Date(cookie.expires) : undefined,
    sameSite: cookie.sameSite?.toLowerCase() as 'lax' | 'strict' | 'none' | undefined,
  };
}

export function httpResult(result: MutationResult) {
  const data =
    typeof result.data?.error === 'string'
      ? { ...result.data, error: userMessage(result.data.error, result.status >= 500 ? 'Something went wrong on our side. Please try again shortly.' : 'We could not complete that request. Please try again.') }
      : result.data;
  const response = NextResponse.json(data, { status: result.status });
  if (result.cookie) response.cookies.set(cookieOptions(result.cookie));
  return response;
}
