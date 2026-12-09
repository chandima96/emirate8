import 'server-only';
import { randomUUID } from 'crypto';
import { getFieldsToSign, jwtSign, type Payload, type SanitizedCollectionConfig } from 'payload';

/*
 * Signs in a Google-linked member without their password.
 *
 * Google accounts normally sign in with a password derived from the Google subject (googlePassword). Once
 * the member creates their own password (Account → Security), that derived password no longer matches, so
 * "Continue with Google" issues the session directly — the same steps as Payload's login operation:
 * add a session to the user, then sign a JWT with the collection's fields and the session id.
 */
export async function signInWithoutPassword(payload: Payload, collectionConfig: SanitizedCollectionConfig, memberId: string | number) {
  const user = (await payload.db.findOne({ collection: collectionConfig.slug, where: { id: { equals: memberId } } })) as Record<string, any> | null;
  if (!user || user.isSuspended === true) return null;

  let sid: string | undefined;
  if (collectionConfig.auth.useSessions) {
    sid = randomUUID();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + collectionConfig.auth.tokenExpiration * 1000);
    const sessions = (Array.isArray(user.sessions) ? user.sessions : []).filter(
      (session: { expiresAt: string | Date }) => new Date(session.expiresAt) > now,
    );
    await payload.db.updateOne({
      collection: collectionConfig.slug,
      id: user.id,
      data: { sessions: [...sessions, { id: sid, createdAt: now, expiresAt }] },
      returning: false,
    });
  }

  const fieldsToSign = getFieldsToSign({
    collectionConfig,
    email: String(user.email),
    user: { ...user, collection: collectionConfig.slug } as any,
    ...(sid ? { sid } : {}),
  });
  const { token } = await jwtSign({ fieldsToSign, secret: payload.secret, tokenExpiration: collectionConfig.auth.tokenExpiration });
  return token;
}
