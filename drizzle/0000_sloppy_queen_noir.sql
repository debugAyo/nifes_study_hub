CREATE TABLE "bookmarks" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"question_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "level_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"full_name" text NOT NULL,
	"current_level" text NOT NULL,
	"requested_level" text NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "materials" (
	"id" serial PRIMARY KEY NOT NULL,
	"level" text NOT NULL,
	"course" text NOT NULL,
	"code" text DEFAULT '',
	"title" text NOT NULL,
	"type" text DEFAULT 'Past Question PDF' NOT NULL,
	"file_url" text NOT NULL,
	"file_key" text DEFAULT '',
	"file_name" text DEFAULT '',
	"file_size" bigint DEFAULT 0,
	"content_type" text DEFAULT '',
	"status" text DEFAULT 'pending' NOT NULL,
	"user_id" text,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"clerk_id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"full_name" text NOT NULL,
	"avatar_url" text,
	"department" text DEFAULT '',
	"level" text DEFAULT '100' NOT NULL,
	"level_locked" boolean DEFAULT false NOT NULL,
	"role" text DEFAULT 'user' NOT NULL,
	"allowed_levels" jsonb DEFAULT '[]'::jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "questions" (
	"id" serial PRIMARY KEY NOT NULL,
	"level" text NOT NULL,
	"course" text NOT NULL,
	"code" text DEFAULT '',
	"year" text DEFAULT '',
	"topic" text DEFAULT '',
	"type" text DEFAULT 'Theory' NOT NULL,
	"question" text NOT NULL,
	"answer" text DEFAULT '',
	"status" text DEFAULT 'pending' NOT NULL,
	"user_id" text,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quiz_sessions" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"matric_number" text DEFAULT '',
	"level" text NOT NULL,
	"course" text NOT NULL,
	"question_type" text DEFAULT 'Timed CBT',
	"score" integer NOT NULL,
	"total" integer NOT NULL,
	"missed_data" jsonb DEFAULT '[]'::jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bookmarks" ADD CONSTRAINT "bookmarks_question_id_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_bookmarks_user_question" ON "bookmarks" USING btree ("user_id","question_id");--> statement-breakpoint
CREATE INDEX "idx_level_requests_status" ON "level_requests" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_materials_level" ON "materials" USING btree ("level");--> statement-breakpoint
CREATE INDEX "idx_materials_status" ON "materials" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_questions_level" ON "questions" USING btree ("level");--> statement-breakpoint
CREATE INDEX "idx_questions_status" ON "questions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_questions_level_course" ON "questions" USING btree ("level","course");--> statement-breakpoint
CREATE INDEX "idx_quiz_sessions_user" ON "quiz_sessions" USING btree ("user_id");