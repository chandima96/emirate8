import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

/* Viewing scheduling on enquiries (B5) and the in-app notification type for enquiry and viewing updates. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "enquiries" ADD COLUMN IF NOT EXISTS "viewing" jsonb`);
  // The new value cannot be used until this migration commits (Postgres 12+), so nothing here uses it.
  await db.execute(sql`ALTER TYPE "public"."enum_notifications_type" ADD VALUE IF NOT EXISTS 'enquiry_update'`);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  // Postgres cannot drop an enum value; the notifications are removed and the value is left unused.
  await db.execute(sql`
    DELETE FROM "notifications" WHERE "type"::text = 'enquiry_update';
    ALTER TABLE "enquiries" DROP COLUMN IF EXISTS "viewing";
  `);
}
