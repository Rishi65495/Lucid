import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

/*
 * lucid-insights: evidence-based learning insights.
 * - Reads the learner's own state through get_learner_state() using their JWT (RLS applies).
 * - Returns exactly 3 findings + 3 actions, cached for 24 hours in learning_patterns ('ai_insight').
 * - Uses Gemini (same pattern as ai-learning) and falls back to a deterministic summary when AI is unavailable.
 * - Rate limited per user through consume_ai_quota('insights', 10).
 */
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const MODEL = Deno.env.get("GEMINI_MODEL") || "gemini-2.5-flash";
const MODEL_FALLBACKS = [...new Set([MODEL, "gemini-2.5-flash-lite"])];
const KEY = Deno.env.get("GEMINI_API_KEY") || "";
const CACHE_HOURS = 24;
const PAGES = ["home", "library", "catalogues", "reader", "video", "practice", "aiGuide", "analytics", "goals", "rewards", "settings"];

type Finding = { title: string; detail: string; tone?: string };
type Action = { label: string; detail: string; page: string; resource_id?: string | null };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });
const clip = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

async function gemini(prompt: string) {
  let lastError = "Gemini request failed";
  for (const model of MODEL_FALLBACKS) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": KEY },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 1200, responseMimeType: "application/json" },
        }),
        signal: controller.signal,
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok) {
        const text = d?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("").trim() || "";
        if (text) return { text, model };
        lastError = "Gemini returned an empty response.";
      } else {
        lastError = d?.error?.message || `Gemini HTTP ${r.status}`;
        if (![404, 429, 500, 502, 503, 504].includes(r.status)) break;
      }
    } catch (e) {
      lastError = e instanceof Error ? e.message : "Network error";
    } finally {
      clearTimeout(timeout);
    }
  }
  throw new Error(lastError);
}

function parseJson(text: string): any {
  const t = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try { return JSON.parse(t); } catch {
    const a = t.indexOf("{"), b = t.lastIndexOf("}");
    if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch { /* ignore */ } }
    return null;
  }
}

