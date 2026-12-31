import 'server-only';
import configPromise from '@payload-config';
import { getPayload } from 'payload';
import { isValidEmail } from '@/lib/utils';
import { contactMessageEmail } from './emailTemplates';
import { isRecord, result } from './result';

export const CONTACT_TOPICS = ['Searching & saving', 'Broker or agency account', 'Listing a property', 'Something else'];

/** Single line, no control characters (keeps header values like the subject clean). */
const oneLine = (value: unknown, max: number) =>
  typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';

/** Where contact-form messages go: CONTACT_EMAIL, else the SMTP sender address. */
function contactInbox() {
  return (process.env.CONTACT_EMAIL || process.env.SMTP_FROM || process.env.SMTP_USER || '').trim();
}

export async function sendContactMessage(body: unknown) {
  if (!isRecord(body)) return result({ error: 'Please check the form.' }, { status: 400 });

  const name = oneLine(body.name, 100);
  // Validate the raw value: truncating first could turn an over-long address into a "valid" one.
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const topic = CONTACT_TOPICS.includes(body.topic) ? body.topic : 'Something else';
  const message = typeof body.message === 'string' ? body.message.replace(/\r\n?/g, '\n').trim().slice(0, 5000) : '';
  const page = oneLine(body.page, 300);

  const fields: Record<string, string> = {};
  if (!name) fields.name = 'This field is required.';
  if (!email) fields.email = 'This field is required.';
  else if (!isValidEmail(email)) fields.email = 'Enter a valid email address, like name@example.com.';
  if (!message) fields.msg = 'This field is required.';
  if (Object.keys(fields).length) return result({ error: 'Please check the form.', fields }, { status: 400 });

  const to = contactInbox();
  if (!process.env.SMTP_HOST || !to) {
    console.error('[contact] SMTP_HOST and CONTACT_EMAIL (or SMTP_FROM) must be set to deliver contact messages.');
    return result({ error: 'We couldn’t send your message right now. Please try again later.' }, { status: 503 });
  }

  try {
    const payload = await getPayload({ config: await configPromise });
    await payload.sendEmail({ to, replyTo: `"${name.replace(/["\\]/g, '')}" <${email}>`, ...contactMessageEmail({ name, email, topic, message, page }) });
  } catch (error) {
    console.error('[contact] Could not send contact message:', error);
    return result({ error: 'We couldn’t send your message right now. Please try again later.' }, { status: 502 });
  }
  return result({ ok: true }, { status: 201 });
}
