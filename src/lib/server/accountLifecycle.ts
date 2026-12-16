import 'server-only';
import configPromise from '@payload-config';
import { getPayload } from 'payload';
import { AGENCY_READ_ONLY, isAgencyViewer } from '../memberType';
import { expireAccountPages } from '@/lib/payloadCacheHooks';
import { signedOutResult } from './auth';
import { isRecord, result } from './result';
import { memberRole } from './roleWorkspace/member';

type Operation = 'deactivate' | 'delete';

function canDeactivate(member: any) {
  return ['broker', 'developer'].includes(memberRole(member));
}

async function cancelMembership(memberId: number, subscriptionId: string) {
  const { getStripe } = await import('./stripe');
  const stripe = getStripe();
  if (!stripe) throw new Error('Billing is unavailable.');
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  if (subscription.metadata.memberId !== String(memberId)) throw new Error('Membership owner mismatch.');
  if (!['canceled', 'incomplete_expired'].includes(subscription.status)) {
    await stripe.subscriptions.cancel(subscriptionId);
  }
}

async function closeOwnAccount(operation: Operation, body: unknown, headers: Headers) {
  const config = await configPromise;
  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers });
  if (user?.collection !== 'members') return result({ error: 'Authentication required.' }, { status: 401 });
  if (!isRecord(body) || typeof body.password !== 'string' || !body.password) {
    return result({ error: 'Current password is required.' }, { status: 400 });
  }
  const member = await payload.findByID({ collection: 'members', id: user.id, depth: 0, disableErrors: true });
  if (!member || member.isSuspended) return result({ error: 'Account is inactive.' }, { status: 403 });
  if (isAgencyViewer(member)) return result({ error: AGENCY_READ_ONLY }, { status: 403 });
  if (operation === 'deactivate' && !canDeactivate(member)) {
    return result({ error: 'Deactivation is available to brokers and developers.' }, { status: 403 });
  }
  try {
    await payload.login({ collection: 'members', data: { email: member.email, password: body.password } });
  } catch {
    return result({ error: 'Current password is incorrect.' }, { status: 401 });
  }

  const client = await payload.db.pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: [owner] } = await client.query(
      'SELECT id, account_type AS "accountType", profile, is_suspended FROM members WHERE id = $1 FOR UPDATE', [user.id],
    );
    if (!owner || owner.is_suspended || isAgencyViewer(owner) || (operation === 'deactivate' && !canDeactivate(owner))) {
      await client.query('ROLLBACK');
      return result({ error: 'Your account changed. Sign in again to continue.' }, { status: 409 });
    }
    const id = [owner.id];
    if (operation === 'deactivate') {
      await client.query('UPDATE members SET is_suspended = true, reset_password_token = NULL, updated_at = now() WHERE id = $1', id);
      await client.query('DELETE FROM members_sessions WHERE _parent_id = $1', id);
    } else {
      // Required member-state rows use ON DELETE SET NULL. Remove them first.
      await client.query('DELETE FROM member_state WHERE member_id = $1', id);
      if (canDeactivate(owner)) {
        // Agency enquiries also belong to the agency inbox. Assigned properties belong to their owner.
        await client.query(`DELETE FROM enquiries WHERE agency_id IS NULL AND
          (broker_member_id = $1 OR (broker_member_id IS NULL AND broker_ref = $1::integer::text))`, id);
        await client.query(`DELETE FROM properties WHERE owner_developer_id = $1 OR
          (owner_developer_id IS NULL AND owner_agency_id IS NULL AND app_data->>'ownerMemberId' = $1::integer::text)`, id);
        await client.query("DELETE FROM brokers WHERE app_data->>'ownerMemberId' = $1::integer::text", id);
      }
      // Foreign keys remove sessions, feed keys, claims, follows and team memberships.
      await client.query('DELETE FROM members WHERE id = $1', id);
      if (owner.profile?.billing?.subscriptionId) {
        try {
          await cancelMembership(owner.id, owner.profile.billing.subscriptionId);
        } catch (error) {
          await client.query('ROLLBACK');
          console.error('[account] Could not confirm membership cancellation:', error);
          return result({ error: 'We could not confirm cancellation of your membership. Please retry account deletion.' }, { status: 503 });
        }
      }
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  try {
    expireAccountPages();
  } catch (error) {
    // The transaction has committed. Still sign out if the cache service fails.
    console.error('[account] Could not expire cached pages:', error);
  }
  return signedOutResult(config);
}

export function deactivateAccount(body: unknown, headers: Headers) {
  return closeOwnAccount('deactivate', body, headers);
}

export function deleteAccount(body: unknown, headers: Headers) {
  return closeOwnAccount('delete', body, headers);
}
