import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

/* Membership promotions (src/collections/Promotions.ts, Control Room → Promotions). */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "promotions" (
      "id" serial PRIMARY KEY NOT NULL,
      "code" varchar NOT NULL,
      "title" varchar NOT NULL,
      "description" varchar,
      "kind" varchar NOT NULL,
      "percent_off" numeric,
      "months" numeric,
      "audiences" jsonb,
      "tiers" jsonb,
      "starts_at" timestamp(3) with time zone,
      "ends_at" timestamp(3) with time zone,
      "max_redemptions" numeric,
      "redemptions" numeric DEFAULT 0,
      "active" boolean DEFAULT true,
      "campaign" varchar,
      "email_subject" varchar,
      "email_body" varchar,
      "emails_sent" numeric DEFAULT 0,
      "last_emailed_at" timestamp(3) with time zone,
      "created_by" varchar,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS "promotions_code_idx" ON "promotions" USING btree ("code");
    CREATE INDEX IF NOT EXISTS "promotions_updated_at_idx" ON "promotions" USING btree ("updated_at");
    CREATE INDEX IF NOT EXISTS "promotions_created_at_idx" ON "promotions" USING btree ("created_at");
    ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "promotions_id" integer REFERENCES "promotions"("id") ON DELETE CASCADE;
    CREATE INDEX IF NOT EXISTS "payload_locked_documents_rels_promotions_id_idx" ON "payload_locked_documents_rels" USING btree ("promotions_id");
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "promotions_id";
    DROP TABLE IF EXISTS "promotions";
  `);
}
