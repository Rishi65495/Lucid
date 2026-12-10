# Lucid

An AI-enabled collaborative learning platform. Upload PDFs or import YouTube lessons, study them in a focused reading room or video classroom, practise with quizzes, flashcards and "explain it back", and follow your progress with honest, server-computed XP, streaks, goals, achievements and insights.

Live site: https://rishi65495.github.io/Lucid/ (GitHub Pages, served from `main`).

## Architecture

| Layer | Files | Notes |
|---|---|---|
| Static frontend | `index.html`, `lucid-integration.js`, `lucid-learner.js`, `lucid-ui.css` | Vanilla JS, no build step. `lucid-ui.css` is the design system (neutral palette, one accent, Inter, light/dark themes, 3 breakpoints). `lucid-learner.js` renders the Today page, achievements, insights, onboarding, notifications and settings from the server learner model. |
| Database | Supabase project `leafline` (`supabase/migrations/`) | Postgres with RLS on every table. |
| Edge functions | `supabase/functions/*` | `ai-guide`, `ai-learning`, `lucid-agent`, `lucid-agent-context`, `youtube-import`, `youtube-transcript`, `lucid-insights`. |

### Learner model (server-authoritative)

The browser records *what happened* (reading and video sessions, page and resource progress, quiz attempts, learning events). The database decides *what it is worth*:

- **XP** lives in `user_xp` with an append-only `xp_ledger` (unique per source, daily caps). `profiles.xp` / `profiles.level` are read-only mirrors. Clients cannot write XP, badges, mastery or quiz scores; those come from triggers and `SECURITY DEFINER` functions (`submit_lucid_quiz_attempt`, `apply_xp_event`, `lucid_award_xp`).
- **Streaks** are computed in the learner's timezone (`profiles.timezone`) from recorded activity.
- **Goals** (`learning_goals`) update progress automatically and award 100 XP on completion (capped per day).
- **Achievements**: 25 badges in `badges` (metric + target + XP reward), evaluated by `lucid_evaluate_badges`; `get_achievements()` returns earned and locked badges with progress.
- **`get_learner_state()`** returns everything the Today page needs in one call: XP/level, streak, weekly goal, 14-day activity, goals with pace, achievements, the Getting-started checklist, insight and unread notifications.
- **AI quota**: `consume_ai_quota(kind, limit)` keeps per-user daily counters in `ai_usage`.
- **Insights**: the `lucid-insights` function produces 3 findings + 3 actions from recorded evidence, cached for 24 h in `learning_patterns` (`pattern_key = 'ai_insight'`), with a deterministic fallback when AI is unavailable.

## Setup

1. Create a Supabase project and apply `supabase/migrations/*.sql` in filename order (Supabase CLI `supabase db push`, or the SQL editor).
2. Deploy the edge functions in `supabase/functions/` and set their secrets in the Supabase dashboard (for example `GEMINI_API_KEY`, optional `GEMINI_MODEL`). Never commit secrets.
3. Put your project URL and **publishable (anon) key** in `lucid-integration.js` (`LUCID_SUPABASE_URL`, publishable key). Only the public key belongs in the frontend.
4. Serve the repository root as static files (GitHub Pages or any static host).

## Notes

- `supabase/migrations/20261211100000_*` and `20261211100100_*` were reconstructed from the live database after being applied on 2026-12-11; they are idempotent.
- Seven earlier migrations that existed only on the live project were added to the repo, reconstructed from `supabase_migrations.schema_migrations`.
