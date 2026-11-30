import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS feed_request_windows (
      feed_id integer PRIMARY KEY REFERENCES api_feeds(id) ON DELETE CASCADE,
      key_hash varchar NOT NULL,
      hits bigint[] NOT NULL
    )
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`DROP TABLE IF EXISTS feed_request_windows`);
}
