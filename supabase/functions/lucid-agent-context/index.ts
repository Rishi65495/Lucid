import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const PAGE_SIZE = 500;

// Fetch every matching row in bounded pages. The exact count and the rows use
// the same query builder, so summaries never combine a global count with a
// small, unrelated sample.
async function fetchAllRows(buildQuery: () => any) {
  const rows: any[] = [];
  let expectedCount: number | null = null;
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error, count } = await buildQuery().range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    if (expectedCount === null && typeof count === "number") expectedCount = count;
    const page = data || [];
    rows.push(...page);
    if (page.length < PAGE_SIZE || (expectedCount !== null && rows.length >= expectedCount)) break;
  }
  return { data: rows, count: expectedCount ?? rows.length };
}

async function getLearnerContext(sb: any, user: any, request: string, preferredName: string | null) {
  const userId = user.id;
  const q = request.toLowerCase();
  const identityOnly = /\b(my name|what'?s my name|who am i|what is my name|my profile name)\b|मेरा नाम|मेरा नाम क्या|मैं कौन हूं|मैं कौन हूँ/.test(q);
  const asksResources = /\b(resource|library|upload|pdf|video|catalogue|catalog)\b/.test(q);
  const asksAchievements = /\b(achievement|badge|xp|level|streak)\b/.test(q);
  const asksProgress = /\b(progress|summary|analyse|analyze|weak|strong|mastery|accuracy|quiz|performance|study|pages|focus|completion|learning|improve|insight)\b/.test(q);
  const scope = identityOnly ? "identity" : asksProgress ? "progress" : asksResources ? "resources" : asksAchievements ? "achievements" : "overview";

  const profile = await sb.from("profiles").select("display_name,bio,level,xp,weekly_goal").eq("id", userId).maybeSingle();
  if (profile.error) throw profile.error;
  const displayName = preferredName || profile.data?.display_name ||
    user.user_metadata?.display_name || user.user_metadata?.full_name ||
    user.user_metadata?.name || (user.email ? String(user.email).split("@")[0] : null);

  const base = { learner_profile: { display_name: displayName } };
  if (scope === "identity") return { ...base, context_scope: scope };

  const jobs: Record<string, Promise<any>> = {};
  if (scope === "progress" || scope === "overview") {
    jobs.journeys = fetchAllRows(() => sb.from("learning_journeys")
      .select("completion,exposure,understanding,recall,application,last_activity_at,resource_id,catalogue_id,lucid_resources(title,type)", { count: "exact" })
      .eq("owner_id", userId).order("last_activity_at", { ascending: false }));
    jobs.attempts = fetchAllRows(() => sb.from("quiz_attempts")
      .select("score,max_score,completed_at,skipped,result,quizzes(title,quiz_type)", { count: "exact" })
      .eq("user_id", userId).not("completed_at", "is", null)
      .or("skipped.is.false,skipped.is.null").order("completed_at", { ascending: false }));
    jobs.sessions = fetchAllRows(() => sb.from("reading_sessions")
      .select("active_seconds,started_at,ended_at", { count: "exact" })
      .eq("user_id", userId).order("started_at", { ascending: false }));
    jobs.masteryWeak = sb.from("concept_mastery")
      .select("mastery,exposure,understanding,recall,application,updated_at,concepts(title,normalized_key)")
      .eq("user_id", userId).order("mastery", { ascending: true }).limit(5);
    jobs.masteryStrong = sb.from("concept_mastery")
      .select("mastery,exposure,understanding,recall,application,updated_at,concepts(title,normalized_key)")
      .eq("user_id", userId).order("mastery", { ascending: false }).limit(5);
    jobs.availableQuizzes = sb.from("quizzes")
      .select("id,title,quiz_type,created_at,source_context", { count: "exact" })
      .eq("owner_id", userId).order("created_at", { ascending: false }).limit(5);
  }
  if (scope === "resources" || scope === "overview") {
    jobs.resources = sb.from("lucid_resources")
      .select("id,title,type,processing_status,created_at", { count: "exact" })
      .eq("owner_id", userId).order("created_at", { ascending: false }).limit(12);
    jobs.catalogues = sb.from("catalogues")
      .select("id,title,description,created_at").eq("owner_id", userId)
      .order("created_at", { ascending: false }).limit(8);
  }
  if (scope === "achievements" || scope === "overview") {
    jobs.xp = sb.from("user_xp").select("xp,level,streak_days").eq("user_id", userId).maybeSingle();
    jobs.earnedBadges = sb.from("user_badges")
      .select("awarded_at,badges(name,description,family)").eq("user_id", userId)
      .order("awarded_at", { ascending: false }).limit(12);
  }

  const keys = Object.keys(jobs);
  const values = await Promise.all(keys.map(key => jobs[key]));
  const data: Record<string, any> = {};
  values.forEach((value, index) => {
    if (value?.error) throw value.error;
    data[keys[index]] = value;
  });

  const result: Record<string, any> = { ...base, context_scope: scope };
  if (data.journeys || data.masteryWeak || data.attempts || data.sessions) {
    const journeys = data.journeys?.data || [];
    const attempts = data.attempts?.data || [];
    const scoredAttempts = attempts.filter((x: any) =>
      x.score !== null && x.score !== undefined && Number.isFinite(Number(x.score)) && Number(x.max_score) > 0);
    const earned = scoredAttempts.reduce((sum: number, x: any) => sum + Number(x.score), 0);
    const possible = scoredAttempts.reduce((sum: number, x: any) => sum + Number(x.max_score), 0);
    const measuredJourneys = journeys.filter((x: any) => x.completion !== null && x.completion !== undefined && Number.isFinite(Number(x.completion)));
    const completedJourneys = measuredJourneys.filter((x: any) => Number(x.completion) >= 100).length;
    const sessions = data.sessions?.data || [];
    const weak = data.masteryWeak?.data || [];
    const strong = data.masteryStrong?.data || [];

    result.progress_summary = {
      learning_journeys_total: data.journeys?.count ?? journeys.length,
      learning_journeys_with_completion_data: measuredJourneys.length,
      learning_journeys_completed: completedJourneys,
      learning_journeys_in_progress: measuredJourneys.filter((x: any) => Number(x.completion) > 0 && Number(x.completion) < 100).length,
      average_journey_completion_percent: measuredJourneys.length
        ? Math.round(measuredJourneys.reduce((sum: number, x: any) => sum + Number(x.completion), 0) / measuredJourneys.length)
        : null,
      completed_non_skipped_quiz_attempts: data.attempts?.count ?? attempts.length,
      scored_quiz_attempts: scoredAttempts.length,
      quiz_accuracy_percent: possible > 0 ? Math.round(earned / possible * 100) : null,
      quiz_score_points_earned: possible > 0 ? earned : null,
      quiz_score_points_possible: possible > 0 ? possible : null,
      recorded_reading_focus_minutes: Math.round(sessions.reduce((sum: number, x: any) => sum + Number(x.active_seconds || 0), 0) / 60),
      reading_sessions_recorded: data.sessions?.count ?? sessions.length,
    };
    result.learning_journeys = journeys.slice(0, 12).map((x: any) => ({
      resource_title: x.lucid_resources?.title || null,
      resource_type: x.lucid_resources?.type || null,
      completion_percent: x.completion === null || x.completion === undefined ? null : Number(x.completion),
      exposure: x.exposure ?? null,
      understanding: x.understanding ?? null,
      recall: x.recall ?? null,
      application: x.application ?? null,
      last_activity_at: x.last_activity_at || null,
    }));
    result.concept_mastery = {
      weakest: weak.map((x: any) => ({
        concept: x.concepts?.title || x.concepts?.normalized_key || "Untitled concept",
        mastery: x.mastery, exposure: x.exposure, understanding: x.understanding,
        recall: x.recall, application: x.application,
      })),
      strongest: strong.map((x: any) => ({
        concept: x.concepts?.title || x.concepts?.normalized_key || "Untitled concept",
        mastery: x.mastery, exposure: x.exposure, understanding: x.understanding,
        recall: x.recall, application: x.application,
      })),
    };
    result.recent_quiz_attempts = attempts.slice(0, 6).map((x: any) => ({
      score: x.score, max_score: x.max_score, completed_at: x.completed_at,
      skipped: !!x.skipped, title: x.quizzes?.title || null, quiz_type: x.quizzes?.quiz_type || null,
    }));
    result.available_quizzes = {
      library_quiz_count: data.availableQuizzes?.count ?? (data.availableQuizzes?.data || []).length,
      recent: (data.availableQuizzes?.data || []).map((x: any) => ({
        title: x.title, type: x.quiz_type,
        source_title: x.source_context?.source_title || null, created_at: x.created_at,
      })),
    };
    result.recent_focus_sessions = sessions.slice(0, 7);
  }
  if (data.resources || data.catalogues) {
    const resources = data.resources || { data: [], count: 0 };
    result.resource_library = {
      total_resources: resources.count ?? (resources.data || []).length,
      resources: (resources.data || []).map((x: any) => ({
        title: x.title, type: x.type, processing_status: x.processing_status,
      })),
      catalogues: (data.catalogues?.data || []).map((x: any) => ({
        title: x.title, description: x.description,
      })),
    };
  }
  if (data.xp || data.earnedBadges) {
    result.learner_profile = {
      ...result.learner_profile,
      level: data.xp?.data?.level ?? profile.data?.level ?? null,
      xp: data.xp?.data?.xp ?? profile.data?.xp ?? null,
      streak_days: data.xp?.data?.streak_days ?? null,
    };
    result.achievements = (data.earnedBadges?.data || []).map((x: any) => ({
      name: x.badges?.name || null, description: x.badges?.description || null,
      family: x.badges?.family || null, awarded_at: x.awarded_at,
    }));
  }
  return result;
}


function buildProgressReport(context: Record<string, any>) {
  const profile = context.learner_profile || {};
  const p = context.progress_summary || {};
  const lines = [`Progress snapshot${profile.display_name ? " for " + profile.display_name : ""}`];
  const total = Number(p.learning_journeys_total || 0);
  const completed = Number(p.learning_journeys_completed || 0);
  const measured = Number(p.learning_journeys_with_completion_data || 0);

  if (total > 0) {
    lines.push(`Learning journeys: ${completed} of ${total} completed.`);
    if (measured < total) lines.push(`${total - measured} journey(s) do not yet have completion measurements.`);
    if (p.average_journey_completion_percent !== null) {
      lines.push(`Average journey completion: ${p.average_journey_completion_percent}% across ${measured} measured journey(s).`);
    }
    const inProgress = Number(p.learning_journeys_in_progress || 0);
    if (inProgress > 0) lines.push(`${inProgress} journey(s) are in progress.`);
  } else {
    lines.push("No learning journeys are currently tracked. Saved quizzes are separate from learning-journey completion.");
  }

  const attemptCount = Number(p.completed_non_skipped_quiz_attempts || 0);
  if (attemptCount > 0 && p.quiz_accuracy_percent !== null) {
    lines.push(`Quiz activity: ${attemptCount} completed, non-skipped attempt(s); accuracy ${p.quiz_accuracy_percent}% across ${p.scored_quiz_attempts} scored attempt(s).`);
  } else if (attemptCount > 0) {
    lines.push(`Quiz activity: ${attemptCount} completed, non-skipped attempt(s); there is not enough valid score data to calculate accuracy.`);
  } else {
    lines.push("Quiz activity: no completed, non-skipped attempts are recorded.");
  }

  if (Number(p.reading_sessions_recorded || 0) > 0) {
    lines.push(`Reading focus: ${p.recorded_reading_focus_minutes} recorded minute(s) across ${p.reading_sessions_recorded} session(s).`);
  }

  const weak = context.concept_mastery?.weakest || [];
  if (weak.length) {
    lines.push("Concepts to review: " + weak.slice(0, 3).map((x: any) => x.concept).filter(Boolean).join(", ") + ".");
  } else {
    lines.push("Concept mastery: no measured weak/strong concept data is available yet.");
  }

  const savedQuizCount = Number(context.available_quizzes?.library_quiz_count || 0);
  if (savedQuizCount > 0) lines.push(`Saved quiz library: ${savedQuizCount} quiz(es) available for practice; these are not counted as completed learning journeys.`);

  const recent = (context.learning_journeys || []).filter((x: any) => x.resource_title).slice(0, 4);
  if (recent.length) {
    lines.push("Recent learning journeys: " + recent.map((x: any) =>
      x.resource_title + (x.completion_percent === null ? " (completion not measured)" : ` (${x.completion_percent}% complete)`)
    ).join("; ") + ".");
  }
  return lines.join("\n");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "POST only" }), { status: 405, headers: CORS });
  try {
    const auth = req.headers.get("Authorization") || "";
    const token = auth.replace(/^Bearer\s+/i, "");
    if (!token) return new Response(JSON.stringify({ error: "Not authenticated" }), { status: 401, headers: CORS });
    const url = Deno.env.get("SUPABASE_URL") || "";
    const anon = Deno.env.get("SUPABASE_ANON_KEY") || "";
    const sb = createClient(url, anon, { global: { headers: { Authorization: auth } } });
    const me = await sb.auth.getUser(token);
    if (me.error || !me.data.user) return new Response(JSON.stringify({ error: "Not authenticated" }), { status: 401, headers: CORS });

    const body = await req.json();
    const request = String(body.request || "").trim().slice(0, 4000);
    if (!request) return new Response(JSON.stringify({ error: "A question is required." }), { status: 400, headers: CORS });

    const preferredName = String(body.preferred_name || "").trim().slice(0, 80) || null;
    const overview = await getLearnerContext(sb, me.data.user, request, preferredName);
    const history = Array.isArray(body.history) ? body.history.slice(-4).map((m: any) => ({
      role: m.role === "assistant" || m.role === "bot" ? "assistant" : "user",
      content: String(m.content || m.text || "").slice(0, 1200),
    })) : [];

    const prompt = [
      "You are Lucid Agent, the signed-in learner's personal learning assistant. Answer in the learner's language and be concise, specific, and supportive.",
      "Use learner_profile.display_name for identity questions whenever available; never say the name is unknown when it is supplied.",
      "Only use fields present in the supplied context. Context is intentionally scoped to the question; never assume omitted categories are zero.",
      "Use ONLY the supplied learner data for claims about progress, strengths, weaknesses, completions, quiz performance, and resources. Never invent missing measurements. If evidence is absent, say it has not been measured.",
      "Distinguish learning journeys, quiz attempts, available quizzes, reading sessions, and concept mastery. They are different entities and must never be added together or described as the same kind of 'learning item'.",
      "A quiz in available_quizzes is a quiz in the library, NOT proof that a learning journey or learning item was completed. Never infer a journey total from the quiz-library count.",
      "For quiz accuracy, use quiz_accuracy_percent and state that it is calculated from quiz_score_points_earned / quiz_score_points_possible across scored_quiz_attempts. Do not substitute completed_non_skipped_quiz_attempts as the accuracy denominator.",
      "For journey completion, use learning_journeys_total as the total and learning_journeys_completed as completed. If learning_journeys_with_completion_data is lower than the total, disclose that some journeys have no completion measurement.",
      "When summarizing progress, give each metric once only. Do not repeat the same attempt count or percentage in multiple bullets or paragraphs. Prefer a short heading and 3-5 distinct bullets.",
      "Do not say 'remaining N learning items' unless the journey total is positive and the difference is calculated from journey totals. Do not claim a learner is weak or strong without concept_mastery evidence.",
      "Distinguish completion, exposure, understanding, recall, and application. Do not claim an action was saved or progress changed.",
      "For identity questions, answer directly from learner_profile.display_name. For progress questions, cite only measured values and name the denominator. Never invent page counts or trends that are not present.",
      "LEARNER DATA (JSON):",
      JSON.stringify(overview),
      history.length ? "RECENT CONVERSATION (JSON):\n" + JSON.stringify(history) : "",
      "LEARNER QUESTION:\n" + request,
    ].filter(Boolean).join("\n\n");

    return new Response(JSON.stringify({ ok: true, prompt, progress_summary: overview.progress_summary || null, progress_report: overview.context_scope === "progress" ? buildProgressReport(overview) : null, context_version: 3, model_task: "progress_readonly" }), { status: 200, headers: CORS });
  } catch (error) {
    console.error("lucid-agent-context error", error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : "Could not prepare learner context." }), { status: 500, headers: CORS });
  }
});
