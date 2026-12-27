import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getMemberContext } from '@/lib/server/memberContext';
import { REGISTRATION_EVIDENCE_PREFIX } from '@/lib/mediaPrefixes';

export const runtime = 'nodejs';

/*
 * Credential documents (RERA card, trade licence) uploaded from Account → Credentials and agency broker
 * verification. Security audit H-1:
 *  - a signed-in, active member is required (both callers are in the workspace);
 *  - uploads are rate limited per member;
 *  - the file's own bytes must be a PDF, JPEG or PNG (the browser-declared type is not trusted);
 *  - the stored object gets a random name so its public URL cannot be guessed; the original name is only
 *    returned for display. Media read access hides these records from the public REST API.
 */

const WINDOW_MS = 10 * 60_000;
const MAX_PER_WINDOW = 10;
const hits = new Map<string, number[]>();

/** In-memory, per server instance: a brake on scripted uploads, not an accounting limit. */
function allow(key: string, now = Date.now()) {
  const recent = (hits.get(key) || []).filter((at) => now - at < WINDOW_MS);
  const allowed = recent.length < MAX_PER_WINDOW;
  if (allowed) recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((at) => now - at < WINDOW_MS)) hits.delete(k);
  return allowed;
}

/** The real document type from its first bytes. */
function sniffDocumentType(bytes: Uint8Array): { mimetype: string; ext: string } | null {
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d) {
    return { mimetype: 'application/pdf', ext: '.pdf' }; // %PDF-
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { mimetype: 'image/jpeg', ext: '.jpg' };
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a) {
    return { mimetype: 'image/png', ext: '.png' };
  }
  return null;
}

export async function POST(request: Request) {
  const context = await getMemberContext(request.headers);
  if (!context) return NextResponse.json({ error: 'Sign in to upload your documents.' }, { status: 401 });
  const { payload, member } = context;

  if (!allow(String(member.id))) {
    return NextResponse.json({ error: 'Too many uploads. Please try again in a few minutes.' }, { status: 429 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Choose a document to upload.' }, { status: 400 });
  }
  const file = form.get('file');
  if (!(file instanceof File)) return NextResponse.json({ error: 'Choose a document to upload.' }, { status: 400 });
  if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type))
    return NextResponse.json({ error: 'Upload a PDF, JPG or PNG file.' }, { status: 400 });
  if (file.size <= 0 || file.size > 10 * 1024 * 1024)
    return NextResponse.json({ error: 'The document must be smaller than 10 MB.' }, { status: 400 });

  const data = Buffer.from(await file.arrayBuffer());
  const detected = sniffDocumentType(data);
  if (!detected) return NextResponse.json({ error: 'Upload a PDF, JPG or PNG file.' }, { status: 400 });

  const displayName = file.name.replace(/[\\/]/g, '_').slice(-160) || 'registration-evidence';
  const storedName = `${randomUUID()}${detected.ext}`;
  const media: any = await payload.create({
    collection: 'media',
    overrideAccess: true,
    data: { sourcePath: `${REGISTRATION_EVIDENCE_PREFIX}${storedName}`, alt: displayName },
    file: { name: storedName, data, mimetype: detected.mimetype, size: data.length },
  });
  if (typeof media.url !== 'string')
    return NextResponse.json({ error: 'The upload did not return a document URL.' }, { status: 500 });
  return NextResponse.json(
    { id: media.id, url: media.url, filename: displayName, mimetype: detected.mimetype },
    { status: 201 },
  );
}
