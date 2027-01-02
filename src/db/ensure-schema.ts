import { neon } from "@neondatabase/serverless";

let _ensuredPromise: Promise<void> | null = null;

export async function ensureSchemaColumns(): Promise<void> {
  if (_ensuredPromise) return _ensuredPromise;

  _ensuredPromise = (async () => {
    const url = process.env.DATABASE_URL?.trim();
    if (!url) return;

    try {
      const sql = neon(url);
      await Promise.all([
        sql`ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "welcome_email_sent" boolean DEFAULT false NOT NULL`,
        sql`ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "username" text`,
        sql`ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "has_password" boolean DEFAULT false NOT NULL`,
        sql`ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "onboarded" boolean DEFAULT false NOT NULL`,
        sql`ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "last_focus_ping_at" timestamp with time zone`,
        sql`ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "study_activity" jsonb DEFAULT '{"activeDates":[],"recentItems":[]}'::jsonb NOT NULL`,
        sql`
          CREATE TABLE IF NOT EXISTS "waitlist_registrations" (
            "id" serial PRIMARY KEY NOT NULL,
            "full_name" text NOT NULL,
            "email" text NOT NULL UNIQUE,
            "level" text DEFAULT '100' NOT NULL,
            "department" text NOT NULL,
            "whatsapp_phone" text DEFAULT '',
            "email_verified" boolean DEFAULT false NOT NULL,
            "confirm_token" text NOT NULL,
            "welcome_email_sent" boolean DEFAULT false NOT NULL,
            "launch_email_sent" boolean DEFAULT false NOT NULL,
            "launch_email_sent_at" timestamp with time zone,
            "verified_at" timestamp with time zone,
            "created_at" timestamp with time zone DEFAULT now() NOT NULL
          )
        `,
        sql`
          CREATE TABLE IF NOT EXISTS "material_upload_chunks" (
            "id" serial PRIMARY KEY NOT NULL,
            "upload_id" text NOT NULL,
            "user_id" text NOT NULL,
            "chunk_index" integer NOT NULL,
            "byte_length" integer NOT NULL,
            "data_base64" text NOT NULL,
            "created_at" timestamp with time zone DEFAULT now() NOT NULL
          )
        `,
      ]);
      await Promise.all([
        sql`CREATE UNIQUE INDEX IF NOT EXISTS "idx_profiles_username_lower" ON "profiles" (lower("username")) WHERE "username" IS NOT NULL AND "username" <> ''`,
        sql`ALTER TABLE "waitlist_registrations" ADD COLUMN IF NOT EXISTS "launch_email_sent" boolean DEFAULT false NOT NULL`,
        sql`ALTER TABLE "waitlist_registrations" ADD COLUMN IF NOT EXISTS "launch_email_sent_at" timestamp with time zone`,
        sql`ALTER TABLE "materials" ADD COLUMN IF NOT EXISTS "access_mode" text DEFAULT 'all' NOT NULL`,
        sql`ALTER TABLE "materials" ADD COLUMN IF NOT EXISTS "restricted_user_ids" jsonb DEFAULT '[]'::jsonb NOT NULL`,
        sql`CREATE UNIQUE INDEX IF NOT EXISTS "idx_mat_upload_chunks_uid_idx" ON "material_upload_chunks" ("upload_id", "chunk_index")`,
        sql`CREATE INDEX IF NOT EXISTS "idx_mat_upload_chunks_created" ON "material_upload_chunks" ("created_at")`,
      ]);
    } catch (err) {
      console.error("[db/ensure-schema] Schema column check warning:", err);
      _ensuredPromise = null;
    }
  })();

  return _ensuredPromise;
}
