import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
// youtube-transcript v10 (2026-12-16, approved by RIKS 19:11 IST).
// Why: YouTube now refuses Supabase's server IPs (player API 403 for WEB/ANDROID/IOS/TV/MWEB clients,
// watch page 429, timedtext empty), so captions can never be fetched from the server. The old code
// failed every time with "YouTube could not provide player metadata".
// Now: (1) return the saved transcript if this video already has one (per-resource or shared cache);
// (2) only when the learner actually needs it (generate=true: asking about the video or starting a quiz),
//     Gemini watches the public YouTube video itself (file_data YouTube URL) and writes a timestamped
//     transcript ONCE. It is cached per YouTube video, so it is never generated twice.
// Credentials: Gemini primary key -> GEMINI_KEY_FALLBACK (no Groq: it cannot watch video).
// Video failures do not put shared chat/quiz models into cooldown; only key-wide daily-quota/auth errors are recorded.
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Content-Type": "application/json" };
const KEYS: Record<string, string> = { gemini_primary: Deno.env.get("GEMINI_API_KEY") || "", gemini_fallback: Deno.env.get("GEMINI_KEY_FALLBACK") || "" };
const MODEL = "gemini-3.5-flash-lite"; // verified 2026-12-16 on both keys, accepts YouTube URLs
const SB_URL = Deno.env.get("SUPABASE_URL") || "";
const admin = createClient(SB_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "", { auth: { persistSession: false, autoRefreshToken: false } });
const inflight = new Map<string, Promise<any>>();
const json = (b: any, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "cache-control": "no-store" } });
function bg(p: PromiseLike<any>) { const r = Promise.resolve(p).catch(() => {}); try { (globalThis as any).EdgeRuntime?.waitUntil?.(r); } catch (_) {} }

async function coolingCreds(): Promise<Set<string>> {
  const s = new Set<string>();
  try {
    const { data } = await admin.from("ai_provider_state").select("credential,model,reason,cooldown_until").eq("model", MODEL).gt("cooldown_until", new Date().toISOString());
    for (const r of data || []) if (/RPD|AUTH/.test(String(r.reason || ""))) s.add(r.credential);
  } catch (_) {}
  return s;
}

function prompt(durationSec: number) {
  const long = durationSec > 20 * 60;
  return long
    ? "You are preparing study material from this lecture video. Write detailed, faithful study notes of EVERYTHING the speaker explains, in order, with a [mm:ss] timestamp at the start of each point (roughly every 30-60 seconds). Keep the speaker's terminology, definitions, formulas, examples and numbers exactly. Include text shown on screen if it matters. Plain text only, no introduction or commentary. If there is no speech, describe what is shown."
    : "Transcribe the spoken words of this video verbatim as plain text. Put a [mm:ss] timestamp at the start of a new line roughly every 30 seconds. Keep technical terms, formulas and numbers exact. Add short notes in brackets only for important on-screen text. No introduction or commentary. If there is no speech, describe what is shown.";
}

