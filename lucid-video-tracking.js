/* Lucid video learning tracking + on-demand video transcripts (2026-12-16, approved by RIKS 19:11 IST).
 *
 * 1) Study timer: starts the moment the YouTube player reports PLAYING and stops on pause, buffering,
 *    end, a hidden tab, or when another Lucid tab is already counting (no double counting across tabs).
 *    It ticks live on screen every second.
 * 2) Learning progress: tracks the UNIQUE parts of the video actually watched (re-watching or seeking
 *    does not inflate it; playback faster than 2x only earns 2x credit). The video counts as completed
 *    at 90% watched. Saved to the existing tables:
 *      video_sessions          active_seconds, last position, completion (server triggers award capped
 *                              XP, streaks, goal progress and badges, as before)
 *      resource_item_progress  item_key 'video': furthest position, % watched, watched intervals
 *      learning_events         video_started / video_completed / video_session_ended
 *    Saves every 20 s while playing, on pause/end, when the tab is hidden and on page close (keepalive).
 * 3) Transcripts: YouTube blocks server-side caption downloads, so youtube-transcript now asks Gemini to
 *    watch the public video once and caches the transcript. This file requests it only when the learner
 *    needs it (asking about the video or starting a video quiz), never in bulk.
 * Nothing here changes how AI is called (same callAIGuide / ai-guide / ai-learning paths).
 */
