# StudyForge — Collaborative College Study Group Platform

Private, non-commercial study group platform for college friends built with **Next.js (App Router, TypeScript)**, **Tailwind CSS v4**, **shadcn/ui** structure, **Motion**, **Recharts**, and **Supabase** (PostgreSQL + Realtime + Auth + Row Level Security).

## Features
- **Forged Workbench Hero (`src/components/ui/study-forge-hero.tsx`):** Adapted from the Forge hardware hero with a WebGL2 window-light beam, forging wordmark splash, cutting-mat grid, lamp-tracking shadows, rolling headlines, and Room Loadout Dock.
- **YouTube Playlist → Shared Checklist:** Paste any playlist URL or ID to generate an interactive video checklist with personal progress bars and peer completion avatars.
- **Person-to-Person Comparison & Coding Sync:** Head-to-head comparison matrix, group leaderboard, Recharts difficulty breakdown, and server-side cached **LeetCode** & **Codeforces** stat adapters.
- **Group Chat & Shared Goals:** Real-time room chat with automatic milestone updates and shared daily/weekly goals.
- **Synced Pomodoro Timer & AI Study Buddy:** Group focus sprints (25/50/5 min) with Web Audio chime and quota-guarded **Gemini** Study Buddy (`Explain`, `Quiz`, `Summary`, `Hint`).
- **Collaborative Whiteboard:** Dot-grid HTML5 canvas (pen, shapes, eraser, undo, Zod-validated JSON scene, safe PNG export).
- **Streaks & Milestone Celebrations:** Daily streaks, achievement badges, and confetti milestones.

## Security Architecture (Defense-in-Depth, No Payments)
- **Per-request CSP nonce** in `src/proxy.ts` + strict headers in `next.config.ts` (`HSTS`, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `COOP`).
- **Zero `dangerouslySetInnerHTML`** and **zero dynamic CSS string injection** in `study-forge-hero.tsx`.
- **Deny-by-default PostgreSQL RLS** on all 17 tables in `supabase/schema.sql` with `SECURITY DEFINER` helpers locked to `search_path = public`.
- **CSRF same-origin checks** (`src/lib/security/csrf.ts`), **Upstash Redis rate limiting** with in-memory fallback (`src/lib/security/rate-limit.ts`), **strict Zod validation** (`src/lib/security/validation.ts`).
- **SSRF protection:** Allowlisted YouTube, LeetCode, and Codeforces hosts only.
- **Cryptographic room invite codes** (`crypto.randomBytes`, SHA-256 hashed at rest, expiring).
- **Append-only `audit_logs`** table (no update/delete policies).

## Local Setup & Running
```bash
npm install
cp .env.example .env.local
npm run dev
```
By default, `NEXT_PUBLIC_DEMO_MODE=true` lets you test every UI panel, API route, checklist, comparison view, AI fallback, Pomodoro, and whiteboard immediately before connecting keys.

## Connecting Supabase & Deploying to Vercel
1. Create a free project on [Supabase](https://supabase.com) and run `supabase/schema.sql` in the **SQL Editor**.
2. Enable Realtime replication on `messages`, `focus_sessions`, `video_progress`, and `whiteboards`.
3. Copy `.env.example` → `.env.local` and fill:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` *(server-only)*
   - `YOUTUBE_API_KEY` *(optional, free Google Cloud quota)*
   - `GEMINI_API_KEY` *(optional, free Gemini tier)*
   - `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` *(optional, distributed rate limits)*
   - Set `NEXT_PUBLIC_DEMO_MODE=false` once auth is wired.
4. Import this GitHub repo in [Vercel](https://vercel.com) (Hobby free tier is fine for private non-commercial groups), paste the same env vars, and deploy!

> **Note:** Supabase free projects pause after 7 days of inactivity (1-click resume in the dashboard). LeetCode has no official public API, so stats are synced best-effort via a cached server-side GraphQL adapter.