/* Deterministic insights: every statement is computed from recorded evidence. */
function deterministic(state: any): { findings: Finding[]; actions: Action[] } {
  const s = state?.signals || {}, w = state?.week || {}, m = state?.metrics || {};
  const findings: Finding[] = [];
  const actions: Action[] = [];
  const minutes = Number(w.total_minutes) || 0, goal = Number(w.goal_minutes) || 200;
  const pct = goal ? Math.round((minutes / goal) * 100) : 0;
  const active = Number(s.active_days_14) || 0;
  findings.push({
    title: minutes ? `${minutes} of ${goal} weekly minutes (${pct}%)` : "No study time recorded this week",
    detail: minutes
      ? `You were active on ${active} of the last 14 days. ${Number(s.minutes_left) > 0 ? `${s.minutes_left} minutes remain with ${s.days_left_in_week} day(s) left this week.` : "Weekly target reached."}`
      : `Reading and video sessions count toward your ${goal}-minute weekly goal. You were active on ${active} of the last 14 days.`,
    tone: minutes >= goal ? "positive" : "neutral",
  });
  const weak = Array.isArray(s.weak_concepts) ? s.weak_concepts : [];
  if (weak.length) {
    findings.push({
      title: `Weakest concept: ${clip(weak[0].name, 70)} (${weak[0].mastery}%)`,
      detail: `${weak.length} concept(s) are below 70% mastery. Evidence comes from submitted quizzes only, so more attempts make this more reliable.`,
      tone: "attention",
    });
    actions.push({ label: `Practise ${clip(weak[0].name, 50)}`, detail: "Generate a short quiz from the source that covers this concept.", page: "practice" });
  } else if (Number(m.quizzes_submitted) === 0) {
    findings.push({ title: "Mastery is not measured yet", detail: "Submit a practice quiz from one of your PDFs or videos to start building concept-level evidence.", tone: "neutral" });
    actions.push({ label: "Take your first practice quiz", detail: "Choose a source in Practice and answer five questions.", page: "practice" });
  }
  const trend = s.quiz_trend || {};
  if (trend.recent != null && trend.previous != null) {
    const diff = Number(trend.recent) - Number(trend.previous);
    findings.push({
      title: diff >= 0 ? `Quiz accuracy up ${diff} points` : `Quiz accuracy down ${Math.abs(diff)} points`,
      detail: `Your last three quizzes averaged ${trend.recent}% compared with ${trend.previous}% before that.`,
      tone: diff >= 0 ? "positive" : "attention",
    });
  }
  const stalled = Array.isArray(s.stalled) ? s.stalled : [];
  if (stalled.length) {
    findings.push({ title: `"${clip(stalled[0].title, 60)}" has been idle ${stalled[0].days_idle} days`, detail: "Unfinished resources are easier to complete when you return within a week.", tone: "attention" });
    actions.push({ label: `Resume ${clip(stalled[0].title, 50)}`, detail: "Pick up where you left off.", page: stalled[0].type === "pdf" ? "reader" : "video", resource_id: stalled[0].resource_id });
  }
  const risk = Array.isArray(s.goals_at_risk) ? s.goals_at_risk : [];
  if (risk.length) {
    findings.push({ title: `Goal behind schedule: ${clip(risk[0].title, 60)}`, detail: `It is ${risk[0].pct}% complete. Adjust the deadline or plan a focused session for it.`, tone: "attention" });
    actions.push({ label: "Review your goals", detail: "Update targets or deadlines so they stay realistic.", page: "goals" });
  }
  if (s.best_window?.window) {
    findings.push({ title: `You focus most in the ${s.best_window.window}`, detail: `${s.best_window.minutes} minutes of your last 60 days of study started around ${s.best_window.hour}:00.`, tone: "positive" });
  }
  if (Number(s.reviews_due) > 0) actions.push({ label: `Review ${s.reviews_due} due item(s)`, detail: "Spaced review keeps recent learning from fading.", page: "practice" });
  if (Number(s.minutes_left) > 0) {
    const perDay = Math.min(45, Math.max(15, Math.ceil(Number(s.minutes_left) / Math.max(1, Number(s.days_left_in_week) || 1))));
    actions.push({ label: `Plan a ${perDay}-minute focus session`, detail: "Open a resource in the reading room and start the focus timer.", page: "reader" });
  }
  if (!Number(m.goals_created)) actions.push({ label: "Set a learning goal", detail: "Goals turn your study time into measurable progress.", page: "goals" });
  if (!Number(m.resources_added)) actions.push({ label: "Add your first resource", detail: "Upload a PDF or import a YouTube lesson.", page: "library" });
  actions.push({ label: "Ask the AI Guide for a study plan", detail: "Get a plan based on your recorded progress.", page: "aiGuide" });
  if (findings.length < 3) findings.push({ title: `${Number(m.xp) || 0} XP · ${Number(m.streak_days) || 0}-day streak`, detail: "XP and streaks are awarded by the server from recorded learning activity.", tone: "neutral" });
  return { findings: findings.slice(0, 3), actions: actions.slice(0, 3) };
}