async function geminiTranscript(videoId: string, durationSec: number, userId: string) {
  const cooling = await coolingCreds();
  const cap = 60 * 60; // cover at most the first 60 minutes (free-tier token budget)
  const meta: any = { fps: durationSec > 20 * 60 ? 0.1 : 0.2 };
  if (durationSec > cap) meta.end_offset = cap + "s";
  const body = { contents: [{ role: "user", parts: [{ file_data: { file_uri: "https://www.youtube.com/watch?v=" + videoId }, video_metadata: meta }, { text: prompt(durationSec) }] }],
    generationConfig: { maxOutputTokens: 16000, temperature: 0.1, mediaResolution: "MEDIA_RESOLUTION_LOW" } };
  const requestId = crypto.randomUUID();
  const started = Date.now();
  let lastErr = "Gemini could not process this video.", lastStatus = 503, attemptNo = 0, first = true;
  const steps = ["gemini_primary", "gemini_fallback", "gemini_primary"]; // one bounded retry on the primary for transient overload
  for (let i = 0; i < steps.length; i++) {
    const cred = steps[i];
    if (!KEYS[cred] || cooling.has(cred)) { first = false; continue; }
    const remaining = 140000 - (Date.now() - started);
    if (remaining < 20000) break;
    if (i === 2 && lastStatus !== 503 && lastStatus !== 500) break; // retry only for overload
    if (i === 2) await new Promise((r) => setTimeout(r, 1500));
    const ctrl = new AbortController(); const timeout = Math.min(75000, remaining - 5000); const timer = setTimeout(() => ctrl.abort(), timeout);
    const t0 = Date.now(); let status = 0, data: any = {}, aborted = false;
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": KEYS[cred] }, body: JSON.stringify(body), signal: ctrl.signal });
      status = r.status; data = await r.json().catch(() => ({}));
    } catch (e) { aborted = e instanceof Error && e.name === "AbortError"; status = aborted ? 504 : 0; }
    finally { clearTimeout(timer); }
    attemptNo++;
    const text = (data?.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("").trim();
    const u = data?.usageMetadata || {};
    const ok = status === 200 && text.length > 40;
    bg(admin.from("ai_usage_log").insert({ request_id: requestId, user_id: userId, module: "youtube-transcript", request_type: "video_transcript", provider: "gemini", credential: cred, model: MODEL, attempt_no: attemptNo, is_final: ok, status: ok ? "ok" : "error", http_status: status || null,
      error_code: ok ? null : (aborted ? "TIMEOUT" : status === 429 ? "RATE_LIMIT" : status === 503 ? "OVERLOADED" : "HTTP_" + status), input_tokens: u.promptTokenCount ?? null, output_tokens: u.candidatesTokenCount ?? null, total_tokens: u.totalTokenCount ?? null, token_source: u.totalTokenCount != null ? "provider" : null, latency_ms: Date.now() - t0, retry_count: i === 2 ? 1 : 0, fallback_used: !first }));
    if (ok) return { transcript: text.slice(0, 60000), model: MODEL, credential: cred, covered_seconds: Math.min(durationSec || cap, cap) };
    lastStatus = status || 503;
    lastErr = aborted ? "Gemini took too long to watch this video." : (data?.error?.message || `Gemini HTTP ${status}`);
    if (status === 429) {
      const ids = JSON.stringify(data?.error?.details || []);
      if (/PerDay/i.test(ids)) bg(admin.from("ai_provider_state").upsert({ credential: cred, model: MODEL, cooldown_until: new Date(Date.now() + 3600_000).toISOString(), reason: "RATE_LIMIT_RPD", last_status: 429, updated_at: new Date().toISOString() }));
    }
    if (status === 400) { lastErr = /private|unavailable|not found|invalid/i.test(lastErr) ? "This video is private, age-restricted or unavailable to Gemini." : lastErr; break; }
    first = false;
  }
  throw Object.assign(new Error(lastErr), { status: lastStatus });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  try {
    const authorization = req.headers.get("Authorization") || "", token = authorization.replace(/^Bearer\s+/i, "");
    const sb = createClient(SB_URL, Deno.env.get("SUPABASE_ANON_KEY") || "", { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: { user }, error } = await sb.auth.getUser(token); if (error || !user) return json({ error: "Not authenticated" }, 401);
    const body = await req.json(), videoId = String(body.video_id || "").trim(), resourceId = String(body.resource_id || "").trim(), generate = body.generate === true;
    if (!/^[A-Za-z0-9_-]{11}$/.test(videoId) || !resourceId) return json({ error: "A valid video and resource ID are required." }, 400);
    const { data: resource, error: resourceError } = await sb.from("lucid_resources").select("id,source_url,metadata").eq("id", resourceId).eq("owner_id", user.id).eq("type", "video").maybeSingle();
    if (resourceError || !resource) return json({ error: "The selected video does not belong to this account." }, 404);
    const { data: rv } = await sb.from("resource_videos").select("id,youtube_video_id,duration_seconds,transcript").eq("resource_id", resourceId).limit(1).maybeSingle();
    let storedId = String(resource.metadata?.youtube_video_id || "");
    if (!storedId && resource.source_url) { try { storedId = new URL(resource.source_url).searchParams.get("v") || ""; } catch { storedId = ""; } }
    if (storedId !== videoId && String(rv?.youtube_video_id || "") !== videoId) return json({ error: "The video ID does not match the selected saved resource." }, 403);
    // 1) already saved for this resource
    if (String(rv?.transcript || "").trim()) return json({ video_id: videoId, transcript: rv!.transcript, language: "saved", caption_kind: "saved", cached: true });
    // 2) shared per-video cache (public video content only; no user data)
    const { data: cached } = await admin.from("video_transcript_cache").select("transcript,language,source").eq("youtube_video_id", videoId).maybeSingle();
    let result: any = cached?.transcript ? { transcript: cached.transcript, language: cached.language || "auto", caption_kind: cached.source || "ai_transcript", cached: true } : null;
    if (!result) {
      if (!generate) return json({ error: "No transcript yet. Lucid prepares it when you ask about this video or start a quiz.", needs_generation: true }, 422);
      let p = inflight.get(videoId);
      if (!p) { p = geminiTranscript(videoId, Number(rv?.duration_seconds) || 0, user.id).finally(() => inflight.delete(videoId)); inflight.set(videoId, p); }
      const g = await p;
      await admin.from("video_transcript_cache").upsert({ youtube_video_id: videoId, transcript: g.transcript, language: "auto", source: "ai_transcript", model: g.model, covered_seconds: g.covered_seconds, created_at: new Date().toISOString() });
      result = { transcript: g.transcript, language: "auto", caption_kind: "ai_transcript", cached: false };
    }
    if (rv?.id) { const { error: upErr } = await sb.from("resource_videos").update({ transcript: result.transcript }).eq("id", rv.id); if (upErr) console.warn("save transcript:", upErr.message); }
    return json({ video_id: videoId, ...result });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Transcript retrieval failed." }, 422);
  }
});
