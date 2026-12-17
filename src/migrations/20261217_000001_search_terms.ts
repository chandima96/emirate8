import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

/* Search demand for the SEO content agent (src/collections/SearchTerms.ts). */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "search_terms" (
      "id" serial PRIMARY KEY NOT NULL,
      "source" varchar NOT NULL,
      "query" varchar NOT NULL,
      "path" varchar,
      "impressions" numeric,
      "clicks" numeric,
      "ctr" numeric,
      "position" numeric,
      "volume" numeric,
      "checked_at" timestamp(3) with time zone,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS "search_terms_source_idx" ON "search_terms" USING btree ("source");
    CREATE INDEX IF NOT EXISTS "search_terms_query_idx" ON "search_terms" USING btree ("query");
    CREATE INDEX IF NOT EXISTS "search_terms_path_idx" ON "search_terms" USING btree ("path");
    CREATE INDEX IF NOT EXISTS "search_terms_updated_at_idx" ON "search_terms" USING btree ("updated_at");
    CREATE INDEX IF NOT EXISTS "search_terms_created_at_idx" ON "search_terms" USING btree ("created_at");
    ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "search_terms_id" integer REFERENCES "search_terms"("id") ON DELETE CASCADE;
    CREATE INDEX IF NOT EXISTS "payload_locked_documents_rels_search_terms_id_idx" ON "payload_locked_documents_rels" USING btree ("search_terms_id");
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "search_terms_id";
    DROP TABLE IF EXISTS "search_terms";
  `);
}