function sanitize(raw: any, fallback: { findings: Finding[]; actions: Action[] }) {
  const f = Array.isArray(raw?.findings) ? raw.findings : [];
  const a = Array.isArray(raw?.actions) ? raw.actions : [];
  const findings: Finding[] = f.map((x: any) => ({ title: clip(x?.title, 110), detail: clip(x?.detail, 320), tone: ["positive", "attention", "neutral"].includes(x?.tone) ? x.tone : "neutral" }))
    .filter((x: Finding) => x.title && x.detail).slice(0, 3);
  const actions: Action[] = a.map((x: any) => ({ label: clip(x?.label, 80), detail: clip(x?.detail, 220), page: PAGES.includes(x?.page) ? x.page : "home", resource_id: /^[0-9a-f-]{36}$/i.test(String(x?.resource_id || "")) ? x.resource_id : null }))
    .filter((x: Action) => x.label).slice(0, 3);
  while (findings.length < 3 && fallback.findings[findings.length]) findings.push(fallback.findings[findings.length]);
  while (actions.length < 3 && fallback.actions[actions.length]) actions.push(fallback.actions[actions.length]);
  return { findings, actions };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  try {
    const auth = req.headers.get("Authorization") || "";
    const token = auth.replace(/^Bearer\s+/i, "");
    const supabase = createClient(Deno.env.get("SUPABASE_URL") || "", Deno.env.get("SUPABASE_ANON_KEY") || "", { global: { headers: { Authorization: auth } } });
    const { data: { user }, error: userError } = await supabase.auth.getUser(token);
    if (userError || !user) return json({ error: "Not authenticated" }, 401);
    const body = await req.json().catch(() => ({}));
    const force = Boolean(body?.force);

    const { data: state, error: stateError } = await supabase.rpc("get_learner_state");
    if (stateError || !state) return json({ error: "Could not read learner state: " + (stateError?.message || "empty") }, 500);

    const cached = state.insight;
    const ageHours = cached?.generated_at ? (Date.now() - new Date(cached.generated_at).getTime()) / 3600000 : Infinity;
    // Even a forced refresh reuses an AI insight younger than 10 minutes, to keep cost and quota in check.
    if (cached?.findings && (ageHours < (force ? 1 / 6 : CACHE_HOURS)) && (!force || cached.source === "gemini")) {
      return json({ ...cached, cached: true });
    }

    const fallback = deterministic(state);
    let result = fallback, source = "deterministic", model: string | null = null;

    const { data: quota } = await supabase.rpc("consume_ai_quota", { p_kind: "insights", p_daily_limit: 10 });
    const allowed = quota?.allowed !== false;
    if (KEY && allowed) {
      const evidence = {
        week: state.week, streak: state.streak, xp: state.xp, metrics: state.metrics, signals: state.signals,
        goals: (state.goals || []).slice(0, 5).map((g: any) => ({ title: g.title, target_type: g.target_type, target_value: g.target_value, current: g.current, pct: g.pct, pace: g.pace, deadline: g.deadline })),
        activity_14d: state.activity,
      };
      const prompt = [
        "You are Lucid, a calm, precise learning coach. Analyse ONLY the recorded evidence below.",
        "Return JSON: {\"findings\":[{\"title\":\"\",\"detail\":\"\",\"tone\":\"positive|attention|neutral\"}],\"actions\":[{\"label\":\"\",\"detail\":\"\",\"page\":\"\",\"resource_id\":null}]}",
        "Exactly 3 findings and 3 actions. Findings must cite real numbers from the evidence. Never invent data; if something is not measured, say so.",
        "Titles under 80 characters, details under 220 characters, plain language, no emoji.",
        "Allowed page values: " + PAGES.join(", ") + ". Use resource_id only when it appears in the evidence.",
        "EVIDENCE:\n" + JSON.stringify(evidence).slice(0, 9000),
      ].join("\n\n");
      try {
        const ai = await gemini(prompt);
        const parsed = parseJson(ai.text);
        if (parsed) { result = sanitize(parsed, fallback); source = "gemini"; model = ai.model; }
      } catch (e) {
        console.warn("lucid-insights: AI unavailable, using deterministic insights:", e instanceof Error ? e.message : e);
      }
    }

    const generated_at = new Date().toISOString();
    const record = { findings: result.findings, actions: result.actions, source, model, generated_at };
    const { error: saveError } = await supabase.from("learning_patterns").upsert({
      user_id: user.id, pattern_key: "ai_insight", dimension: "insight", evidence: record,
      confidence: source === "gemini" ? 0.8 : 0.6, detected_at: generated_at, active: true,
    }, { onConflict: "user_id,pattern_key" });
    if (saveError) console.warn("lucid-insights: cache write failed:", saveError.message);

    // Keep the top action visible in the existing recommendations table.
    const top = result.actions[0];
    if (top) {
      const { error: recError } = await supabase.from("recommendations").insert({
        user_id: user.id, resource_id: top.resource_id || null, action_type: "insight:" + top.page,
        reason: clip(top.label + " — " + top.detail, 400), priority: 1,
      });
      if (recError) console.warn("lucid-insights: recommendation not saved:", recError.message);
    }
    return json({ ...record, cached: false, quota_exhausted: !allowed });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Unexpected error" }, 500);
  }
});
