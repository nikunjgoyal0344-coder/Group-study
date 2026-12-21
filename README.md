# StudyForge — Collaborative College Study Group Platform

Free, private, non-commercial study group platform for college friends built with **Next.js (App Router, TypeScript)**, **Tailwind CSS v4**, **Motion**, **Recharts**, and **Supabase** (PostgreSQL).

## Features
- **No Sign-In Required (Optional Account):** Friends create or join rooms using only a display name and the host's shareable **invite link** (`/?invite=<CODE>`) or **8-letter room code** — backed by an `HttpOnly` HMAC-SHA256 signed session cookie on the server. Anyone who wants to keep rooms and progress across devices can optionally click **Sign In** in the navbar to create an account (salted `scrypt` password hashing in `user_accounts`, preserving all existing guest rooms/progress).
- **Forged Workbench Hero (`src/components/ui/study-forge-hero.tsx`):** Obsidian slate & Electric Sky Blue (`#38BDF8`) theme with WebGL2 window-light beam, forging wordmark splash, cutting-mat tool deck, rolling headlines, and direct **Create Room** / **Join Room** actions.
- **Zero Sample Data:** Rooms, checklists, goals, chat, coding stats, and streaks start completely blank and populate strictly from real friends joining and studying together.
- **YouTube Playlist → Shared Checklist:** Paste any playlist URL or ID to generate an interactive video checklist with personal progress bars and peer avatars. Re-importing updates the list while preserving existing progress.
- **Person-to-Person Comparison & Coding Sync:** Head-to-head comparison matrix, group leaderboard, Recharts difficulty breakdown, and server-side cached **LeetCode** & **Codeforces** stat adapters.
- **Group Chat & Shared Goals:** Real-time-style synced room chat (visibility-aware polling) with automatic milestone updates and shared daily/weekly goals.
- **Synced Pomodoro Timer & AI Study Buddy:** Group focus sprints (25/50/5 min) synced via server timestamps, Web Audio chime, and quota-guarded **Gemini** Study Buddy (`Explain`, `Quiz`, `Summary`, `Hint`).
- **Collaborative Whiteboard:** Dot-grid HTML5 canvas (pen, shapes, eraser, undo, Zod-validated JSON scene, safe PNG export).
- **Streaks & Milestone Celebrations:** Daily streaks, earned badges, and confetti milestones.

## Local Setup & Running
```bash
npm install
cp .env.example .env.local
npm run dev
```

## Connecting Supabase & Deploying to Vercel
1. Create a free project on [Supabase](https://supabase.com) and run [`supabase/schema.sql`](supabase/schema.sql) in the **SQL Editor** (safe to re-run; detaches legacy `auth.users` FK for account-free guest IDs and revokes all direct browser privileges).
2. Connect Supabase through Vercel's native integration **or** manually configure these server-only environment variables in `.env.local` / Vercel:
   - `NEXT_PUBLIC_SUPABASE_URL` *(or `SUPABASE_URL`)*
   - `SUPABASE_SERVICE_ROLE_KEY` *(or `SUPABASE_SECRET_KEY`, server-only)*
   - `GUEST_SESSION_SECRET` *(optional — auto-derives from `SUPABASE_SERVICE_ROLE_KEY` when omitted)*
   - `NEXT_PUBLIC_APP_URL` *(recommended in production for strict CSRF origin matching)*
   - `YOUTUBE_API_KEY` *(optional, free Google Cloud quota for playlist imports)*
   - `GEMINI_API_KEY` *(optional, free Gemini tier for AI Study Buddy)*
   - `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` *(optional, distributed rate limits)*
3. Deploy on [Vercel](https://vercel.com) Hobby free tier (suitable for private, non-commercial friend groups).

> **Notes:** Supabase free projects pause after 7 days of inactivity (1-click resume in the dashboard). LeetCode has no official public API, so stats are synced best-effort via a cached server-side GraphQL adapter.