(function () {
  if (window.__lucidVideoTracking) return; window.__lucidVideoTracking = true;
  var TAB = Math.random().toString(36).slice(2), LOCK = 'lucid.videoCountingTab';
  var SAVE_EVERY = 20000, COMPLETE_AT = 0.9, MAX_CREDIT_SPEED = 2;
  var S = null;           // current video session state
  var tickTimer = null, saveTimer = null;

  function sb() { return window.lucidSupabase || (typeof lucidSupabase !== 'undefined' ? lucidSupabase : null); }
  function sess() { return (typeof lucidSession !== 'undefined' && lucidSession) ? lucidSession : null; }
  function uid() { var s = sess(); return s && s.user ? s.user.id : null; }
  function player() { return window.lucidVideoPlayer || null; }
  function st() { return (typeof state !== 'undefined') ? state : null; }
  function fmt(v) { v = Math.max(0, Math.floor(Number(v) || 0)); var h = Math.floor(v / 3600), m = Math.floor((v % 3600) / 60), s = v % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); }
  function toast(m, i) { try { showToast(m, i || '✦'); } catch (_) {} }

  // ---------- watched intervals ----------
  function merge(iv) {
    iv = (iv || []).filter(function (x) { return x && x[1] > x[0]; }).map(function (x) { return [Number(x[0]), Number(x[1])]; }).sort(function (a, b) { return a[0] - b[0]; });
    var out = [];
    iv.forEach(function (x) { var l = out[out.length - 1]; if (l && x[0] <= l[1] + 1) l[1] = Math.max(l[1], x[1]); else out.push([x[0], x[1]]); });
    return out.slice(0, 400);
  }
  function covered(iv, dur) { var t = 0; (iv || []).forEach(function (x) { var a = Math.max(0, x[0]), b = dur > 0 ? Math.min(dur, x[1]) : x[1]; if (b > a) t += b - a; }); return t; }

  // ---------- one counting tab at a time ----------
  function haveLock() {
    try {
      var raw = localStorage.getItem(LOCK), now = Date.now(), cur = raw ? JSON.parse(raw) : null;
      if (!cur || cur.tab === TAB || now - cur.ts > 4000) { localStorage.setItem(LOCK, JSON.stringify({ tab: TAB, ts: now })); return true; }
      return false;
    } catch (_) { return true; }
  }
  function releaseLock() { try { var cur = JSON.parse(localStorage.getItem(LOCK) || 'null'); if (cur && cur.tab === TAB) localStorage.removeItem(LOCK); } catch (_) {} }

  // ---------- timer UI ----------
  function ensureStyle() {
    if (document.getElementById('vtStyle')) return;
    var css = '#video .video-learning-clock{align-items:center}' +
      '#video .vt-dot{width:8px;height:8px;border-radius:50%;background:var(--line,#ccc);display:inline-block;margin-right:6px;vertical-align:middle;transition:background .2s}' +
      '#video .vt-on .vt-dot{background:#22a06b;box-shadow:0 0 0 3px rgba(34,160,107,.18)}' +
      '#video .vt-state{font-weight:600}' +
      '#video .vt-bar{flex:1 1 120px;min-width:100px;height:6px;border-radius:6px;background:var(--line,#e5e5e5);overflow:hidden}' +
      '#video .vt-bar i{display:block;height:100%;width:0;background:var(--accent,#22a06b);border-radius:6px;transition:width .4s}';
    var s = document.createElement('style'); s.id = 'vtStyle'; s.textContent = css; document.head.appendChild(s);
  }
  function bar() {
    var host = document.getElementById('videoPlayerHost'); if (!host) return null;
    var b = document.getElementById('videoLearningClock');
    if (!b) { b = document.createElement('div'); b.id = 'videoLearningClock'; b.className = 'video-learning-clock'; host.insertAdjacentElement('afterend', b); }
    if (!b.dataset.vt) {
      ensureStyle(); b.dataset.vt = '1';
      b.innerHTML = '<span class="vt-status"><span class="vt-dot"></span><span class="vt-state" id="vtState">Timer starts when you press play</span></span>' +
        '<span>Study time <strong id="videoClockStudy">0:00</strong></span>' +
        '<span>Video <strong id="videoClockPosition">0:00</strong> / <strong id="videoClockDuration">0:00</strong></span>' +
        '<span>Watched <strong id="vtPct">0%</strong></span><span class="vt-bar" aria-hidden="true"><i id="vtBar"></i></span>';
    }
    return b;
  }
  function render(label, on) {
    var b = bar(); if (!b) return;
    var p = player(), dur = S ? S.duration : 0;
    try { if (p && p.getDuration) dur = p.getDuration() || dur; } catch (_) {}
    var study = (Number(window.lucidVideoBaseActiveSeconds) || 0) + (Number(window.lucidVideoActiveSeconds) || 0);
    var pct = S && dur > 0 ? Math.min(100, Math.round(100 * covered(S.intervals, dur) / dur)) : 0;
    b.classList.toggle('vt-on', !!on);
    var set = function (id, v) { var e = document.getElementById(id); if (e) e.textContent = v; };
    if (label) set('vtState', label);
    set('videoClockStudy', fmt(study)); set('vtPct', pct + '%' + (S && S.completed ? ' · completed' : ''));
    try { set('videoClockPosition', fmt(p && p.getCurrentTime ? p.getCurrentTime() : 0)); set('videoClockDuration', fmt(dur)); } catch (_) {}
    var bi = document.getElementById('vtBar'); if (bi) bi.style.width = pct + '%';
  }

  // ---------- persistence helpers ----------
  async function loadItem(resourceId) {
    var c = sb(), u = uid(); if (!c || !u) return null;
    var r = await c.from('resource_item_progress').select('id,position,completed,metadata').eq('user_id', u).eq('resource_id', resourceId).eq('item_key', 'video').limit(1).maybeSingle();
    return r.error ? null : r.data;
  }
  function event(type, payload) {
    var c = sb(), u = uid(); if (!c || !u || !S) return;
    c.from('learning_events').insert({ user_id: u, resource_id: S.resourceId, catalogue_id: S.catalogueId, event_type: type, payload: Object.assign({ source: 'youtube_iframe_player' }, payload || {}) }).then(function (r) { if (r.error) console.warn('video event:', r.error.message); });
  }
  function patchBodies(end) {
    var dur = S.duration || 0, watched = covered(S.intervals, dur), pct = dur > 0 ? watched / dur : 0;
    var p = player(), pos = S.lastPos, speed = 1;
    try { pos = p.getCurrentTime() || pos; speed = p.getPlaybackRate() || 1; } catch (_) {}
    S.furthest = Math.max(S.furthest || 0, pos);
    return {
      session: { active_seconds: Math.round(S.active), last_timestamp_seconds: Math.round(pos * 10) / 10, playback_speed: speed, completed: S.completed, ended_at: end ? new Date().toISOString() : null,
        result: { source: 'youtube_iframe_player', tracking: 'v2', watched_unique_seconds: Math.round(watched), percent_watched: Math.round(pct * 1000) / 10, duration_seconds: Math.round(dur), furthest_seconds: Math.round(S.furthest), watched_content_seconds: Math.round(S.contentThisSession), watched_content_total_seconds: Math.round(watched) } },
      item: { user_id: uid(), resource_id: S.resourceId, item_key: 'video', position: Math.round(pos * 10) / 10, speed: speed, completed: S.completed, last_activity_at: new Date().toISOString(),
        metadata: { intervals: S.intervals, watched_seconds: Math.round(watched), percent_watched: Math.round(pct * 1000) / 10, duration_seconds: Math.round(dur), furthest_seconds: Math.round(S.furthest), total_active_seconds: Math.round((S.baseActive || 0) + S.active) } }
    };
  }
  async function save(end) {
    var c = sb(); if (!c || !S || !uid()) return;
    if (S.saving) { S.pendingEnd = S.pendingEnd || end; return; }
    S.saving = true;
    try {
      if (!S.sessionId) await openSessionRow();
      var b = patchBodies(end);
      if (S.sessionId) { var r1 = await c.from('video_sessions').update(b.session).eq('id', S.sessionId).eq('user_id', uid()); if (r1.error) console.warn('video session save:', r1.error.message); }
      var r2 = S.itemId ? await c.from('resource_item_progress').update(b.item).eq('id', S.itemId) : await c.from('resource_item_progress').insert(b.item).select('id').single();
      if (r2.error) console.warn('video progress save:', r2.error.message); else if (!S.itemId && r2.data) S.itemId = r2.data.id;
      syncLegacy();
      if (end) { event('video_session_ended', { active_seconds: Math.round(S.active), percent_watched: b.item.metadata.percent_watched }); S.sessionId = null; S.baseActive = (S.baseActive || 0) + S.active; window.lucidVideoBaseActiveSeconds = S.baseActive; S.active = 0; S.contentThisSession = 0; S.startedEvent = false; window.currentLucidVideoSessionId = null; }
    } finally {
      S.saving = false;
      if (S.pendingEnd) { S.pendingEnd = false; save(true); }
    }
  }
  function beaconSave() { // page close: keepalive REST calls (the Supabase client may not finish in time)
    try {
      if (!S || !S.sessionId || !sess()) return;
      var url = (typeof LUCID_SUPABASE_URL !== 'undefined' ? LUCID_SUPABASE_URL : ''), key = (typeof LUCID_SUPABASE_PUBLISHABLE_KEY !== 'undefined' ? LUCID_SUPABASE_PUBLISHABLE_KEY : '');
      if (!url || !key) return;
      var h = { 'apikey': key, 'Authorization': 'Bearer ' + sess().access_token, 'Content-Type': 'application/json', 'Prefer': 'return=minimal' };
      var b = patchBodies(true);
      fetch(url + '/rest/v1/video_sessions?id=eq.' + S.sessionId + '&user_id=eq.' + uid(), { method: 'PATCH', headers: h, body: JSON.stringify(b.session), keepalive: true });
      if (S.itemId) fetch(url + '/rest/v1/resource_item_progress?id=eq.' + S.itemId, { method: 'PATCH', headers: h, body: JSON.stringify(b.item), keepalive: true });
      S.sessionId = null; window.currentLucidVideoSessionId = null;
    } catch (_) {}
  }
  async function openSessionRow() {
    var c = sb(), u = uid(); if (!c || !u || !S || S.opening) return S && S.opening;
    S.opening = (async function () {
      var pos = 0, speed = 1; try { pos = player().getCurrentTime() || 0; speed = player().getPlaybackRate() || 1; } catch (_) {}
      var r = await c.from('video_sessions').insert({ user_id: u, resource_id: S.resourceId, catalogue_id: S.catalogueId, active_seconds: 0, last_timestamp_seconds: pos, playback_speed: speed, completed: S.completed, result: { source: 'youtube_iframe_player', tracking: 'v2' } }).select('id').single();
      if (r.error) { console.warn('Could not start video session:', r.error.message); return; }
      S.sessionId = r.data.id; window.currentLucidVideoSessionId = r.data.id;
      if (!S.startedEvent) { S.startedEvent = true; event('video_started', { position_seconds: Math.round(pos) }); }
    })();
    try { await S.opening; } finally { if (S) S.opening = null; }
  }
  function syncLegacy() { // keep the existing Videos UI numbers in step
    window.lucidVideoActiveSeconds = S.active; window.lucidVideoBaseActiveSeconds = S.baseActive || 0;
    var dur = S.duration || 0, watched = covered(S.intervals, dur);
    window.lucidVideoBaseWatchedContentSeconds = 0; window.lucidVideoWatchedContentSeconds = watched;
    var it = (window.lucidVideoPlaylistItems || []).find(function (x) { return x.resource_id === S.resourceId; });
    if (it) { it.progress = it.progress || {}; it.progress.active = (S.baseActive || 0) + S.active; it.progress.last = S.lastPos; it.progress.watchedContent = watched; it.progress.completed = S.completed; }
    try { if (window.updateLucidVideoProgressUI) window.updateLucidVideoProgressUI(); } catch (_) {}
  }

  // ---------- session lifecycle ----------
  async function ensureState() {
    var rid = window.currentLucidVideoResourceId; if (!rid || !uid()) return null;
    if (S && S.resourceId === rid) return S;
    if (S) await save(true);
    var s0 = st(), item = await loadItem(rid), md = (item && item.metadata) || {}, dur = 0;
    try { dur = player().getDuration() || 0; } catch (_) {}
    S = { resourceId: rid, catalogueId: (s0 && s0.selectedCatalogueId) || null, sessionId: null, itemId: item ? item.id : null, intervals: merge(md.intervals || []), duration: dur || Number(md.duration_seconds) || Number(window.lucidVideoDuration) || 0,
      completed: !!(item && item.completed), furthest: Number(md.furthest_seconds) || 0, active: 0, contentThisSession: 0, baseActive: Number(window.lucidVideoBaseActiveSeconds) || 0, lastPos: null, lastTick: 0, startedEvent: false };
    return S;
  }
  function tick() {
    if (!S) return;
    var p = player(), playing = false, pos = 0, speed = 1;
    try { playing = p && p.getPlayerState && p.getPlayerState() === 1; pos = p.getCurrentTime() || 0; speed = p.getPlaybackRate() || 1; var d = p.getDuration(); if (d > 0) S.duration = d; } catch (_) {}
    var now = Date.now(), dt = S.lastTick ? Math.min(2, (now - S.lastTick) / 1000) : 0; S.lastTick = now;
    var counting = playing && !document.hidden && haveLock();
    if (counting && dt > 0) {
      S.active += dt;
      if (S.lastPos != null) {
        var delta = pos - S.lastPos;
        if (delta > 0 && delta <= dt * Math.max(speed, 1) * 1.6 + 0.6) { // normal playback (not a seek)
          var credit = Math.min(delta, dt * MAX_CREDIT_SPEED + 0.5);
          S.intervals = merge(S.intervals.concat([[pos - credit, pos]])); S.contentThisSession += credit;
        }
      }
      if (!S.completed && S.duration > 0 && covered(S.intervals, S.duration) >= S.duration * COMPLETE_AT) {
        S.completed = true; var dk = 'lucid.vtDone:' + uid() + ':' + S.resourceId, seen = false; try { seen = !!localStorage.getItem(dk); localStorage.setItem(dk, '1'); } catch (_) {} if (!seen) { event('video_completed', { duration_seconds: Math.round(S.duration) }); toast('Video completed · progress saved', '✓'); } save(false);
      }
    }
    S.lastPos = pos;
    window.lucidVideoActiveSeconds = S.active;
    var label = counting ? 'Study timer running' : (playing && document.hidden ? 'Paused · tab hidden' : (playing ? 'Counting in another Lucid tab' : 'Paused · press play to continue'));
    render(label, counting);
  }
  function startTicking() {
    if (!tickTimer) tickTimer = setInterval(tick, 1000);
    if (!saveTimer) saveTimer = setInterval(function () { var p = player(); try { if (S && p && p.getPlayerState() === 1) save(false); } catch (_) {} }, SAVE_EVERY);
  }

  // Replace the old start/persist hooks (the YouTube player's onStateChange calls these by name).
  window.startLucidVideoSession = async function () {
    var s = await ensureState(); if (!s) return;
    s.lastTick = Date.now(); try { s.lastPos = player().getCurrentTime() || 0; } catch (_) {}
    startTicking(); render('Study timer running', true);
    if (!s.sessionId) await openSessionRow();
  };
  window.persistLucidVideoProgress = async function (endSession) {
    if (!S) return; tick();
    var ended = false; try { ended = player().getPlayerState() === 0; } catch (_) {}
    await save(!!endSession || ended);
    if (!endSession) render(null, false);
  };

  // End the session cleanly when switching videos or leaving the page.
  function wrapPlayerStart() {
    var base = window.startLucidVideoPlayer; if (typeof base !== 'function' || base.__vt) return;
    window.startLucidVideoPlayer = async function (videoId) { if (S) { tick(); await save(true); S = null; } releaseLock(); var r = await base.apply(this, arguments); bar(); render('Timer starts when you press play', false); return r; };
    window.startLucidVideoPlayer.__vt = true;
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden && S) { tick(); save(false); releaseLock(); } });
  window.addEventListener('pagehide', function () { if (S) { tick(); beaconSave(); } releaseLock(); });

  // ---------- on-demand transcript ----------
  var pendingTranscript = null;
  async function ensureTranscript(statusEl) {
    var s0 = st(), ctx = s0 && s0.currentVideoContext; if (!ctx || !ctx.resource_id) return true;
    if (String(ctx.transcript || '').trim()) return true;
    if (pendingTranscript) return pendingTranscript;
    pendingTranscript = (async function () {
      var out = statusEl || document.getElementById('videoAiResponse');
      var msg = 'Lucid is watching this video to prepare its transcript. This takes about 30–60 seconds, and only the first time.';
      if (out) { out.style.display = 'block'; out.textContent = msg; } toast('Preparing this video\'s transcript…', '✦');
      try {
        var c = sb(), v = await c.from('resource_videos').select('youtube_video_id').eq('resource_id', ctx.resource_id).limit(1).maybeSingle();
        if (v.error || !v.data) throw new Error('Could not find this video.');
        var data = await window.invokeLucidFunction('youtube-transcript', { video_id: v.data.youtube_video_id, resource_id: ctx.resource_id, generate: true });
        var t = String((data && data.transcript) || '').trim(); if (!t) throw new Error('No transcript text was returned.');
        if (s0.currentVideoContext && s0.currentVideoContext.resource_id === ctx.resource_id) s0.currentVideoContext = Object.assign({}, s0.currentVideoContext, { transcript: t });
        var inp = document.getElementById('videoTranscriptInput'); if (inp) inp.value = t;
        var lab = document.getElementById('videoTranscriptStatus'); if (lab) lab.textContent = 'Transcript ready';
        if (out && out.textContent === msg) out.textContent = 'Transcript ready. Answering…';
        return true;
      } catch (e) {
        var m = 'Lucid could not prepare a transcript for this video: ' + ((e && e.message) || 'unknown error') + ' Please try again in a minute.';
        if (out) { out.style.display = 'block'; out.textContent = m; } toast('Transcript not ready yet', '⚠');
        return false;
      } finally { pendingTranscript = null; }
    })();
    return pendingTranscript;
  }
  window.ensureLucidVideoTranscript = ensureTranscript;
  function needs() { var s0 = st(); return !!(s0 && s0.currentVideoContext && s0.currentVideoContext.resource_id && !String(s0.currentVideoContext.transcript || '').trim()); }
  function wrapAI() {
    [['callAIGuide', true], ['callLucidAgent', true], ['askAboutCurrentVideo', false], ['generateVideoQuiz', false]].forEach(function (pair) {
      var name = pair[0], returnsText = pair[1], base = window[name];
      if (typeof base !== 'function' || base.__vt) return;
      var w = async function () {
        if (needs()) { var ok = await ensureTranscript(); if (!ok) return returnsText ? 'Lucid could not prepare a transcript for this video yet. Please try again in a minute.' : undefined; }
        return base.apply(this, arguments);
      };
      w.__vt = true; window[name] = w;
    });
  }
  function wrapSelect() { // after opening a video with no transcript yet, explain what will happen instead of "no captions"
    var base = window.selectLucidVideo; if (typeof base !== 'function' || base.__vt) return;
    var w = async function () { var r = await base.apply(this, arguments); try { bar(); render('Timer starts when you press play', false); if (needs()) { var o = document.getElementById('videoAiResponse'); if (o) o.textContent = 'Ask anything about this video or tap Quiz me. Lucid prepares the transcript the first time (about 30–60 seconds).'; var ls = document.getElementById('videoTranscriptSaveStatus'); if (ls) ls.textContent = 'Transcript is prepared automatically when you ask a question or start a quiz.'; } } catch (_) {} return r; };
    w.__vt = true; window.selectLucidVideo = w;
  }
  function wrapAll() { wrapPlayerStart(); wrapAI(); wrapSelect(); }
  wrapAll();
  // Other Lucid files may (re)define these after load; re-apply the wrappers if that happens.
  var n = 0, iv = setInterval(function () { wrapAll(); if (++n > 40) clearInterval(iv); }, 1500);
  document.addEventListener('DOMContentLoaded', wrapAll);
})();
