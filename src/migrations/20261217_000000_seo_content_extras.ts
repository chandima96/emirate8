import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

/* SEO content agent extras (src/collections/SeoContent.ts): keywords, key facts, photo alt text, Arabic title and meta. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "seo_content" ADD COLUMN IF NOT EXISTS "keywords" jsonb;
    ALTER TABLE "seo_content" ADD COLUMN IF NOT EXISTS "key_facts" jsonb;
    ALTER TABLE "seo_content" ADD COLUMN IF NOT EXISTS "image_alts" jsonb;
    ALTER TABLE "seo_content" ADD COLUMN IF NOT EXISTS "title_ar" varchar;
    ALTER TABLE "seo_content" ADD COLUMN IF NOT EXISTS "meta_description_ar" varchar;
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "seo_content" DROP COLUMN IF EXISTS "keywords";
    ALTER TABLE "seo_content" DROP COLUMN IF EXISTS "key_facts";
    ALTER TABLE "seo_content" DROP COLUMN IF EXISTS "image_alts";
    ALTER TABLE "seo_content" DROP COLUMN IF EXISTS "title_ar";
    ALTER TABLE "seo_content" DROP COLUMN IF EXISTS "meta_description_ar";
  `);
}
