import { buildConfig } from 'payload';
import { postgresAdapter } from '@payloadcms/db-postgres';
import { s3Storage } from '@payloadcms/storage-s3';
import { nodemailerAdapter } from '@payloadcms/email-nodemailer';
import path from 'path';
import { fileURLToPath } from 'url';

import { Users } from './src/collections/Users';
import { Members } from './src/collections/Members';
import { MemberState } from './src/collections/MemberState';
import { Media } from './src/collections/Media';
import { Properties } from './src/collections/Properties';
import { Brokers } from './src/collections/Brokers';
import { Agencies } from './src/collections/Agencies';
import { Plans } from './src/collections/Plans';
import { MembershipPayments } from './src/collections/MembershipPayments';
import { Enquiries } from './src/collections/Enquiries';
import { WaitlistSignups } from './src/collections/WaitlistSignups';
import { PropertyBrokerClaims } from './src/collections/PropertyBrokerClaims';
import { DeveloperSubscriptions } from './src/collections/DeveloperSubscriptions';
import { Notifications } from './src/collections/Notifications';
import { SavedSearches } from './src/collections/SavedSearches';
import { AmenityDefinitions } from './src/collections/AmenityDefinitions';
import { AgencyInvitations } from './src/collections/AgencyInvitations';
import { AiUsage } from './src/collections/AiUsage';
import { SeoContent } from './src/collections/SeoContent';
import { SearchTerms } from './src/collections/SearchTerms';
import { ApiFeeds } from './src/collections/ApiFeeds';
import { Promotions } from './src/collections/Promotions';
import { trustedOrigins } from './src/lib/trustedOrigins';
import { databaseSsl } from './src/lib/databaseSsl';

const filename = fileURLToPath(import.meta.url);
const dirname = path.dirname(filename);
const poolSize = (value: string | undefined, fallback: number) => {
  const n = Number(value);
  return Number.isFinite(n) && n >= 2 ? Math.floor(n) : fallback;
};
// Production (Vercel) runs many warm instances, each with its own pool, against a shared Supabase pooler,
// so keep each pool small there. `next dev` is a single process that fires bursts of parallel queries
// (and reconnects after every hot reload); with only one usable client those queue past the connection
// timeout ("timeout exceeded when trying to connect"), so development gets its own, larger size.
const databasePoolMax =
  process.env.NODE_ENV === 'development'
    ? poolSize(process.env.DATABASE_POOL_MAX_DEV, 10)
    : poolSize(process.env.DATABASE_POOL_MAX, 2);

export default buildConfig({
  admin: {
    user: Users.slug,
    components: {
      views: {
        // Replace Payload's client-only logout redirect with a server sign-out
        // that also clears stale or invalid Payload auth cookies.
        logout: {
          Component: '@/components/payload/LogoutRedirect#LogoutRedirect',
        },
      },
    },
    importMap: {
      baseDir: path.resolve(dirname),
    },
    meta: {
      titleSuffix: ' — Emirate08 Admin',
      icons: [{ rel: 'icon', type: 'image/svg+xml', url: '/icon.svg' }],
    },
  },

  collections: [
    Users,
    Members,
    MemberState,
    Media,
    Properties,
    Brokers,
    Agencies,
    Plans,
    MembershipPayments,
    Enquiries,
    WaitlistSignups,
    PropertyBrokerClaims,
    DeveloperSubscriptions,
    Notifications,
    SavedSearches,
    AmenityDefinitions,
    AgencyInvitations,
    AiUsage,
    SeoContent,
    SearchTerms,
    ApiFeeds,
    Promotions,
  ],

  // ── PostgreSQL on Supabase ─────────────────────────────────
  db: postgresAdapter({
    // Schema push introspects and mutates the connected database in development.
    // Keep it opt-in so local `next dev` cannot push changes to a remote database.
    push: process.env.NODE_ENV === 'development' && process.env.PAYLOAD_DB_PUSH === 'true',
    pool: {
      connectionString: process.env.DATABASE_URI || '',
      connectionTimeoutMillis: 15000,
      // Payload keeps a client checked out for connection recovery, so leave at
      // least one additional client available for queries in each process.
      max: databasePoolMax,
      // Verified against DATABASE_SSL_CA when it is set (security audit L-4).
      ssl: databaseSsl(),
    },
  }),

  // ── Email (SMTP) ───────────────────────────────────────────
  // Account emails (confirmation codes, password resets, welcome emails). Without SMTP_HOST, Payload
  // only writes emails to the server console.
  ...(process.env.SMTP_HOST
    ? {
        email: nodemailerAdapter({
          defaultFromAddress: (process.env.SMTP_FROM || process.env.SMTP_USER || '').trim(),
          defaultFromName: (process.env.SMTP_FROM_NAME || 'Emirate08').trim(),
          transportOptions: {
            host: process.env.SMTP_HOST.trim(),
            port: Number(process.env.SMTP_PORT) || 465,
            secure: (process.env.SMTP_SECURE || 'true').trim() !== 'false',
            auth: { user: (process.env.SMTP_USER || '').trim(), pass: process.env.SMTP_PASSWORD || '' },
          },
        }),
      }
    : {}),

  // ── Supabase S3-compatible Storage ────────────────────────
  plugins: [
    ...(process.env.S3_BUCKET && process.env.S3_ACCESS_KEY_ID
      ? [
          s3Storage({
            collections: {
              media: {
                // Map bucket key → public CDN URL
                generateFileURL: ({ filename: fname, prefix }: { filename?: string; prefix?: string }) =>
                  `${process.env.S3_PUBLIC_URL?.replace(/\/+$/, '')}/${[prefix, fname].filter(Boolean).join('/').split('/').map(encodeURIComponent).join('/')}`,
              },
            },
            bucket: process.env.S3_BUCKET || 'media',
            config: {
              region: process.env.S3_REGION || 'ap-south-1',
              endpoint: process.env.S3_ENDPOINT,
              credentials: {
                accessKeyId: process.env.S3_ACCESS_KEY_ID || '',
                secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '',
              },
              forcePathStyle: true,
            },
          }),
        ]
      : []),
  ],

  secret: process.env.PAYLOAD_SECRET || '',

  // Requests carrying an auth cookie are accepted only from the site's own origins (security audit M-4).
  csrf: trustedOrigins(),

  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },

  // No `sharp`: Media has no imageSizes/resize/format options, and bundling it added ~29 MB to every
  // serverless function. Payload reads image dimensions without it; only the admin crop/focal-point UI is off.

  graphQL: {
    schemaOutputFile: path.resolve(dirname, 'payload-schema.graphql'),
  },
});
