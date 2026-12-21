# NIFES Study Hub (v2 — Next.js + Neon + Clerk + Cloudflare R2)

A production-grade academic archive, timed CBT exam simulator, and study toolkit built for **NIFES FUT Minna** scholars (100L–500L).

## Tech Stack
- **Framework & UI**: Next.js 15 (App Router, TypeScript) + Tailwind CSS v4 + 6 Study Themes (`Parchment`, `Midnight Ink`, `Warm Sepia`, `Ocean Slate`, `Forest Study`, `Royal Indigo`)
- **Database**: Neon Serverless Postgres + Drizzle ORM
- **Authentication**: Clerk (Email/Password, Google OAuth, Avatar Sync, Self-Service Account Deletion)
- **Object Storage**: Cloudflare R2 (Past Question PDFs, Lecture Notes ≤10MB, Custom Avatars ≤2MB)
- **Security**: Server-enforced RBAC (`user`, `admin`, `superuser`), Level-Tailored API scoping, Level Upgrade Request workflow, API rate limiting, and 15-minute session idle timeout.

## Quick Setup

1. **Copy environment variables**:
   ```bash
   cp .env.example .env.local
   ```
   Fill in your `DATABASE_URL` (Neon), Clerk keys, Cloudflare R2 keys, and `SUPERUSER_EMAILS` (your email address for automatic Executive Superuser promotion).

2. **Install dependencies & push Drizzle schema to Neon**:
   ```bash
   npm install
   npm run db:push
   npm run db:seed
   ```

3. **Run locally**:
   ```bash
   npm run dev
   ```

4. **Deploy to Vercel**:
   Add the variables from `.env.example` in **Vercel Project Settings → Environment Variables** and deploy!

---
Developed by **debugAyo** ([@debugAyo](https://github.com/debugAyo))
