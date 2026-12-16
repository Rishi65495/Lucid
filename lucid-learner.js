// 2026-12-16 AI request de-duplication (approved by RIKS): an identical edge-function call that is already in flight
// (same function + same body, e.g. a double click or a re-render) shares the first request instead of sending a second
// one. Different requests, timeouts, the local Ollama bridge and every caller stay exactly as they were.
(function(){
  if(typeof window.invokeLucidFunction!=='function'||window.invokeLucidFunction.__lucidDedup)return;
  const sendOnce=window.invokeLucidFunction, inflight=new Map();
  window.invokeLucidFunction=function(name,body){
    let key; try{key=String(name)+'|'+JSON.stringify(body||{});}catch(_){return sendOnce(name,body);}
    if(inflight.has(key))return inflight.get(key);
    const pending=sendOnce(name,body).finally(()=>inflight.delete(key));
    inflight.set(key,pending); return pending;
  };
  window.invokeLucidFunction.__lucidDedup=true;
})();
// 2026-12-16 AI answer formatting (approved by RIKS): load lucid-format.js, which shows AI answers as clean formatted text
// (headings, lists, tables, code). Display only; no change to how AI is called.
(function(){if(window.__lucidFormat||document.querySelector('script[data-lucid-format]'))return;var s=document.createElement('script');s.src='lucid-format.js?v=1';s.setAttribute('data-lucid-format','1');document.head.appendChild(s);})();
// 2026-12-16 interface trims (approved by RIKS): load lucid-shell.js (flashcards hidden, Videos without transcript/notes).
(function(){if(document.querySelector('script[data-lucid-shell]'))return;var s=document.createElement('script');s.src='lucid-shell.js?v=3';s.setAttribute('data-lucid-shell','1');document.head.appendChild(s);})();
// 2026-12-16 video learning tracking + on-demand video transcripts (approved by RIKS 19:11 IST): live study timer from PLAYING,
// unique-watch % and completion, saved to video_sessions/resource_item_progress/learning_events. No change to how AI is called.
(function(){if(window.__lucidVideoTracking||document.querySelector('script[data-lucid-vt]'))return;var s=document.createElement('script');s.src='lucid-video-tracking.js?v=1';s.setAttribute('data-lucid-vt','1');document.head.appendChild(s);})();
// 2026-12-16 Gemini-style home (approved by RIKS): load lucid-agent.js (Lucid Agent chat as the main screen, "+" resource picker, in-chat quizzes, sidebar).
(function(){if(document.querySelector('script[data-lucid-agent]'))return;var s=document.createElement('script');s.src='lucid-agent.js?v=5';s.setAttribute('data-lucid-agent','1');document.head.appendChild(s);})();
// 2026-12-17 tweaks (approved by RIKS): compact reading room, simpler Insights and Catalogues, Goals inside Settings.
(function(){if(document.querySelector('script[data-lucid-tweaks]'))return;var s=document.createElement('script');s.src='lucid-tweaks.js?v=1';s.setAttribute('data-lucid-tweaks','1');document.head.appendChild(s);})();
/* Lucid learner layer.
 * One server-side source of truth (get_learner_state) drives XP, level, streak, weekly progress,
 * goals, achievements, the Getting started checklist, insights and notifications.
 * The browser never writes XP, badges or mastery; it only reads state and records activity.
 * Loaded after lucid-integration.js. Uses the shared globals: lucidSupabase, lucidSession, state,
 * openPage, openModal, closeModal, showToast.
 */
