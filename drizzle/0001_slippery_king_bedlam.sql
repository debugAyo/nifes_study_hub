CREATE TABLE "waitlist_registrations" (
	"id" serial PRIMARY KEY NOT NULL,
	"full_name" text NOT NULL,
	"email" text NOT NULL,
	"level" text DEFAULT '100' NOT NULL,
	"department" text NOT NULL,
	"whatsapp_phone" text DEFAULT '',
	"email_verified" boolean DEFAULT false NOT NULL,
	"confirm_token" text NOT NULL,
	"welcome_email_sent" boolean DEFAULT false NOT NULL,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "waitlist_registrations_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "welcome_email_sent" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_waitlist_email" ON "waitlist_registrations" USING btree ("email");--> statement-breakpoint
CREATE INDEX "idx_waitlist_token" ON "waitlist_registrations" USING btree ("confirm_token");