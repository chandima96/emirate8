import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

/* Offer email design settings (preheader, button label, highlights, theme) for Control Room → Promotions. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "promotions" ADD COLUMN IF NOT EXISTS "email_design" jsonb;`);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "promotions" DROP COLUMN IF EXISTS "email_design";`);
}
