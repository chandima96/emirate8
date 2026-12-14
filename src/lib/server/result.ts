import 'server-only';
import { userMessage } from '@/lib/userError';

export type MutationResult = {
  status: number;
  data: Record<string, any>;
  cookie?: {
    name: string;
    value: string | undefined;
    expires?: string;
    domain?: string;
    httpOnly?: boolean;
    maxAge?: number;
    path?: string;
    sameSite?: 'Lax' | 'None' | 'Strict';
    secure?: boolean;
  };
};

export function result(data: Record<string, any>, options = { status: 200 }): MutationResult {
  // Never let raw database / runtime errors reach the browser: log them, return friendly text.
  if (typeof data.error === 'string') {
    data = { ...data, error: userMessage(data.error, options.status >= 500 ? 'Something went wrong on our side. Please try again shortly.' : 'We could not complete that request. Please try again.') };
  }
  return { data, status: options.status };
}

export function isRecord(value: unknown): value is Record<string, any> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Only public response data crosses the Server Action boundary, never auth tokens. */
export function actionResult(response: MutationResult) {
  return { ...response.data, ok: response.status < 400, status: response.status } as {
    ok: boolean;
    status: number;
    error?: string;
    [key: string]: any;
  };
}