(function(){
'use strict';

/* ---------- Icons (inline SVG line icons) ---------- */
const ICON_PATHS={
  volume:'<path d="M4 9.5h3.5L12 5v14l-4.5-4.5H4Z"/><path d="M16 9a4 4 0 0 1 0 6"/><path d="M18.5 6.5a7.5 7.5 0 0 1 0 11"/>',
  today:'<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-5h4v5"/>',
  library:'<path d="M4 19.5V5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2.5Z"/><path d="M8 7h6"/>',
  catalogue:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  reader:'<path d="M2 5.5C4.5 4 7.5 4 12 6c4.5-2 7.5-2 10-.5V19c-2.5-1.5-5.5-1.5-10 .5-4.5-2-7.5-2-10-.5Z"/><path d="M12 6v13.5"/>',
  video:'<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="m10 9 5 3-5 3Z"/>',
  practice:'<path d="M9 11.5 11.2 14 15.5 9.5"/><rect x="3" y="3" width="18" height="18" rx="3"/>',
  spark:'<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/>',
  chart:'<path d="M3 20h18"/><path d="M6 16v-5M11 16V7M16 16v-8M21 16v-3"/>',
  goal:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  award:'<circle cx="12" cy="9" r="6"/><path d="M8.5 13.8 7 21l5-2.7 5 2.7-1.5-7.2"/>',
  users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14a6.5 6.5 0 0 1 3.5 6"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  bell:'<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon:'<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/>',
  flame:'<path d="M12 22c4 0 7-2.7 7-6.8 0-3.7-2.6-6.1-4.3-8.2-.4 2-1.4 3.2-2.7 3.9.3-3.4-1.3-6.4-4-7.9.2 3.3-1.6 5.2-3 7.2A8.6 8.6 0 0 0 5 15.2C5 19.3 8 22 12 22Z"/>',
  check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  lock:'<rect x="4.5" y="10.5" width="15" height="10" rx="2"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/>',
  arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>',
  logout:'<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l-5-5 5-5M5 12h11"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  book:'<path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H20v15H5.5A1.5 1.5 0 0 0 4 19.5Z"/><path d="M4 19.5A1.5 1.5 0 0 0 5.5 21H20"/>',
  flag:'<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
  upload:'<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  quiz:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.3 2.4c-.5.2-.8.7-.8 1.2V14"/><path d="M12 17.2v.1"/>',
  star:'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9Z"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5Z"/><path d="m3 13 9 5 9-5"/>',
  trend:'<path d="M3 17 9.5 10.5l4 4L21 7"/><path d="M15 7h6v6"/>',
  target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  trophy:'<path d="M8 21h8M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0Z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  calendar:'<rect x="3" y="4.5" width="18" height="16.5" rx="2"/><path d="M3 9.5h18M8 3v3M16 3v3"/>',
  message:'<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.8A8 8 0 1 1 21 12Z"/>',
  download:'<path d="M12 4v12M7 11l5 5 5-5"/><path d="M4 20h16"/>',
  close:'<path d="M6 6l12 12M18 6 6 18"/>',
  compass:'<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5Z"/>',
  zap:'<path d="M13 2 4 14h7l-1 8 9-12h-7Z"/>',
  graduation:'<path d="m2 9 10-5 10 5-10 5Z"/><path d="M6 11v5c3 2.5 9 2.5 12 0v-5"/>'
};
const ICON_ALIAS={home:'today',dashboard:'chart',catalogues:'catalogue',rewards:'award',goals:'goal',analytics:'chart',leaderboard:'users',profile:'user',aiGuide:'spark',pages:'book',fire:'flame',sparkle:'spark',brain:'layers'};
function icon(name,size){
  const key=ICON_PATHS[name]?name:(ICON_ALIAS[name]||'spark');
  const s=size||18;
  return '<svg class="lx-icon" width="'+s+'" height="'+s+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+ICON_PATHS[key]+'</svg>';
}
window.lucidIcon=icon;

const esc=v=>String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const $=id=>document.getElementById(id);
const setText=(id,v)=>{const el=$(id);if(el)el.textContent=v;};
const fmtMinutes=v=>{const n=Math.max(0,Math.round(Number(v)||0)),h=Math.floor(n/60),m=n%60;return h?(h+'h '+(m?m+'m':'')).trim():n+'m';};
const signedIn=()=>typeof lucidSession!=='undefined'&&lucidSession&&lucidSession.user;
const db=()=>typeof lucidSupabase!=='undefined'?lucidSupabase:null;
const toast=(msg,ic)=>{if(typeof showToast==='function')showToast(msg,ic||'✓');};
const go=page=>{if(typeof openPage==='function')openPage(page);};

/* ---------- Theme (light / dark / system) ---------- */
const THEME_KEY='lucid-theme';
function systemDark(){try{return window.matchMedia('(prefers-color-scheme: dark)').matches;}catch(_){return false;}}
function storedThemePref(){try{return localStorage.getItem(THEME_KEY)||'';}catch(_){return '';}}
function applyTheme(pref){
  const p=pref==='dark'||pref==='light'?pref:'system';
  const dark=p==='dark'||(p==='system'&&systemDark());
  document.documentElement.dataset.theme=dark?'dark':'light';
  document.documentElement.dataset.themePref=p;
  const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute('content',dark?'#111214':'#fbfbfa');
  const btn=$('themeToggle');if(btn){btn.innerHTML=icon(dark?'sun':'moon',18);btn.setAttribute('aria-label',dark?'Switch to light mode':'Switch to dark mode');btn.title=dark?'Light mode':'Dark mode';}
  document.querySelectorAll('[data-theme-choice]').forEach(b=>{const on=b.dataset.themeChoice===p;b.classList.toggle('active',on);b.setAttribute('aria-pressed',on?'true':'false');});
}
function setTheme(pref,persist){
  try{localStorage.setItem(THEME_KEY,pref);}catch(_){}
  applyTheme(pref);
  if(persist!==false&&signedIn()){db().from('profiles').update({theme:pref,updated_at:new Date().toISOString()}).eq('id',lucidSession.user.id).then(r=>{if(r.error)console.warn('Theme not saved:',r.error.message);});}
}
window.setLucidTheme=setTheme;
window.toggleLucidTheme=function(){setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark');};
try{window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{if((storedThemePref()||'system')==='system')applyTheme('system');});}catch(_){}
applyTheme(storedThemePref()||'system');

/* ---------- Icon placeholders ---------- */
function decorateIcons(root){
  (root||document).querySelectorAll('[data-icon]').forEach(el=>{if(!el.querySelector('svg'))el.innerHTML=icon(el.dataset.icon,Number(el.dataset.size)||18);});
}
window.decorateLucidIcons=decorateIcons;

/* ---------- Learner state ---------- */
let learner=null,loading=null,refreshTimer=null,lastEarned=null;
window.getLucidLearnerState=()=>learner;

async function fetchState(){
  if(!signedIn())return null;
  const {data,error}=await db().rpc('get_learner_state');
  if(error)throw error;
  return data;
}
window.refreshLucidLearnerState=function(opts){
  if(!signedIn())return Promise.resolve(null);
  if(loading)return loading;
  loading=fetchState().then(data=>{
    if(!data)return null;
    const prev=learner;learner=data;
    announceChanges(prev,data,opts&&opts.silent);
    renderAll(data);
    return data;
  }).catch(error=>{console.warn('Lucid learner state unavailable:',(error&&error.message)||error);return null;}).finally(()=>{loading=null;});
  return loading;
};
window.scheduleLucidRefresh=function(delay){clearTimeout(refreshTimer);refreshTimer=setTimeout(()=>window.refreshLucidLearnerState(),delay==null?900:delay);};

function announceChanges(prev,next,silent){
  const xp=Number(next&&next.xp&&next.xp.total)||0;
  const recent=(next&&next.achievements&&next.achievements.recent)||[];
  if(prev&&!silent){
    const gained=xp-(Number(prev.xp&&prev.xp.total)||0);
    if(gained>0)toast('+'+gained+' XP · '+xp.toLocaleString()+' total','✦');
    const before=new Set(lastEarned||[]);
    recent.filter(a=>!before.has(a.slug)).slice(0,2).forEach((a,i)=>setTimeout(()=>toast('Achievement unlocked: '+a.name,'★'),1600*(i+1)));
    if(Number(next.xp&&next.xp.level)>Number(prev.xp&&prev.xp.level))setTimeout(()=>toast('Level '+next.xp.level+' reached · '+next.xp.title,'▲'),900);
  }
  lastEarned=recent.map(a=>a.slug);
}

function renderAll(s){
  [renderSidebar,renderToday,renderChecklist,renderStreakAndWeek].forEach(fn=>{try{fn(s);}catch(e){console.warn(e);}});
  try{renderInsight(s.insight,s);}catch(e){console.warn(e);}
  try{renderNotificationsDot(s.unread_notifications);}catch(e){console.warn(e);}
  try{syncSettingsForm(s.profile);}catch(e){console.warn(e);}
  try{maybeStartOnboarding(s);}catch(e){console.warn(e);}
  try{syncTimezone(s);}catch(e){console.warn(e);}
}

function renderSidebar(s){
  const x=s.xp||{};
  if(typeof state!=='undefined'){state.xp=Number(x.total)||0;state.level=Number(x.level)||1;state.streak=Number(s.streak&&s.streak.current)||0;state.weeklyGoal=Number(s.week&&s.week.goal_minutes)||200;}
  setText('sideXP',(Number(x.total)||0).toLocaleString()+' XP');
  setText('sideLevel','Level '+(x.level||1)+' · '+(x.title||'Curious'));
  const fill=$('sideXPFill');if(fill)fill.style.width=Math.max(0,Math.min(100,Number(x.pct)||0))+'%';
  const track=document.querySelector('#sidebar .xp-track');
  if(track){track.setAttribute('role','progressbar');track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');track.setAttribute('aria-valuenow',String(Math.round(Number(x.pct)||0)));track.setAttribute('aria-label','Progress to level '+((x.level||1)+1));}
  setText('sideXPNext',x.next_level_xp?((x.next_level_xp-(x.total||0)).toLocaleString()+' XP to level '+((x.level||1)+1)):'');
  setText('sideProfileRole','Level '+(x.level||1)+' · '+(x.title||'Curious'));
  const name=s.profile&&s.profile.display_name;
  if(name){setText('sideProfileName',name);if(typeof state!=='undefined')state.preferences.name=name;const av=$('sideAvatar');if(av&&!av.querySelector('img'))av.textContent=name.trim().charAt(0).toUpperCase();}
  setText('profileLevel',x.level||1);setText('profileXP',(Number(x.total)||0).toLocaleString());
}

function renderStreakAndWeek(s){
  const st=s.streak||{},w=s.week||{};
  const cur=Number(st.current)||0;
  setText('streakValue',cur);setText('streakSmall',cur);
  setText('streakStatus',cur?(st.active_today?'Active today':'Study today to keep it'):'No streak yet');
  setText('streakLabel','Best '+(Number(st.best)||0)+' day'+(Number(st.best)===1?'':'s'));
  const sp=$('streakProgress');if(sp)sp.style.width=Math.min(100,cur/7*100)+'%';
  const goal=Number(w.goal_minutes)||200,mins=Number(w.total_minutes)||0,pct=Math.min(100,Math.round(mins/goal*100));
  setText('focusHours',fmtMinutes(mins));setText('weeklyPercent',pct+'%');setText('focusGoalLabel',goal+' min');
  setText('focusLeft',mins>=goal?'Weekly goal reached':fmtMinutes(goal-mins)+' to go');
  const wp=$('weeklyProgress');if(wp)wp.style.width=pct+'%';
  setText('profileWeeklyGoal',goal);
  const strip=$('todayActivity');
  if(strip){
    const days=(s.activity||[]).slice(-14);
    strip.innerHTML=days.map(d=>{const m=Number(d.minutes)||0,ev=Number(d.events)||0,lvl=m>=45?4:m>=20?3:(m>0||ev>3)?2:ev>0?1:0;const label=new Date(d.date+'T12:00:00').toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});return '<span class="lx-day l'+lvl+'" title="'+esc(label+': '+m+' min, '+ev+' events')+'"><span class="sr-only">'+esc(label+': '+m+' minutes')+'</span></span>';}).join('');
  }
}

/* ---------- Today page ---------- */
function paceLabel(p){return {done:'Done',open:'No deadline',overdue:'Overdue',at_risk:'Behind',on_track:'On track'}[p]||'Active';}
function relTime(at){if(!at)return 'recently';const d=(Date.now()-new Date(at).getTime())/1000;if(d<90)return 'just now';if(d<3600)return Math.round(d/60)+' min ago';if(d<86400)return Math.round(d/3600)+' h ago';const days=Math.round(d/86400);return days===1?'yesterday':days+' days ago';}
function renderToday(s){
  const name=(s.profile&&s.profile.display_name)||'there';
  const h=new Date().getHours(),greeting=h<5?'Good evening':h<12?'Good morning':h<17?'Good afternoon':'Good evening';
  setText('dashGreet',greeting+', '+name.split(' ')[0]+'.');
  const kicker=$('dashKicker');if(kicker)kicker.textContent=new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'});
  const cont=$('todayContinue');
  if(cont){
    const c=s.continue;
    if(c&&c.resource_id){
      cont.innerHTML='<div class="lx-continue-icon">'+icon(c.type==='pdf'?'reader':'video',20)+'</div><div class="lx-continue-body"><div class="kicker">Continue where you left off</div><strong>'+esc(c.title||'Untitled resource')+'</strong><span class="muted small-text">Last active '+esc(relTime(c.at))+'</span></div><button class="primary-button btn-sm" type="button">Resume '+icon('arrow',14)+'</button>';
      cont.querySelector('button').onclick=()=>{if(window.openLucidResource)window.openLucidResource(c.resource_id).catch(e=>toast(e.message,'⚠'));};
    }else{
      cont.innerHTML='<div class="lx-continue-icon">'+icon('upload',20)+'</div><div class="lx-continue-body"><div class="kicker">Start learning</div><strong>Add your first PDF or YouTube lesson</strong><span class="muted small-text">Lucid builds quizzes, notes and insights from your own material.</span></div><button class="primary-button btn-sm" type="button">Add resource '+icon('arrow',14)+'</button>';
      cont.querySelector('button').onclick=()=>openModal('uploadModal');
    }
    cont.hidden=false;
  }
  const goals=$('todayGoals');
  if(goals){
    const active=(s.goals||[]).filter(g=>g.status!=='completed').slice(0,3);
    if(!active.length)goals.innerHTML='<div class="lx-empty-inline">'+icon('goal',18)+'<span>No active goals. <button type="button" class="lx-link" data-open-goal="1">Set one</button> to measure progress.</span></div>';
    else goals.innerHTML=active.map(g=>'<div class="lx-goal-mini"><div class="lx-goal-mini-top"><span>'+esc(g.title)+'</span><span class="lx-pace '+esc(g.pace)+'">'+esc(paceLabel(g.pace))+'</span></div><div class="progress-track"><span class="progress-fill" style="width:'+Math.max(0,Math.min(100,Number(g.pct)||0))+'%"></span></div></div>').join('');
    goals.querySelectorAll('[data-open-goal]').forEach(b=>b.onclick=()=>{go('goals');openModal('goalModal');});
  }
  const next=$('todayNextBadge');
  if(next){
    const ach=s.achievements||{},n=(ach.next||[])[0];
    next.innerHTML=n?('<span class="lx-badge-mini">'+icon(n.icon||'award',18)+'</span><span class="lx-badge-body"><span class="kicker">Next achievement</span><strong>'+esc(n.name)+'</strong><span class="progress-track"><span class="progress-fill" style="width:'+(Number(n.pct)||0)+'%"></span></span><span class="muted small-text">'+esc(Math.min(Number(n.progress)||0,Number(n.target)||0))+' / '+esc(n.target)+' · '+esc(n.hint||n.description||'')+'</span></span>')
      :'<span class="lx-badge-mini">'+icon('award',18)+'</span><span class="lx-badge-body"><span class="kicker">Achievements</span><strong>'+(ach.earned||0)+' of '+(ach.total||0)+' earned</strong></span>';
    next.onclick=()=>go('rewards');
  }
}

/* ---------- Getting started checklist ---------- */
function renderChecklist(s){
  const host=$('gettingStarted');if(!host)return;
  // 2026-12-16: AI Guide is now the Lucid Agent; relabel that step (the server key 'ai' still ticks on any AI question event).
  const items=(s.checklist||[]).map(i=>i&&i.key==='ai'?Object.assign({},i,{label:'Ask Lucid Agent a question',page:'agent'}):i);const done=items.filter(i=>i.done).length;
  const dismissed=s.profile&&s.profile.onboarding&&s.profile.onboarding.checklist_dismissed;
  if(!items.length||dismissed){host.hidden=true;return;}
  host.hidden=false;
  const pct=Math.round(done/items.length*100);
  host.innerHTML='<div class="lx-card-head"><div><div class="kicker">Getting started</div><h3>'+(done===items.length?'You are all set':'Set up your learning space')+'</h3></div><span class="tag">'+done+' / '+items.length+'</span></div>'+
    '<div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+pct+'" aria-label="Getting started progress"><span class="progress-fill" style="width:'+pct+'%"></span></div>'+
    '<ul class="lx-checklist">'+items.map(i=>'<li class="'+(i.done?'done':'')+'"><span class="lx-check" aria-hidden="true">'+(i.done?icon('check',13):'')+'</span><span class="lx-check-label">'+esc(i.label)+(i.done?'<span class="sr-only"> (done)</span>':'')+'</span>'+(i.done?'':'<button type="button" class="lx-link" data-page="'+esc(i.page)+'" data-key="'+esc(i.key)+'">Start</button>')+'</li>').join('')+'</ul>'+
    '<div class="lx-card-foot"><button type="button" class="lx-link" id="checklistDismiss">'+(done===items.length?'Hide checklist':'Hide for now')+'</button><button type="button" class="lx-link" id="checklistTour">Replay welcome tour</button></div>';
  host.querySelectorAll('button[data-key]').forEach(b=>b.onclick=()=>{
    if(b.dataset.key==='resource')openModal('uploadModal');
    else if(b.dataset.key==='goal'){go('goals');openModal('goalModal');}
    else go(b.dataset.page);
  });
  const dis=$('checklistDismiss');if(dis)dis.onclick=()=>{saveOnboarding({checklist_dismissed:true}).then(()=>{host.hidden=true;}).catch(()=>{});};
  const tour=$('checklistTour');if(tour)tour.onclick=()=>window.openLucidOnboarding(true);
}

async function saveOnboarding(data){
  if(!signedIn())return null;
  const {data:res,error}=await db().rpc('save_onboarding',{p_data:data});
  if(error){toast('Could not save: '+error.message,'⚠');throw error;}
  if(learner&&learner.profile){learner.profile.onboarding=res||Object.assign({},learner.profile.onboarding,data);}
  return res;
}

/* ---------- Insights (3 findings + 3 actions, cached 24h on the server) ---------- */
let shownInsight=null;
function renderInsight(insight,s){
  const targets=[$('todayInsight'),$('analyticsAIInsight')].filter(Boolean);
  if(!targets.length)return;
  const status=$('analyticsAIInsightStatus');
  let ins=insight;
  if(!ins||!Array.isArray(ins.findings)||!ins.findings.length){
    ins=s?localInsight(s):null;
    if(status)status.textContent='Quick summary from your recorded activity. Refresh for a deeper AI analysis.';
  }else if(status){
    status.textContent='Updated '+relTime(ins.generated_at)+' · '+(ins.source==='gemini'?'AI analysis of your recorded activity':'Computed from your recorded activity')+' · updates after new activity';
  }
  shownInsight=ins;
  targets.forEach(t=>{t.innerHTML=ins?insightHTML(ins):'<p class="muted small-text">Insights appear once Lucid has some recorded activity.</p>';bindInsightActions(t);});
}
function insightHTML(ins){
  const f=(ins.findings||[]).slice(0,3),a=(ins.actions||[]).slice(0,3);
  return '<div class="lx-insight">'+
    '<div class="lx-insight-col"><div class="kicker">What the evidence shows</div><ol class="lx-findings">'+f.map(x=>'<li class="'+esc(x.tone||'neutral')+'"><strong>'+esc(x.title)+'</strong><span>'+esc(x.detail)+'</span></li>').join('')+'</ol></div>'+
    '<div class="lx-insight-col"><div class="kicker">Do next</div><div class="lx-actions">'+a.map((x,i)=>'<button type="button" class="lx-action" data-i="'+i+'"><span class="lx-action-num">'+(i+1)+'</span><span class="lx-action-text"><strong>'+esc(x.label)+'</strong><small>'+esc(x.detail||'')+'</small></span>'+icon('arrow',14)+'</button>').join('')+'</div></div>'+
    '</div>';
}
function bindInsightActions(host){
  host.querySelectorAll('.lx-action').forEach(b=>b.onclick=()=>{
    const act=shownInsight&&shownInsight.actions&&shownInsight.actions[Number(b.dataset.i)];if(!act)return;
    if(signedIn())db().rpc('track_learning_event',{p_event_type:'insight_action',p_catalogue_id:null,p_resource_id:act.resource_id||null,p_session_id:null,p_payload:{label:act.label,page:act.page}}).then(()=>{});
    if(act.resource_id&&window.openLucidResource){window.openLucidResource(act.resource_id).catch(e=>toast(e.message,'⚠'));return;}
    go(act.page||'home');
  });
}
function localInsight(s){
  const sig=s.signals||{},w=s.week||{},m=s.metrics||{};
  const findings=[],actions=[];
  const mins=Number(w.total_minutes)||0,goal=Number(w.goal_minutes)||200;
  findings.push({title:mins?mins+' of '+goal+' weekly minutes':'No study time recorded this week',detail:'Active on '+(Number(sig.active_days_14)||0)+' of the last 14 days.',tone:mins>=goal?'positive':'neutral'});
  const weak=sig.weak_concepts||[];
  if(weak.length){findings.push({title:'Weakest concept: '+weak[0].name+' ('+weak[0].mastery+'%)',detail:weak.length+' concept(s) below 70% mastery, measured from submitted quizzes.',tone:'attention'});actions.push({label:'Practise '+weak[0].name,detail:'Generate a short quiz on it.',page:'practice'});}
  else findings.push({title:Number(m.quizzes_submitted)?'No weak concepts detected':'Mastery not measured yet',detail:Number(m.quizzes_submitted)?'All measured concepts are at 70% or higher.':'Submit a practice quiz to start measuring mastery.',tone:'neutral'});
  const st=(sig.stalled||[])[0];
  if(st){findings.push({title:'"'+st.title+'" idle for '+st.days_idle+' days',detail:'Returning within a week makes it easier to finish.',tone:'attention'});actions.push({label:'Resume '+st.title,detail:'Pick up where you left off.',page:st.type==='pdf'?'reader':'video',resource_id:st.resource_id});}
  else findings.push({title:(Number(m.xp)||0).toLocaleString()+' XP · '+(Number(m.streak_days)||0)+'-day streak',detail:'Awarded automatically from recorded activity.',tone:'neutral'});
  if(!Number(m.quizzes_submitted))actions.push({label:'Take a practice quiz',detail:'Five questions from one of your sources.',page:'practice'});
  if(Number(sig.minutes_left)>0)actions.push({label:'Plan a focus session',detail:fmtMinutes(sig.minutes_left)+' left this week.',page:'reader'});
  actions.push({label:'Ask Lucid Agent for a plan',detail:'Based on your recorded progress.',page:'agent'});
  return {findings:findings.slice(0,3),actions:actions.slice(0,3)};
}
window.generateLucidProgressInsight=async function(force){
  const button=$('analyticsAIInsightButton'),status=$('analyticsAIInsightStatus');
  if(!signedIn()){toast('Sign in to generate insights.','⚠');return;}
  if(button){button.disabled=true;button.dataset.label=button.innerHTML;button.textContent='Analysing…';}
  if(status)status.textContent='Reading your recorded learning evidence…';
  try{
    const res=await window.invokeLucidFunction('lucid-insights',{force:force!==false});
    if(!res||!Array.isArray(res.findings))throw new Error('No insight returned.');
    if(learner)learner.insight=res;
    renderInsight(res,learner);
    if(res.quota_exhausted)toast('Daily AI insight limit reached. Showing an evidence summary instead.','ℹ');
  }catch(error){
    console.warn('lucid-insights unavailable:',error.message);
    if(learner){
      const local=localInsight(learner);
      local.generated_at=new Date().toISOString();local.source='deterministic';
      try{await db().from('learning_patterns').upsert({user_id:lucidSession.user.id,pattern_key:'ai_insight',dimension:'insight',evidence:local,confidence:0.6,detected_at:local.generated_at,active:true},{onConflict:'user_id,pattern_key'});}catch(_){}
      learner.insight=local;renderInsight(local,learner);
      if(status)status.textContent='AI analysis is unavailable right now, so this summary is computed from your recorded activity.';
    }else if(status)status.textContent='Could not generate insights: '+error.message;
  }finally{if(button){button.disabled=false;if(button.dataset.label)button.innerHTML=button.dataset.label;}}
};

// 2026-12-16 Insights auto-update (lucid-shell.js) reuses these renderers.
window.__lucidInsightApi={render:function(i,st){return renderInsight(i,st);},local:function(st){return localInsight(st);}};

/* ---------- Achievements ---------- */
window.loadLucidAchievements=async function(){
  if(!signedIn())return [];
  const {data,error}=await db().rpc('get_achievements');
  if(error)throw error;
  const list=Array.isArray(data)?data:[];
  const grid=$('rewardGrid');
  const earned=list.filter(a=>a.earned);
  if(grid){
    const families={getting_started:'Getting started',consistency:'Consistency',reading:'Reading',completion:'Completion',deep_work:'Deep work',practice:'Practice',goals:'Goals',collaboration:'Collaboration'};
    const order=Object.keys(families);
    const groups={};list.forEach(a=>{(groups[a.family]=groups[a.family]||[]).push(a);});
    const rank=f=>{const i=order.indexOf(f);return i<0?99:i;};
    const fams=Object.keys(groups).sort((x,y)=>rank(x)-rank(y));
    grid.className='lx-ach-wrap';
    grid.innerHTML=fams.map(f=>'<section class="lx-ach-group"><h3 class="lx-ach-title">'+esc(families[f]||f)+'</h3><div class="lx-ach-grid">'+groups[f].map(a=>{
      const pct=Math.max(0,Math.min(100,Number(a.pct)||0));
      return '<article class="lx-ach '+(a.earned?'earned':'locked')+'" aria-label="'+esc(a.name+(a.earned?', earned':', locked, '+pct+' percent complete'))+'">'+
        '<div class="lx-ach-emblem">'+icon(a.earned?(a.icon||'award'):'lock',20)+'</div>'+
        '<div class="lx-ach-body"><strong>'+esc(a.name)+'</strong><p>'+esc(a.description||'')+'</p>'+
        (a.earned?'<span class="lx-ach-meta">'+icon('check',12)+' Earned '+esc(a.earned_at?new Date(a.earned_at).toLocaleDateString():'')+(a.xp_reward?' · +'+esc(a.xp_reward)+' XP':'')+'</span>'
          :'<div class="progress-track"><span class="progress-fill" style="width:'+pct+'%"></span></div><span class="lx-ach-meta">'+esc(Math.min(Number(a.progress)||0,Number(a.target)||0))+' / '+esc(a.target)+(a.hint?' · '+esc(a.hint):'')+(a.xp_reward?' · +'+esc(a.xp_reward)+' XP':'')+'</span>')+
        '</div></article>';}).join('')+'</div></section>').join('')||'<div class="empty-state"><p>No achievements available.</p></div>';
  }
  setText('earnedBadgeCount',earned.length+' of '+list.length+' earned');
  return {earned,badges:list};
};

/* ---------- Goals (progress computed on the server) ---------- */
window.loadLucidGoals=async function(){
  if(!signedIn())return [];
  const s=await window.refreshLucidLearnerState({silent:true});
  const goals=(s&&s.goals)||[];
  const list=$('goalList');
  if(list){
    list.innerHTML='';
    if(!goals.length)list.innerHTML='<div class="empty-state lx-empty">'+icon('goal',28)+'<strong>No goals yet</strong><p>Set a measurable target, such as finishing a PDF, reaching 80% mastery or studying 5 hours. Lucid tracks progress automatically.</p><button class="primary-button btn-sm" type="button" onclick="openModal(\'goalModal\')">'+icon('plus',14)+' Add your first goal</button></div>';
    const units={resource_completion:'resources',mastery_target:'% mastery',focus_hours:'hours',quiz_accuracy:'% accuracy'};
    goals.forEach(goal=>{
      const done=goal.status==='completed';
      const item=document.createElement('div');item.className='goal-item'+(done?' done':'');
      const check=document.createElement('button');check.type='button';check.className='goal-check'+(done?' checked':'');check.innerHTML=done?icon('check',13):'';check.disabled=done;check.setAttribute('aria-label',done?'Goal completed':'Mark "'+goal.title+'" complete');check.title=done?'Completed':'Mark goal complete';
      check.onclick=()=>window.completeLucidGoal(goal.id).then(()=>toast('Goal completed.','✓')).catch(e=>toast('Could not update goal: '+e.message,'⚠'));
      const body=document.createElement('div');body.style.flex='1';body.style.minWidth='0';
      const title=document.createElement('strong');title.textContent=goal.title;
      const meta=document.createElement('div');meta.className='muted small-text';
      const cur=Number(goal.current)||0,target=Number(goal.target_value)||0,unit=units[goal.target_type]||'';
      const parts=[];
      if(target&&unit)parts.push((goal.target_type==='focus_hours'?cur.toFixed(1):Math.round(cur))+' / '+target+' '+unit);
      else if(goal.target_type==='milestone')parts.push('Milestone');
      if(goal.deadline)parts.push('Due '+new Date(goal.deadline).toLocaleDateString());
      meta.textContent=parts.join(' · ')||'Personal learning goal';
      body.append(title,meta);
      if(target>0&&unit){const track=document.createElement('div');track.className='progress-track';track.style.marginTop='8px';track.setAttribute('role','progressbar');track.setAttribute('aria-valuenow',String(goal.pct||0));track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');const fill=document.createElement('span');fill.className='progress-fill';fill.style.width=Math.max(0,Math.min(100,Number(goal.pct)||0))+'%';track.appendChild(fill);body.appendChild(track);}
      const tag=document.createElement('span');tag.className='lx-pace '+(goal.pace||'');tag.textContent=paceLabel(goal.pace);
      item.append(check,body,tag);list.appendChild(item);
    });
  }
  return goals;
};
const baseCreateGoal=window.createLucidGoal,baseCompleteGoal=window.completeLucidGoal;
if(typeof baseCreateGoal==='function')window.createLucidGoal=async function(input){const res=await baseCreateGoal(input);window.scheduleLucidRefresh(300);return res;};
if(typeof baseCompleteGoal==='function')window.completeLucidGoal=async function(id){const res=await baseCompleteGoal(id);window.scheduleLucidRefresh(300);return res;};

/* ---------- Notifications (server) ---------- */
function renderNotificationsDot(unread){
  const dot=$('notifDot');if(dot)dot.style.display=Number(unread)>0?'block':'none';
  const btn=$('notifBtn');if(btn)btn.setAttribute('aria-label',Number(unread)>0?('Notifications, '+unread+' unread'):'Notifications');
}
const CAUGHT_UP='<div class="lx-empty-inline">'+icon('bell',16)+'<span>You are all caught up.</span></div>';
async function loadNotifications(){
  const list=$('notifList');if(!list||!signedIn())return;
  const {data,error}=await db().from('notifications').select('id,type,title,body,action,read_at,created_at').eq('user_id',lucidSession.user.id).order('created_at',{ascending:false}).limit(20);
  if(error){list.innerHTML='<div class="muted small-text">Notifications unavailable.</div>';return;}
  if(!data||!data.length){list.innerHTML=CAUGHT_UP;return;}
  const ic={achievement:'award',badge:'award',level:'trend',goal:'goal',streak:'flame',review:'clock'};
  list.innerHTML=data.map(n=>'<button type="button" class="notif-item'+(n.read_at?'':' unread')+'" data-page="'+esc((n.action&&n.action.page)||'')+'"><span class="notif-icon">'+icon(ic[n.type]||'bell',16)+'</span><span class="notif-text"><strong>'+esc(n.title)+'</strong><small>'+esc(n.body||'')+'</small><small class="muted">'+esc(relTime(n.created_at))+'</small></span></button>').join('');
  list.querySelectorAll('.notif-item').forEach(b=>b.onclick=()=>{if(b.dataset.page)go(b.dataset.page);});
  const unreadIds=data.filter(n=>!n.read_at).map(n=>n.id);
  if(unreadIds.length)db().rpc('mark_notifications_read',{p_ids:unreadIds}).then(()=>{renderNotificationsDot(0);if(learner)learner.unread_notifications=0;});
}
window.loadLucidNotifications=loadNotifications;
window.clearNotifs=function(){
  if(signedIn())db().rpc('mark_notifications_read',{p_ids:null}).then(()=>{});
  const list=$('notifList');if(list)list.innerHTML=CAUGHT_UP;
  renderNotificationsDot(0);
};
window.toggleNotifPanel=function(){
  const panel=$('notifPanel');if(!panel)return;
  const open=!panel.classList.contains('open');panel.classList.toggle('open',open);
  const btn=$('notifBtn');if(btn)btn.setAttribute('aria-expanded',open?'true':'false');
  if(open)loadNotifications();
};

/* ---------- Settings that actually save ---------- */
function syncSettingsForm(p){
  if(!p)return;
  const ns=p.notification_settings||{},vis=p.visibility||{};
  document.querySelectorAll('[data-setting]').forEach(btn=>{
    const parts=btn.dataset.setting.split('.'),src=parts[0]==='notifications'?ns:vis,key=parts[1];
    if(Object.prototype.hasOwnProperty.call(src,key))btn.classList.toggle('on',!!src[key]);
    btn.setAttribute('aria-pressed',btn.classList.contains('on')?'true':'false');
  });
  const goal=$('focusGoal');if(goal&&document.activeElement!==goal)goal.value=Math.max(0.5,Math.round((Number(p.weekly_goal)||200)/60*2)/2);
  const mode=$('aiMode');
  if(mode&&p.coaching_mode){const v=p.coaching_mode.charAt(0).toUpperCase()+p.coaching_mode.slice(1);if([...mode.options].some(o=>o.value===v)){mode.value=v;if(typeof state!=='undefined')state.coachMode=v;}}
  const name=$('prefName');if(name&&document.activeElement!==name&&p.display_name)name.value=p.display_name;
  const rm=$('reducedMotion');if(rm){rm.classList.toggle('on',!!p.reduced_motion);rm.setAttribute('aria-pressed',p.reduced_motion?'true':'false');}
  document.documentElement.classList.toggle('reduce-motion',!!p.reduced_motion);
  if(p.theme&&['light','dark','system'].includes(p.theme)&&!storedThemePref())setTheme(p.theme,false);
}
window.toggleLucidSetting=function(btn){btn.classList.toggle('on');btn.setAttribute('aria-pressed',btn.classList.contains('on')?'true':'false');};
window.setLucidReducedMotion=function(btn){window.toggleLucidSetting(btn);document.documentElement.classList.toggle('reduce-motion',btn.classList.contains('on'));};
window.saveLucidSettings=async function(){
  if(!signedIn())return false;
  const ns={},vis={};
  document.querySelectorAll('[data-setting]').forEach(btn=>{const parts=btn.dataset.setting.split('.');(parts[0]==='notifications'?ns:vis)[parts[1]]=btn.classList.contains('on');});
  const hours=Math.max(0.5,Math.min(50,Number(($('focusGoal')||{}).value)||3.5));
  const mode=(($('aiMode')||{}).value||'Gentle').toLowerCase();
  const name=(($('prefName')||{}).value||'').trim();
  const rm=$('reducedMotion');
  const prev=(learner&&learner.profile)||{};
  const row={notification_settings:Object.assign({},prev.notification_settings||{},ns),visibility:Object.assign({},prev.visibility||{},vis),weekly_goal:Math.round(hours*60),coaching_mode:mode,theme:document.documentElement.dataset.themePref||'system',updated_at:new Date().toISOString()};
  if(name)row.display_name=name.slice(0,80);
  if(rm)row.reduced_motion=rm.classList.contains('on');
  const {error}=await db().from('profiles').update(row).eq('id',lucidSession.user.id);
  if(error){toast('Settings not saved: '+error.message,'⚠');return false;}
  window.scheduleLucidRefresh(200);
  return true;
};

/* ---------- Timezone ---------- */
let tzSynced=false;
function syncTimezone(s){
  if(tzSynced||!signedIn())return;tzSynced=true;
  let tz='';try{tz=Intl.DateTimeFormat().resolvedOptions().timeZone||'';}catch(_){}
  if(tz&&s.timezone!==tz)db().from('profiles').update({timezone:tz}).eq('id',lucidSession.user.id).then(r=>{if(r.error)console.warn('Timezone not saved:',r.error.message);});
}

/* ---------- Client-claimable XP (server validates and caps) ---------- */
window.awardLucidClientXP=async function(eventType,sourceId){
  if(!signedIn())return null;
  const {data,error}=await db().rpc('apply_xp_event',{p_event_type:eventType,p_source_id:sourceId?String(sourceId):null,p_improvement:0});
  if(error){console.warn('XP event not recorded:',error.message);return null;}
  window.scheduleLucidRefresh(400);
  return data;
};

/* ---------- AI usage: soft daily limit + learning event ---------- */
async function aiAllowed(kind){
  if(!signedIn())return true;
  try{const {data,error}=await db().rpc('consume_ai_quota',{p_kind:kind||'chat',p_daily_limit:80});if(error)return true;return !data||data.allowed!==false;}catch(_){return true;}
}
function recordAIQuestion(surface){
  if(!signedIn())return;
  db().rpc('track_learning_event',{p_event_type:'ai_question',p_catalogue_id:null,p_resource_id:(typeof state!=='undefined'&&state.currentResourceId)||null,p_session_id:null,p_payload:{surface}}).then(r=>{if(!r.error)window.scheduleLucidRefresh(1500);});
}
const LIMIT_MSG='You have reached today\'s AI question limit. It resets tomorrow; your notes, quizzes and progress are still available.';
if(typeof window.callAIGuide==='function'){
  const baseGuide=window.callAIGuide;
  window.callAIGuide=async function(prompt,style){if(!(await aiAllowed('chat')))return LIMIT_MSG;const out=await baseGuide(prompt,style);if(out&&!/^AI Guide error/.test(String(out)))recordAIQuestion('ai_guide');return out;};
}
if(typeof window.callLucidAgent==='function'){
  const baseAgent=window.callLucidAgent;
  window.callLucidAgent=async function(prompt){if(!(await aiAllowed('chat')))return LIMIT_MSG;const out=await baseAgent(prompt);recordAIQuestion('agent');return out;};
}
if(typeof window.askLucidAgentHome==='function'){
  const baseHome=window.askLucidAgentHome;
  window.askLucidAgentHome=async function(q){const r=await baseHome(q);recordAIQuestion('home_agent');return r;};
}

/* ---------- Refresh after learning activity ---------- */
['submitLucidQuizAttempt','finishLucidReadingSession','markLucidPdfPageComplete','loadLucidCatalogues','loadLucidVideoLibrary'].forEach(name=>{
  const base=window[name];if(typeof base!=='function')return;
  window[name]=async function(){const r=await base.apply(this,arguments);window.scheduleLucidRefresh();return r;};
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)window.scheduleLucidRefresh(500);});
setInterval(()=>{if(!document.hidden)window.refreshLucidLearnerState();},180000);

/* ---------- Weekly report export (real data) ---------- */
window.exportLucidWeeklyReport=async function(){
  if(!signedIn()){toast('Sign in to export your report.','⚠');return;}
  const s=(await window.refreshLucidLearnerState({silent:true}))||learner;
  if(!s){toast('Could not load your progress for the report.','⚠');return;}
  const p=s.profile||{},w=s.week||{},x=s.xp||{},m=s.metrics||{},ins=(s.insight&&s.insight.findings)?s.insight:localInsight(s);
  const rows=(s.activity||[]).map(d=>'<tr><td>'+esc(new Date(d.date+'T12:00:00').toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'}))+'</td><td>'+esc(d.minutes)+'</td><td>'+esc(d.events)+'</td></tr>').join('');
  const goals=(s.goals||[]).map(g=>'<tr><td>'+esc(g.title)+'</td><td>'+esc(g.pct)+'%</td><td>'+esc(paceLabel(g.pace))+'</td><td>'+esc(g.deadline?new Date(g.deadline).toLocaleDateString():'—')+'</td></tr>').join('')||'<tr><td colspan="4">No goals yet</td></tr>';
  const html='<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Lucid weekly report</title><style>body{font:14px/1.55 Inter,system-ui,sans-serif;color:#18181b;max-width:760px;margin:40px auto;padding:0 24px}h1{font-size:26px;margin:0 0 4px;letter-spacing:-.02em}h2{font-size:13px;margin:28px 0 10px;text-transform:uppercase;letter-spacing:.06em;color:#52525b}.muted{color:#71717a}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}.stat{border:1px solid #e4e4e7;border-radius:10px;padding:12px}.stat b{display:block;font-size:22px}table{width:100%;border-collapse:collapse}td,th{border-bottom:1px solid #e4e4e7;padding:7px 4px;text-align:left}li{margin:6px 0}@media print{body{margin:0}}</style></head><body>'+
    '<h1>Weekly learning report</h1><div class="muted">'+esc(p.display_name||'Learner')+' · generated '+esc(new Date().toLocaleString())+'</div>'+
    '<h2>This week</h2><div class="grid"><div class="stat"><b>'+esc(fmtMinutes(w.total_minutes))+'</b>study time (goal '+esc(w.goal_minutes)+' min)</div><div class="stat"><b>'+esc(w.pages||0)+'</b>pages read</div><div class="stat"><b>'+esc(w.quizzes||0)+'</b>quizzes submitted</div><div class="stat"><b>'+esc((s.streak&&s.streak.current)||0)+'</b>day streak</div></div>'+
    '<h2>Overall</h2><div class="grid"><div class="stat"><b>'+esc((x.total||0).toLocaleString())+'</b>XP · level '+esc(x.level)+'</div><div class="stat"><b>'+esc(m.avg_quiz_pct==null?'—':m.avg_quiz_pct+'%')+'</b>average quiz score</div><div class="stat"><b>'+esc(m.concepts_mastered||0)+'</b>concepts mastered</div><div class="stat"><b>'+esc((s.achievements&&s.achievements.earned)||0)+' / '+esc((s.achievements&&s.achievements.total)||0)+'</b>achievements</div></div>'+
    '<h2>Insights</h2><ol>'+(ins.findings||[]).map(f=>'<li><b>'+esc(f.title)+'</b> — '+esc(f.detail)+'</li>').join('')+'</ol><h2>Next actions</h2><ol>'+(ins.actions||[]).map(a=>'<li><b>'+esc(a.label)+'</b> — '+esc(a.detail||'')+'</li>').join('')+'</ol>'+
    '<h2>Goals</h2><table><tr><th>Goal</th><th>Progress</th><th>Pace</th><th>Deadline</th></tr>'+goals+'</table>'+
    '<h2>Last 14 days</h2><table><tr><th>Day</th><th>Minutes</th><th>Activity events</th></tr>'+rows+'</table>'+
    '<p class="muted" style="margin-top:28px">All figures come from activity recorded in Lucid. Use your browser\'s Print dialog to save this report as PDF.</p></body></html>';
  const url=URL.createObjectURL(new Blob([html],{type:'text/html'}));
  const win=window.open(url,'_blank');
  if(!win){const a=document.createElement('a');a.href=url;a.download='Lucid-weekly-report-'+new Date().toISOString().slice(0,10)+'.html';document.body.appendChild(a);a.click();a.remove();}
  setTimeout(()=>URL.revokeObjectURL(url),60000);
  toast('Weekly report ready. Print it or save it as PDF.','✓');
};

/* ---------- Full data export (local state + account records) ---------- */
window.exportLucidAccountData=async function(){
  const out={exportedAt:new Date().toISOString(),localState:{}};
  if(typeof state!=='undefined'){const copy=Object.assign({},state);delete copy.timerInterval;out.localState=copy;}
  if(signedIn()){
    const uid=lucidSession.user.id,q=(t,col)=>db().from(t).select('*').eq(col||'user_id',uid).limit(5000);
    const tables=[['profiles','id'],['user_xp'],['xp_ledger'],['user_badges'],['learning_goals','owner_id'],['concept_mastery'],['quiz_attempts'],['reading_sessions'],['video_sessions'],['resource_item_progress'],['practice_cards'],['learning_events'],['notifications']];
    const results=await Promise.all(tables.map(([t,c])=>q(t,c).then(r=>[t,r.error?{error:r.error.message}:r.data],e=>[t,{error:String((e&&e.message)||e)}])));
    out.account={};results.forEach(([t,v])=>{out.account[t]=v;});
    out.learnerState=learner;
  }
  const url=URL.createObjectURL(new Blob([JSON.stringify(out,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='Lucid-data-'+new Date().toISOString().slice(0,10)+'.json';document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
  toast('Your data was exported.','✓');
};

/* ---------- Onboarding: 5-step welcome walkthrough ---------- */
const PURPOSES=[
  {key:'exam',icon:'graduation',title:'Prepare for an exam',desc:'Revise notes and practise with quizzes'},
  {key:'course',icon:'book',title:'Study a course',desc:'Work through PDFs and lecture notes'},
  {key:'video',icon:'video',title:'Learn from videos',desc:'Turn YouTube lessons into notes and quizzes'},
  {key:'skill',icon:'zap',title:'Build a new skill',desc:'Steady progress with goals and practice'},
  {key:'habit',icon:'flame',title:'Build a study habit',desc:'Show up daily and track your streak'}
];
const GOAL_OPTIONS=[{m:60,label:'1 hour',sub:'Light'},{m:150,label:'2.5 hours',sub:'Steady'},{m:300,label:'5 hours',sub:'Serious'},{m:600,label:'10 hours',sub:'Intensive'}];
const STYLES=[{v:'Gentle',d:'Encouraging and patient'},{v:'Direct',d:'Short and to the point'},{v:'Academic',d:'Rigorous, with definitions'},{v:'Casual',d:'Relaxed and conversational'}];
const GUIDES={
  exam:{title:'Exam preparation',steps:[['Add your syllabus PDFs','library','upload'],['Generate a practice quiz per chapter','practice','quiz'],['Review weak concepts in Insights','analytics','chart'],['Set a goal for exam day','goals','goal'],['Check the exam countdown on Today','home','calendar']]},
  course:{title:'Studying a course',steps:[['Create a catalogue for the course','catalogues','catalogue'],['Read in the reading room with the focus timer','reader','reader'],['Highlight and annotate key ideas','reader','book'],['Ask Lucid Agent when something is unclear','agent','spark']]},
  video:{title:'Learning from YouTube',steps:[['Import a video or playlist','video','video'],['Take timestamped notes while watching','video','clock'],['Summarise with AI from the transcript','video','spark'],['Quiz yourself on the video','video','quiz']]},
  skill:{title:'Building a skill',steps:[['Set a measurable goal','goals','goal'],['Add learning material','library','upload'],['Practise with a quiz','practice','quiz'],['Track progress in Insights','analytics','trend']]},
  habit:{title:'Building a study habit',steps:[['Choose a weekly time goal in Settings','settings','clock'],['Start one 25-minute focus session','reader','zap'],['Study a little every day to grow your streak','home','flame'],['Check achievements for your next milestone','rewards','award']]}
};
let ob={step:0,data:{}};
function obModal(){
  let m=$('onboardingModal');
  if(!m){
    m=document.createElement('div');m.className='modal-backdrop lx-onboarding';m.id='onboardingModal';m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');m.setAttribute('aria-labelledby','obTitle');
    m.innerHTML='<div class="modal lx-ob-modal"><div class="lx-ob-top"><div class="lx-ob-dots" id="obDots" aria-hidden="true"></div><button type="button" class="lx-link" id="obSkip">Skip for now</button></div><div id="obBody" class="lx-ob-body"></div><div class="lx-ob-foot"><button type="button" class="secondary-button" id="obBack">Back</button><button type="button" class="primary-button" id="obNext">Continue</button></div></div>';
    document.body.appendChild(m);
    $('obSkip').onclick=()=>finishOnboarding(true);
    $('obBack').onclick=()=>{if(ob.step>0){captureOb();ob.step--;renderOb();}};
    $('obNext').onclick=()=>{if(!validateOb())return;if(ob.step<4){ob.step++;renderOb();}else finishOnboarding(false);};
  }
  return m;
}
function captureOb(){const n=$('obName');if(n)ob.data.display_name=String(n.value||'').trim();
  const en=$('obExamName'),ed=$('obExamDate'),es=$('obExamSubjects');
  if(en)ob.data.exam_name=String(en.value||'').trim();if(ed)ob.data.exam_date=ed.value||'';if(es)ob.data.exam_subjects=String(es.value||'').trim();}
function validateOb(){
  captureOb();
  if(ob.step===0&&!ob.data.display_name){toast('Tell Lucid what to call you.','⚠');return false;}
  if(ob.step===1&&!ob.data.study_mode){toast('Choose general or exam-specific study.','⚠');return false;}
  if(ob.step===1&&ob.data.study_mode==='exam'&&!ob.data.exam_name){toast('Enter the exam you are preparing for.','⚠');const i=$('obExamName');if(i)i.focus();return false;}
  if(ob.step===1&&ob.data.study_mode==='general'&&!ob.data.purpose){toast('Choose what brings you to Lucid.','⚠');return false;}
  return true;
}
function choice(list,sel,attr){return list.map(o=>'<button type="button" class="lx-choice'+(sel===o.key?' active':'')+'" data-'+attr+'="'+esc(o.key)+'" aria-pressed="'+(sel===o.key?'true':'false')+'">'+(o.icon?'<span class="lx-choice-icon">'+icon(o.icon,20)+'</span>':'')+'<span class="lx-choice-text"><strong>'+esc(o.title)+'</strong><small>'+esc(o.desc)+'</small></span></button>').join('');}
function renderOb(){
  const body=$('obBody'),s=ob.step;
  $('obDots').innerHTML=[0,1,2,3,4].map(i=>'<span class="'+(i<=s?'on':'')+'"></span>').join('');
  $('obBack').style.visibility=s===0?'hidden':'visible';
  $('obNext').textContent=s===4?'Finish':'Continue';
  if(s===0){
    body.innerHTML='<div class="lx-ob-mark">'+icon('compass',26)+'</div><div class="kicker">Welcome to Lucid · 1 of 5</div><h2 id="obTitle">Your personal learning space.</h2><p class="muted">Lucid turns your PDFs and videos into focused study sessions, quizzes and honest progress. Everything you see is computed from what you actually do.</p><label class="form-label">What should we call you?<input id="obName" maxlength="80" autocomplete="name" value="'+esc(ob.data.display_name||'')+'"></label>';
    setTimeout(()=>{const i=$('obName');if(i)i.focus();},50);
  }else if(s===1){
    const mode=ob.data.study_mode;
    const modes=[{key:'general',icon:'book',title:'General study',desc:'Learn at your own pace'},{key:'exam',icon:'graduation',title:'Exam-specific',desc:'Prepare for a particular exam'}];
    let extra='';
    if(mode==='exam'){
      extra='<div class="lx-ob-exam"><label class="form-label">Which exam?<input id="obExamName" list="obExamList" maxlength="120" placeholder="e.g. GATE, NEET UG, MCA semester exam" autocomplete="off"></label><datalist id="obExamList">'+['JEE Main','JEE Advanced','NEET UG','GATE','CAT','UPSC CSE Prelims','SSC CGL','CUET UG','NIMCET (MCA entrance)','University semester exam','Class 12 board exams','Class 10 board exams'].map(x=>'<option value="'+esc(x)+'"></option>').join('')+'</datalist><div class="form-row"><label class="form-label">Exam date<input id="obExamDate" type="date" min="'+new Date().toISOString().slice(0,10)+'"></label><label class="form-label">Subjects <span class="muted">(optional)</span><input id="obExamSubjects" maxlength="600" placeholder="e.g. DBMS, OS, Java"></label></div></div>';
    }else if(mode==='general'){
      extra='<p class="muted small-text" style="margin:14px 0 8px">What brings you to Lucid?</p><div class="lx-choices">'+choice(PURPOSES.filter(x=>x.key!=='exam'),ob.data.purpose,'purpose')+'</div>';
    }
    body.innerHTML='<div class="kicker">Your purpose · 2 of 5</div><h2 id="obTitle">How are you studying?</h2><p class="muted">Your Today page and guide will be tailored to it. You can change this later in Settings.</p><div class="lx-choices two">'+choice(modes,mode,'mode')+'</div>'+extra;
    body.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{captureOb();ob.data.study_mode=b.dataset.mode;if(b.dataset.mode==='exam')ob.data.purpose='exam';else if(ob.data.purpose==='exam')ob.data.purpose=null;renderOb();});
    body.querySelectorAll('[data-purpose]').forEach(b=>b.onclick=()=>{ob.data.purpose=b.dataset.purpose;renderOb();});
    const en=$('obExamName');if(en){en.value=ob.data.exam_name||'';$('obExamDate').value=ob.data.exam_date||'';$('obExamSubjects').value=ob.data.exam_subjects||'';setTimeout(()=>{if(!en.value)en.focus();},50);}
  }else if(s===2){
    if(!ob.data.weekly_goal)ob.data.weekly_goal=150;
    const opts=GOAL_OPTIONS.map(o=>({key:String(o.m),title:o.label+' a week',desc:o.sub}));
    body.innerHTML='<div class="kicker">Weekly goal · 3 of 5</div><h2 id="obTitle">How much time can you give each week?</h2><p class="muted">Reading and video time count toward it. You can change it anytime in Settings.</p><div class="lx-choices two">'+choice(opts,String(ob.data.weekly_goal),'goal')+'</div><label class="form-label" style="margin-top:14px">When do you usually study?<select id="obWhen"><option value="">No fixed time</option><option value="morning">Mornings</option><option value="afternoon">Afternoons</option><option value="evening">Evenings</option><option value="night">Late night</option></select></label>';
    const when=$('obWhen');when.value=ob.data.study_time||'';when.onchange=()=>{ob.data.study_time=when.value;};
    body.querySelectorAll('[data-goal]').forEach(b=>b.onclick=()=>{ob.data.weekly_goal=Number(b.dataset.goal);renderOb();});
  }else if(s===3){
    if(!ob.data.coaching_mode)ob.data.coaching_mode='Gentle';
    const opts=STYLES.map(o=>({key:o.v,title:o.v,desc:o.d}));
    body.innerHTML='<div class="kicker">AI coaching · 4 of 5</div><h2 id="obTitle">How should the AI Guide talk to you?</h2><p class="muted">The AI Guide answers from your own sources and recorded progress.</p><div class="lx-choices two">'+choice(opts,ob.data.coaching_mode,'style')+'</div>';
    body.querySelectorAll('[data-style]').forEach(b=>b.onclick=()=>{ob.data.coaching_mode=b.dataset.style;renderOb();});
  }else{
    const g=GUIDES[ob.data.purpose]||GUIDES.course;
    body.innerHTML='<div class="kicker">Your first steps · 5 of 5</div><h2 id="obTitle">'+esc(g.title)+': how to start</h2><ol class="lx-guide-steps">'+g.steps.map((st,i)=>'<li><span class="lx-step-num">'+(i+1)+'</span><span class="lx-step-icon">'+icon(st[2],16)+'</span><span>'+esc(st[0])+'</span></li>').join('')+'</ol><p class="muted small-text">The Getting started checklist on your Today page ticks itself off as you go.</p>';
  }
}
async function finishOnboarding(skipped){
  captureOb();
  const payload=skipped?{skipped_at:new Date().toISOString()}:Object.assign({},ob.data,{completed_at:new Date().toISOString(),weekly_goal:String(ob.data.weekly_goal||150)});
  delete payload.exam_name;delete payload.exam_date;delete payload.exam_subjects;
  if(!skipped&&ob.data.study_mode==='exam'&&ob.data.exam_name&&window.saveLucidExam){
    try{const ex=await window.saveLucidExam({name:ob.data.exam_name,exam_date:ob.data.exam_date||null,subjects:ob.data.exam_subjects||''},ob.data.exam_id||null);payload.exam_id=ex.id;ob.data.exam_id=ex.id;}
    catch(e){toast('Could not save your exam: '+(e.message||e),'⚠');return;}
  }
  if(!skipped&&payload.coaching_mode&&typeof state!=='undefined'){state.coachMode=payload.coaching_mode;if(typeof saveState==='function')saveState();}
  try{await saveOnboarding(payload);}catch(_){return;}
  closeModal('onboardingModal');
  window.scheduleLucidRefresh(300);
  if(!skipped){
    toast('Welcome, '+(ob.data.display_name||'learner')+'. Your space is ready.','✓');
    renderGuide(ob.data.purpose);go('home');
    const first=(GUIDES[ob.data.purpose]||GUIDES.course).steps[0];
    if(first[1]==='library')setTimeout(()=>openModal('uploadModal'),600);
  }
}
window.openLucidOnboarding=function(){
  const p=(learner&&learner.profile)||{},o=p.onboarding||{};
  ob={step:0,data:{display_name:p.display_name||'',purpose:o.purpose,weekly_goal:Number(p.weekly_goal)||150,coaching_mode:p.coaching_mode?p.coaching_mode.charAt(0).toUpperCase()+p.coaching_mode.slice(1):'Gentle',study_time:o.study_time||'',study_mode:o.study_mode||null,exam_id:o.exam_id||null}};
  const ex=window.getLucidActiveExam&&window.getLucidActiveExam();if(ex&&ob.data.study_mode==='exam'){ob.data.exam_name=ex.name;ob.data.exam_date=ex.exam_date||'';ob.data.exam_subjects=(ex.subjects||[]).join(', ');ob.data.exam_id=ex.id;}
  obModal();renderOb();openModal('onboardingModal');
};
let obChecked=false;
function maybeStartOnboarding(s){
  if(obChecked)return;obChecked=true;
  const o=(s.profile&&s.profile.onboarding)||{};
  renderGuide(o.purpose);
  if(!o.completed_at&&!o.skipped_at)setTimeout(()=>window.openLucidOnboarding(),500);
}

/* ---------- Use-case guides ---------- */
function renderGuide(purpose){
  const host=$('useCaseGuides');if(!host)return;
  const keys=Object.keys(GUIDES),active=GUIDES[purpose]?purpose:(host.dataset.active||'course');
  host.dataset.active=active;
  host.innerHTML='<div class="lx-card-head"><div><div class="kicker">Guides</div><h3>Ways to use Lucid</h3></div></div><div class="lx-guide-tabs" role="tablist" aria-label="Use-case guides">'+keys.map(k=>'<button type="button" role="tab" class="lx-guide-tab'+(k===active?' active':'')+'" aria-selected="'+(k===active)+'" data-k="'+k+'">'+esc(GUIDES[k].title)+'</button>').join('')+'</div><ol class="lx-guide-steps">'+GUIDES[active].steps.map((st,i)=>'<li><span class="lx-step-num">'+(i+1)+'</span><span class="lx-step-icon">'+icon(st[2],16)+'</span><span>'+esc(st[0])+'</span><button type="button" class="lx-link" data-page="'+st[1]+'">Open</button></li>').join('')+'</ol>';
  host.querySelectorAll('.lx-guide-tab').forEach(b=>b.onclick=()=>renderGuide(b.dataset.k));
  host.querySelectorAll('button[data-page]').forEach(b=>b.onclick=()=>go(b.dataset.page));
}

/* ---------- Boot ---------- */
const baseAuthUI=window.updateLucidAuthUI;
if(typeof baseAuthUI==='function'){
  window.updateLucidAuthUI=async function(session){
    const r=await baseAuthUI(session);
    if(session&&session.user){window.refreshLucidLearnerState({silent:true}).then(()=>{window.loadLucidAchievements().catch(()=>{});});}
    else{learner=null;obChecked=false;tzSynced=false;}
    return r;
  };
}
function boot(){
  decorateIcons();renderGuide();applyTheme(storedThemePref()||'system');
  // The session may already have been applied before this file loaded.
  if(signedIn())window.refreshLucidLearnerState({silent:true}).then(()=>{window.loadLucidAchievements().catch(()=>{});});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
