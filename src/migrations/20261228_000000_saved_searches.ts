import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

/*
 * Saved searches and alerts (B1, src/collections/SavedSearches.ts) and the in-app notification type they use.
 * Rows are removed with their member (ON DELETE CASCADE), so account deletion needs no extra step.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    DO $$ BEGIN
      CREATE TYPE "public"."enum_saved_searches_frequency" AS ENUM('instant', 'daily', 'off');
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
    CREATE TABLE IF NOT EXISTS "saved_searches" (
      "id" serial PRIMARY KEY NOT NULL,
      "member_id" integer NOT NULL REFERENCES "members"("id") ON DELETE CASCADE,
      "name" varchar NOT NULL,
      "filters" jsonb NOT NULL,
      "query" varchar,
      "frequency" "enum_saved_searches_frequency" DEFAULT 'daily' NOT NULL,
      "email_alerts" boolean DEFAULT false,
      "email_consent_at" timestamp(3) with time zone,
      "email_consent_text" varchar,
      "last_checked_at" timestamp(3) with time zone,
      "last_alert_at" timestamp(3) with time zone,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS "saved_searches_member_idx" ON "saved_searches" USING btree ("member_id");
    CREATE INDEX IF NOT EXISTS "saved_searches_query_idx" ON "saved_searches" USING btree ("query");
    CREATE INDEX IF NOT EXISTS "saved_searches_frequency_idx" ON "saved_searches" USING btree ("frequency");
    CREATE INDEX IF NOT EXISTS "saved_searches_updated_at_idx" ON "saved_searches" USING btree ("updated_at");
    CREATE INDEX IF NOT EXISTS "saved_searches_created_at_idx" ON "saved_searches" USING btree ("created_at");
    ALTER TABLE "saved_searches" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "saved_searches_id" integer REFERENCES "saved_searches"("id") ON DELETE CASCADE;
    CREATE INDEX IF NOT EXISTS "payload_locked_documents_rels_saved_searches_id_idx" ON "payload_locked_documents_rels" USING btree ("saved_searches_id");
  `);
  // The new value cannot be used until this migration commits (Postgres 12+), so nothing here uses it.
  await db.execute(sql`ALTER TYPE "public"."enum_notifications_type" ADD VALUE IF NOT EXISTS 'saved_search'`);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  // Postgres cannot drop an enum value; 'saved_search' notifications are removed and the value is left unused.
  await db.execute(sql`
    DELETE FROM "notifications" WHERE "type"::text = 'saved_search';
    ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "saved_searches_id";
    DROP TABLE IF EXISTS "saved_searches";
    DROP TYPE IF EXISTS "public"."enum_saved_searches_frequency";
  `);
}
