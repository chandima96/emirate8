import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

/*
 * Close the Supabase Data API (PostgREST) on every table in "public".
 *
 * Payload connects as the table owner ("postgres", BYPASSRLS), so it is unaffected. Nothing in the app uses the
 * Supabase Data API / anon key, so RLS is enabled with NO policies: the "anon" and "authenticated" roles see nothing.
 * Their table privileges are revoked as well, and default privileges stop future tables being granted to them.
 * An event trigger enables RLS on tables created by later migrations, so the Supabase advisor stays clean.
 * The role statements are skipped on plain Postgres (local dev) where those roles do not exist.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    DO $$
    DECLARE t record;
    BEGIN
      FOR t IN
        SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
      LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.relname);
      END LOOP;

      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
         AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
        REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
        REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated;
        ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
        ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
        ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated;
      END IF;
    END $$;

    CREATE OR REPLACE FUNCTION public.rls_auto_enable() RETURNS event_trigger
    LANGUAGE plpgsql AS $fn$
    DECLARE cmd record;
    BEGIN
      FOR cmd IN SELECT * FROM pg_event_trigger_ddl_commands()
        WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO') AND schema_name = 'public'
      LOOP
        EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', cmd.object_identity);
      END LOOP;
    END $fn$;
    REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC;
  `);

  // Creating event triggers needs elevated rights; if the host refuses, the RLS above still stands.
  await db.execute(sql`
    DO $$
    BEGIN
      DROP EVENT TRIGGER IF EXISTS rls_auto_enable;
      CREATE EVENT TRIGGER rls_auto_enable ON ddl_command_end
        WHEN TAG IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
        EXECUTE FUNCTION public.rls_auto_enable();
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'rls_auto_enable event trigger not created: %', SQLERRM;
    END $$;
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  // Only removes the auto-enable trigger. RLS is deliberately left on: re-opening the tables would re-expose them.
  await db.execute(sql`
    DROP EVENT TRIGGER IF EXISTS rls_auto_enable;
    DROP FUNCTION IF EXISTS public.rls_auto_enable();
  `);
}
