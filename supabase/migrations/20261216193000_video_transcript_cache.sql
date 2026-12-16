-- 2026-12-16 (approved by RIKS 19:11 IST). ADDITIVE ONLY.
-- Shared cache of AI-made transcripts for PUBLIC YouTube videos, keyed by YouTube video ID, so each
-- video is transcribed once. Holds only public video content, no user data. Service role only.
create table if not exists public.video_transcript_cache (
  youtube_video_id text primary key check (youtube_video_id ~ '^[A-Za-z0-9_-]{11}$'),
  transcript text not null,
  language text,
  source text not null default 'ai_transcript',
  model text,
  covered_seconds integer,
  created_at timestamptz not null default now()
);
alter table public.video_transcript_cache enable row level security;
revoke all on public.video_transcript_cache from anon, authenticated;
-- No policies: only edge functions (service role) read/write. Learners get transcripts through
-- youtube-transcript, which checks they own the video resource, and through their own resource_videos rows.
