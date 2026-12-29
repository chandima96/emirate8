import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

/* Staff verification of an off-plan listing's project and escrow references (B6, Properties.offplanVerification). */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "properties" ADD COLUMN IF NOT EXISTS "offplan_verification_project_number" varchar;
    ALTER TABLE "properties" ADD COLUMN IF NOT EXISTS "offplan_verification_escrow_reference" varchar;
    ALTER TABLE "properties" ADD COLUMN IF NOT EXISTS "offplan_verification_verified_at" timestamp(3) with time zone;
    ALTER TABLE "properties" ADD COLUMN IF NOT EXISTS "offplan_verification_verified_by_id" integer;
    ALTER TABLE "properties" ADD COLUMN IF NOT EXISTS "offplan_verification_note" varchar;
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'properties_offplan_verification_verified_by_id_users_id_fk') THEN
        ALTER TABLE "properties"
          ADD CONSTRAINT "properties_offplan_verification_verified_by_id_users_id_fk"
          FOREIGN KEY ("offplan_verification_verified_by_id") REFERENCES "public"."users"("id")
          ON DELETE set null ON UPDATE no action;
      END IF;
    END $$;
    CREATE INDEX IF NOT EXISTS "properties_offplan_verification_offplan_verification_verified_by_idx"
      ON "properties" USING btree ("offplan_verification_verified_by_id");
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DROP INDEX IF EXISTS "properties_offplan_verification_offplan_verification_verified_by_idx";
    ALTER TABLE "properties" DROP CONSTRAINT IF EXISTS "properties_offplan_verification_verified_by_id_users_id_fk";
    ALTER TABLE "properties" DROP COLUMN IF EXISTS "offplan_verification_project_number";
    ALTER TABLE "properties" DROP COLUMN IF EXISTS "offplan_verification_escrow_reference";
    ALTER TABLE "properties" DROP COLUMN IF EXISTS "offplan_verification_verified_at";
    ALTER TABLE "properties" DROP COLUMN IF EXISTS "offplan_verification_verified_by_id";
    ALTER TABLE "properties" DROP COLUMN IF EXISTS "offplan_verification_note";
  `);
}
