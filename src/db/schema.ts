import {
  pgTable,
  serial,
  text,
  integer,
  bigint,
  boolean,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

export const VALID_LEVELS = ["100", "200", "300", "400", "500"] as const;
export type AcademicLevel = (typeof VALID_LEVELS)[number];

export const VALID_ROLES = ["user", "admin", "superuser"] as const;
export type UserRole = (typeof VALID_ROLES)[number];

export const profiles = pgTable("profiles", {
  clerkId: text("clerk_id").primaryKey(),
  email: text("email").notNull(),
  username: text("username"),
  fullName: text("full_name").notNull(),
  avatarUrl: text("avatar_url"),
  department: text("department").default(""),
  level: text("level").notNull().default("100"),
  levelLocked: boolean("level_locked").notNull().default(false),
  role: text("role").notNull().default("user"), // 'user' | 'admin' | 'superuser'
  allowedLevels: jsonb("allowed_levels").$type<string[]>().default([]),
  hasPassword: boolean("has_password").notNull().default(false),
  onboarded: boolean("onboarded").notNull().default(false),
  welcomeEmailSent: boolean("welcome_email_sent").notNull().default(false),
  lastFocusPingAt: timestamp("last_focus_ping_at", { withTimezone: true }),
  studyActivity: jsonb("study_activity")
    .$type<{
      activeDates: string[];
      dailyCounts?: Record<string, number>;
      recentItems: Array<{
        kind: "file" | "course" | "cbt";
        id?: number;
        title: string;
        course: string;
        level: string;
        badge?: string;
        openedAt: string;
      }>;
    }>()
    .default({ activeDates: [], dailyCounts: {}, recentItems: [] }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const questions = pgTable(
  "questions",
  {
    id: serial("id").primaryKey(),
    level: text("level").notNull(), // '100'..'500'
    course: text("course").notNull(),
    code: text("code").default(""),
    year: text("year").default(""),
    topic: text("topic").default(""),
    type: text("type").notNull().default("Theory"), // 'Theory' | 'Calculation' | 'Essay' | 'MCQ'
    question: text("question").notNull(),
    answer: text("answer").default(""),
    status: text("status").notNull().default("pending"), // 'pending' | 'approved' | 'rejected'
    userId: text("user_id"),
    reviewedBy: text("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("idx_questions_level").on(table.level),
    index("idx_questions_status").on(table.status),
    index("idx_questions_level_course").on(table.level, table.course),
  ]
);

export const materials = pgTable(
  "materials",
  {
    id: serial("id").primaryKey(),
    level: text("level").notNull(),
    course: text("course").notNull(),
    code: text("code").default(""),
    title: text("title").notNull(),
    type: text("type").notNull().default("Past Question PDF"), // 'Past Question PDF' | 'Lecture Note' | 'Textbook' | 'Other'
    fileUrl: text("file_url").notNull(),
    fileKey: text("file_key").default(""),
    fileName: text("file_name").default(""),
    fileSize: bigint("file_size", { mode: "number" }).default(0),
    contentType: text("content_type").default(""),
    status: text("status").notNull().default("pending"),
    accessMode: text("access_mode").notNull().default("all"), // 'all' | 'admin_only' | 'restricted_block' | 'restricted_allow'
    restrictedUserIds: jsonb("restricted_user_ids").$type<string[]>().default([]),
    userId: text("user_id"),
    reviewedBy: text("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("idx_materials_level").on(table.level),
    index("idx_materials_status").on(table.status),
  ]
);

export const bookmarks = pgTable(
  "bookmarks",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull(),
    questionId: integer("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("idx_bookmarks_user_question").on(table.userId, table.questionId)]
);

export const quizSessions = pgTable(
  "quiz_sessions",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull(),
    matricNumber: text("matric_number").default(""),
    level: text("level").notNull(),
    course: text("course").notNull(),
    questionType: text("question_type").default("Timed CBT"),
    score: integer("score").notNull(),
    total: integer("total").notNull(),
    missedData: jsonb("missed_data").$type<unknown[]>().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("idx_quiz_sessions_user").on(table.userId)]
);

export const levelRequests = pgTable(
  "level_requests",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull(),
    fullName: text("full_name").notNull(),
    currentLevel: text("current_level").notNull(),
    requestedLevel: text("requested_level").notNull(),
    reason: text("reason").notNull(),
    status: text("status").notNull().default("pending"), // 'pending' | 'approved' | 'rejected'
    reviewedBy: text("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("idx_level_requests_status").on(table.status)]
);

export const waitlistRegistrations = pgTable(
  "waitlist_registrations",
  {
    id: serial("id").primaryKey(),
    fullName: text("full_name").notNull(),
    email: text("email").notNull().unique(),
    level: text("level").notNull().default("100"),
    department: text("department").notNull(),
    whatsappPhone: text("whatsapp_phone").default(""),
    emailVerified: boolean("email_verified").notNull().default(false),
    confirmToken: text("confirm_token").notNull(),
    welcomeEmailSent: boolean("welcome_email_sent").notNull().default(false),
    launchEmailSent: boolean("launch_email_sent").notNull().default(false),
    launchEmailSentAt: timestamp("launch_email_sent_at", { withTimezone: true }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("idx_waitlist_email").on(table.email),
    index("idx_waitlist_token").on(table.confirmToken),
  ]
);

export const materialUploadChunks = pgTable(
  "material_upload_chunks",
  {
    id: serial("id").primaryKey(),
    uploadId: text("upload_id").notNull(),
    userId: text("user_id").notNull(),
    chunkIndex: integer("chunk_index").notNull(),
    byteLength: integer("byte_length").notNull(),
    dataBase64: text("data_base64").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("idx_mat_upload_chunks_uid_idx").on(table.uploadId, table.chunkIndex),
    index("idx_mat_upload_chunks_created").on(table.createdAt),
  ]
);

export type Profile = typeof profiles.$inferSelect;
export type Question = typeof questions.$inferSelect;
export type Material = typeof materials.$inferSelect;
export type QuizSession = typeof quizSessions.$inferSelect;
export type LevelRequest = typeof levelRequests.$inferSelect;
export type WaitlistRegistration = typeof waitlistRegistrations.$inferSelect;
