/* Lucid shell tweaks — 2026-12-16 (approved by RIKS).
 * Phase A: Flashcards hidden from the interface; Videos page shows only the player, paste view, History,
 * Quiz me and Ask AI (transcript box and timestamped notes hidden). Data is kept; nothing is deleted.
 */
(function(){
  if(window.__lucidShell)return;window.__lucidShell=true;
  function addCss(href){if(document.querySelector('link[href^="'+href.split('?')[0]+'"]'))return;var l=document.createElement('link');l.rel='stylesheet';l.href=href;document.head.appendChild(l);}
  addCss('lucid-shell.css?v=3');
  function trimVideos(){
    var t=document.getElementById('videoTranscriptInput');var d=t&&t.closest('details');if(d)d.classList.add('lx-shell-hidden');
    var n=document.getElementById('videoNoteList');var c=n&&n.closest('.card');if(c)c.classList.add('lx-shell-hidden');
    var s=document.getElementById('videoTranscriptStatus');if(s)s.classList.add('lx-shell-hidden');
    var p=document.querySelector('#video .page-heading p');if(p&&/take notes/i.test(p.textContent))p.textContent='Paste a YouTube link to watch and quiz yourself.';
  }
  function trimFlashcards(){
    var b=document.querySelector('#practice .tab-btn[onclick*="\'flashcards\'"]');if(b)b.classList.add('lx-shell-hidden');
    var tab=document.getElementById('practiceTab-flashcards');if(tab)tab.classList.add('lx-shell-hidden');
  }
  function init(){try{trimVideos();}catch(e){console.warn(e);}try{trimFlashcards();}catch(e){console.warn(e);}}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();

/* Phase B — Insights that follow your activity (2026-12-16, approved by RIKS).
 * Why Insights looked frozen: the AI insight was cached for 24 hours and only refreshed when someone pressed Refresh,
 * and the Insights page numbers were loaded once at sign-in. Now:
 *  - finishing a quiz, a reading/video session or an Explain-it-back check marks new activity;
 *  - the numbers and the evidence summary update straight away (no AI call);
 *  - a fresh AI analysis runs at most once every 30 minutes per user, only after new activity
 *    (the server also keeps its own daily limit and reuses anything younger than 10 minutes).
 */
(function(){
  if(window.__lucidInsightAuto)return;window.__lucidInsightAuto=true;
  var AI_GAP=30*60*1000, MIN_AGE=10*60*1000, DAY=24*3600*1000, STATS_GAP=20*1000;
  var lastStats=0, firstCheckDone=false, aiRunning=false;
  function uid(){try{return (typeof lucidSession!=='undefined'&&lucidSession&&lucidSession.user&&lucidSession.user.id)||null;}catch(_){return null;}}
  function k(name){return 'lucid-insight-'+name+':'+uid();}
  function getN(name){try{return Number(localStorage.getItem(k(name)))||0;}catch(_){return 0;}}
  function setN(name,v){try{localStorage.setItem(k(name),String(v));}catch(_){}}
  function learnerState(){try{return window.getLucidLearnerState?window.getLucidLearnerState():null;}catch(_){return null;}}
  function api(){return window.__lucidInsightApi||null;}
  function status(t){var s=document.getElementById('analyticsAIInsightStatus');if(s&&t)s.textContent=t;}
  function refreshStats(force){
    var now=Date.now();if(!uid()||(!force&&now-lastStats<STATS_GAP))return Promise.resolve();lastStats=now;
    var jobs=[];
    try{if(window.loadLucidDashboardMetrics)jobs.push(Promise.resolve(window.loadLucidDashboardMetrics()).catch(function(){}));}catch(_){}
    try{if(window.loadLucidLearningProfile)jobs.push(Promise.resolve(window.loadLucidLearningProfile()).catch(function(){}));}catch(_){}
    try{if(window.refreshLucidLearnerState)jobs.push(Promise.resolve(window.refreshLucidLearnerState({silent:true})).catch(function(){}));}catch(_){}
    return Promise.all(jobs);
  }
  function showFreshSummary(L){
    var a=api();if(!a||!L)return;
    try{var loc=a.local(L);loc.generated_at=new Date().toISOString();loc.source='deterministic';a.render(loc,L);
      status('Updated just now from your latest activity · a fresh AI analysis runs at most every 30 minutes');}catch(e){console.warn(e);}
  }
  async function runAI(force){
    if(aiRunning||!window.generateLucidProgressInsight)return;aiRunning=true;setN('ai',Date.now());
    try{await window.generateLucidProgressInsight(force);}catch(e){console.warn('Insight refresh failed:',e&&e.message);}finally{aiRunning=false;}
  }
  // Decide whether Insights need updating. Never calls AI more than once per 30 minutes per user.
  function maybeRefresh(){
    var L=learnerState();if(!uid()||!L)return;
    var ins=L.insight,now=Date.now(),gen=(ins&&ins.generated_at)?Date.parse(ins.generated_at)||0:0;
    var act=getN('activity'),lastAi=getN('ai'),aiOk=now-lastAi>=AI_GAP;
    if(!ins||!Array.isArray(ins.findings)||!ins.findings.length||now-gen>DAY){if(aiOk)runAI(false);return;}
    if(act>gen){
      if(aiOk&&now-gen>=MIN_AGE)runAI(true);
      else showFreshSummary(L);
    }
  }
  window.lucidInsightsMaybeRefresh=maybeRefresh;
  function markActivity(){
    if(!uid())return;setN('activity',Date.now());
    setTimeout(function(){refreshStats(true).then(maybeRefresh);},1200);
  }
  window.lucidMarkLearningActivity=markActivity;
  function wrap(name,after){
    var orig=window[name];if(typeof orig!=='function'||orig.__lxWrapped)return false;
    var w=function(){var r=orig.apply(this,arguments);var args=arguments;
      Promise.resolve(r).then(function(v){try{after(v,args);}catch(_){}}).catch(function(){});return r;};
    w.__lxWrapped=true;window[name]=w;return true;
  }
  function hook(){
    wrap('submitLucidQuizAttempt',function(){markActivity();});
    wrap('finishLucidReadingSession',function(){markActivity();});
    wrap('persistLucidVideoProgress',function(v,args){if(args&&args[0])markActivity();});
    wrap('evaluateOral',function(){markActivity();});
    var op=window.openPage;
    if(typeof op==='function'&&!op.__lxInsight){
      var w=function(pageId){var r=op.apply(this,arguments);
        try{if(pageId==='analytics'){refreshStats(false).then(maybeRefresh);}else if(pageId==='home'||pageId==='agent'){maybeRefresh();}}catch(_){}
        return r;};
      w.__lxInsight=true;window.openPage=w;
    }
    var rs=window.refreshLucidLearnerState;
    if(typeof rs==='function'&&!rs.__lxInsight){
      var w2=function(){var p=rs.apply(this,arguments);
        // Every state load re-renders the cached insight, so re-check afterwards: this keeps the fresh summary on screen
        // after new activity and starts the (throttled) AI refresh when it is due.
        Promise.resolve(p).then(function(v){if(v){firstCheckDone=true;setTimeout(maybeRefresh,firstCheckDone?60:800);}}).catch(function(){});
        return p;};
      w2.__lxInsight=true;window.refreshLucidLearnerState=w2;
    }
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',hook);else hook();
})();

/* Today without duplicates (2026-12-16, approved by RIKS 20:25 IST).
 * Goals and Insights have their own tabs, and the Lucid Agent home is the chat, so Today no longer repeats them:
 *  - hidden on Today: the Insight card, the Goals card, the compact "Ask Lucid" box, and the focus-minutes stat
 *    (same number as Insights > Focus time);
 *  - Today keeps what only lives here: Continue studying, the exam countdown + today's focus,
 *    the getting-started checklist and the day streak with the 14-day activity strip.
 * Elements are hidden by class only (IDs stay in the page), so every script that updates them keeps working.
 */
(function(){
  if(window.__lucidTodayTrim)return;window.__lucidTodayTrim=true;
  function hide(el){if(el)el.classList.add('lx-shell-hidden');}
  function trimToday(){
    var home=document.getElementById('home');if(!home)return;
    var ins=document.getElementById('todayInsight');hide(ins&&ins.closest('article'));
    var goals=document.getElementById('todayGoals');hide(goals&&goals.closest('.card'));
    hide(home.querySelector('.mn-ask'));
    var fh=document.getElementById('focusHours');hide(fh&&fh.closest('.mn-stat'));
    var week=home.querySelector('.mn-week');
    if(week){week.classList.add('lx-week-streak');var h=week.querySelector('.lx-card-head h3');if(h)h.textContent='Your streak';}
    // Move the checklist into the main column and drop the now-empty side column, so Today stays one tidy column.
    var main=home.querySelector('.lx-today-main'),side=home.querySelector('.lx-today-side'),gs=document.getElementById('gettingStarted');
    if(main&&gs&&gs.parentNode!==main){var exam=document.getElementById('lxExamToday');if(exam&&exam.parentNode===main)exam.insertAdjacentElement('afterend',gs);else main.insertBefore(gs,main.firstChild);}
    if(side)hide(side);
    var grid=home.querySelector('.lx-today-grid');if(grid)grid.classList.add('lx-today-one');
  }
  // One way to add material (2026-12-16): the top bar always has "Add resource", so the "Start learning / Add resource"
  // card on Today is hidden while it is in that empty state. The "Continue where you left off" card still shows.
  function trimStartCard(){
    var c=document.getElementById('todayContinue');if(!c)return;
    var k=c.querySelector('.kicker'),start=!!k&&k.textContent.trim()==='Start learning';
    var top=document.querySelector('.topbar button[onclick*="uploadModal"], header button[onclick*="uploadModal"]');
    c.classList.toggle('lx-shell-hidden',start&&!!top);
  }
  function watchStartCard(){
    var c=document.getElementById('todayContinue');if(!c||c.__lxStart)return;c.__lxStart=true;trimStartCard();
    try{new MutationObserver(trimStartCard).observe(c,{childList:true,subtree:true});}catch(_){}
  }
  function init(){try{trimToday();}catch(e){console.warn(e);}try{watchStartCard();}catch(e){console.warn(e);}}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
