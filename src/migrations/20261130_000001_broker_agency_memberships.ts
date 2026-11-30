import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS broker_agency_memberships (
      agency_id integer NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
      member_id integer NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      PRIMARY KEY (agency_id, member_id)
    );
    CREATE INDEX IF NOT EXISTS broker_agency_memberships_member_idx ON broker_agency_memberships(member_id);
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`DROP TABLE IF EXISTS broker_agency_memberships`);
}
