/* Lucid tweaks — 2026-12-17 (approved by RIKS in a voice call, 00:08–00:12 IST).
 * 1. Reading room: Notes panel and Listen hidden; the focus timer becomes a small pill in the toolbar so the PDF gets the room.
 * 3. Insights: four clear boxes (Focus time, Quiz accuracy, Streak, Weak topics), the AI insight and one chart.
 *    Focus time = reading + video + audio sessions this week (frontend read only).
 * 4. Goals live inside Settings (sidebar entry removed; every "open Goals" link opens Settings → Goals).
 * 5. Catalogues: one-line explainer; cards show name, items, progress, deadline, Open and Quiz me.
 * 6. Insights removed from the sidebar; Today's "See insights" link opens it.
 * UI only: hidden elements keep their IDs, data and scripts.
 */
(function(){
  if(window.__lucidTweaks)return;window.__lucidTweaks=true;
  function $(id){return document.getElementById(id);}
  function addCss(href){if(document.querySelector('link[href^="'+href.split('?')[0]+'"]'))return;var l=document.createElement('link');l.rel='stylesheet';l.href=href;document.head.appendChild(l);}
  addCss('lucid-tweaks.css?v=1');
  function hide(el){if(el)el.classList.add('lxt-hidden');}
  function S(){try{return (typeof state!=='undefined'&&state)||{};}catch(_){return {};}}
  function db(){try{return (typeof lucidSupabase!=='undefined')?lucidSupabase:null;}catch(_){return null;}}
  function uid(){try{return (typeof lucidSession!=='undefined'&&lucidSession&&lucidSession.user&&lucidSession.user.id)||null;}catch(_){return null;}}
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function fmtMin(m){m=Math.round(Number(m)||0);if(m<60)return m+'m';var h=Math.floor(m/60),r=m%60;return h+'h'+(r?' '+r+'m':'');}

  /* ---------- 1. Reading room ---------- */
  function trimReader(){
    var page=$('reader');if(!page)return;
    var listen=page.querySelector('.reader-toolbar button[onclick*="listenAI"]');hide(listen);
    var notes=$('noteList');hide(notes&&notes.closest('.side-panel'));
    var layout=$('readerLayout');if(layout)layout.classList.add('lxt-reader-full');
    var card=page.querySelector('.timer-card.mn-session');var bar=page.querySelector('.reader-toolbar');
    if(card&&bar&&!card.classList.contains('lxt-pill')){
      card.classList.add('lxt-pill');card.setAttribute('aria-label','Focus timer');
      var ico=document.createElement('span');ico.className='lxt-pill-icon';ico.setAttribute('aria-hidden','true');
      ico.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/></svg>';
      card.insertBefore(ico,card.firstChild);
      var back=bar.querySelector('button[onclick*="library"]');
      if(back)back.insertAdjacentElement('afterend',card);else bar.insertBefore(card,bar.firstChild);
      var btn=$('timerButton');if(btn)btn.title='Start or pause the focus timer';
    }
    // Reader "Quick quiz" used to open an empty "Quick recall" box (not from this PDF). It now makes the quiz from the
    // open PDF in Lucid Agent, the same path as the agent's attached-resource quiz.
    var qq=page.querySelector('.reader-toolbar button[onclick*="quizModal"]');
    if(qq&&!qq.__lxt){qq.__lxt=true;qq.onclick=function(){
      var S=typeof state!=='undefined'?state:{};var id=S.currentResourceId;
      if(!id||typeof window.lucidAgentAttach!=='function'){if(typeof openModal==='function')openModal('quizModal');return;}
      var r=(S.uploadedBooks||[]).find(function(x){return (x.resourceId||x.id)===id;})||{};
      if(typeof window.lucidAgentNewChat==='function')window.lucidAgentNewChat();
      window.lucidAgentAttach({kind:'pdf',id:id,title:r.name||r.title||'This PDF'},{quiz:true});
    };}
    var btn2=$('timerButton');if(btn2&&/session/i.test(btn2.textContent))btn2.textContent=btn2.textContent.replace(/\s*session/i,'');
  }
  // keep the button label short ("Start"/"Pause") whatever the timer code writes
  function watchTimerLabel(){
    var b=$('timerButton');if(!b||b.__lxt)return;b.__lxt=true;
    new MutationObserver(function(){if(/session/i.test(b.textContent))b.textContent=b.textContent.replace(/\s*session/i,'');}).observe(b,{childList:true,characterData:true,subtree:true});
  }

  /* ---------- 3. Insights ---------- */
  function trimInsights(){
    var page=$('analytics');if(!page)return;
    var grid=page.querySelector('.analytics-grid');if(!grid)return;
    grid.classList.add('lxt-ins-grid');
    var pages=$('analyticsPages'),qs=$('analyticsQuestions');
    hide(pages&&pages.closest('.analytics-card'));hide(qs&&qs.closest('.analytics-card'));
    var rec=$('analyticsRecall');var rc=rec&&rec.closest('.analytics-card');
    if(rc){var k=rc.querySelector('.kicker');if(k)k.textContent='Quiz accuracy';var sub=rc.querySelector('.muted.small-text');if(sub)sub.textContent='Average score on your quizzes';}
    var fc=$('analyticsFocus');var fcard=fc&&fc.closest('.analytics-card');
    if(fcard){var fs=fcard.querySelector('.muted.small-text');if(fs)fs.textContent='Reading + videos, this week';}
    if(!$('lxtInsStreak')){
      var a=document.createElement('article');a.className='analytics-card card';
      a.innerHTML='<div class="kicker">Streak</div><div class="analytics-number" id="lxtInsStreak">0</div><div class="muted small-text lxt-ins-sub" id="lxtInsStreakSub">Days in a row you studied</div>';
      grid.appendChild(a);
      var w=document.createElement('article');w.className='analytics-card card';
      w.innerHTML='<div class="kicker">Weak topics</div><div class="analytics-number" id="lxtInsWeak">0</div><div class="muted small-text lxt-ins-sub">Below 70% in your quizzes</div><div class="lxt-weak-list" id="lxtInsWeakList"></div>';
      grid.appendChild(w);
    }
    var mastery=$('analyticsMastery');var two=mastery&&mastery.closest('.mn-two');
    hide(mastery&&mastery.closest('.mn-section'));if(two)two.classList.add('lxt-one');
    hide(page.querySelector('details.mn-more'));
    fillInsights();
  }
  function fillInsights(){
    var L=null;try{L=window.getLucidLearnerState?window.getLucidLearnerState():null;}catch(_){}
    var s=$('lxtInsStreak');if(!s)return;
    if(L){
      var st=L.streak||{};var cur=Number(st.current)||0;s.textContent=cur+(cur===1?' day':' days');
      var sub=$('lxtInsStreakSub');if(sub)sub.textContent='Best '+(Number(st.best)||0)+' · '+(st.active_today?'active today':'study today to keep it');
      var weak=((L.signals||{}).weak_concepts)||[];
      $('lxtInsWeak').textContent=String(weak.length);
      $('lxtInsWeakList').textContent=weak.length?weak.slice(0,3).map(function(w){return w.name+' ('+w.mastery+'%)';}).join(' · '):'None right now. Take a quiz to measure.';
    }
  }
  var focusBusy=false;
  async function fillFocus(){
    var c=db(),u=uid(),el=$('analyticsFocus');if(!c||!u||!el||focusBusy)return;focusBusy=true;
    try{
      var today=new Date();today.setHours(0,0,0,0);var ws=new Date(today);ws.setDate(today.getDate()-((today.getDay()+6)%7));var iso=ws.toISOString();
      var res=await Promise.all(['reading_sessions','video_sessions','audio_sessions'].map(function(t){return c.from(t).select('active_seconds').eq('user_id',u).gte('started_at',iso).limit(2000);}));
      var secs=[0,0,0];res.forEach(function(r,i){(r.data||[]).forEach(function(x){secs[i]+=Number(x.active_seconds)||0;});});
      var total=secs[0]+secs[1]+secs[2];
      el.textContent=fmtMin(total/60);el.title='Reading '+fmtMin(secs[0]/60)+' · Videos '+fmtMin(secs[1]/60)+(secs[2]?' · Audio '+fmtMin(secs[2]/60):'');
      window.__lxtFocusBreakdown={reading_seconds:secs[0],video_seconds:secs[1],audio_seconds:secs[2]};
    }catch(e){console.warn('Focus time:',e&&e.message);}finally{focusBusy=false;}
  }
  function hookMetrics(){
    var f=window.loadLucidDashboardMetrics;if(typeof f!=='function'||window.__lxtMetricsWrapped)return;window.__lxtMetricsWrapped=true;
    var w=function(){var r=f.apply(this,arguments);Promise.resolve(r).then(function(){fillFocus();fillInsights();}).catch(function(){});return r;};
    w.__lxt=true;window.loadLucidDashboardMetrics=w;
  }

  /* ---------- 4. Goals inside Settings ---------- */
  function goalsIntoSettings(){
    var set=document.querySelector('#settings .mn-settings'),list=$('goalList');if(!set||!list||$('lxtGoalsCard'))return;
    var card=document.createElement('div');card.className='card card-padding lxt-goals-card';card.id='lxtGoalsCard';
    card.innerHTML='<div class="lxt-goals-head"><div><h3 class="mn-card-title">Goals</h3><p class="muted small-text">Progress updates automatically as you study.</p></div><button class="primary-button btn-sm" type="button" id="lxtAddGoal">+ Add goal</button></div>';
    card.appendChild(list);
    set.insertBefore(card,set.firstChild);
    $('lxtAddGoal').onclick=function(){if(typeof openModal==='function')openModal('goalModal');};
  }
  function scrollGoals(){setTimeout(function(){var c=$('lxtGoalsCard');if(c)c.scrollIntoView({behavior:'smooth',block:'start'});},120);}
  function hookOpenPage(){
    var op=window.openPage;if(typeof op!=='function'||window.__lxtOpenWrapped)return;window.__lxtOpenWrapped=true;
    var w=function(pageId){
      if(pageId==='goals'&&$('lxtGoalsCard')){var r=op.call(this,'settings');scrollGoals();return r;}
      var r2=op.apply(this,arguments);
      if(pageId==='analytics'){setTimeout(function(){fillFocus();fillInsights();},50);}
      if(pageId==='catalogues'){setTimeout(enhanceCatalogues,50);}
      if(pageId==='reader'){setTimeout(trimReader,30);}
      return r2;
    };
    w.__lxt=true;window.openPage=w;
  }
  // "go('goals')" in lucid-learner.js calls openPage, so it is covered too.

  /* ---------- 5. Catalogues ---------- */
  var catMeta={deadline:{},video:{},at:0};
  async function loadCatMeta(){
    var c=db(),u=uid();if(!c||!u)return;if(Date.now()-catMeta.at<15000)return;catMeta.at=Date.now();
    try{
      var a=await c.from('catalogues').select('id,deadline').eq('owner_id',u);
      (a.data||[]).forEach(function(x){catMeta.deadline[x.id]=x.deadline;});
      var v=await c.from('resource_item_progress').select('resource_id,completed,metadata').eq('user_id',u).eq('item_key','video').limit(2000);
      (v.data||[]).forEach(function(x){var p=x.completed?100:Math.min(100,Number(x.metadata&&x.metadata.percent_watched)||0);catMeta.video[x.resource_id]=Math.round(p);});
    }catch(e){console.warn('Catalogue details:',e&&e.message);}
  }
  function catProgress(id){
    var items=(S().uploadedBooks||[]).filter(function(r){return (r.catalogueIds||[]).indexOf(id)>=0;});
    if(!items.length)return {n:0,pct:0};
    var sum=0;items.forEach(function(r){sum+=r.type==='pdf'?(Number(r.progressPercent)||0):(catMeta.video[r.resourceId||r.id]||0);});
    return {n:items.length,pct:Math.round(sum/items.length)};
  }
  var enhancing=false;
  async function enhanceCatalogues(){
    var grid=$('catalogueGrid');if(!grid||enhancing)return;
    var p=document.querySelector('#catalogues .page-heading p');
    if(p&&!p.classList.contains('lxt-cat-explain')){p.classList.add('lxt-cat-explain');p.textContent='A catalogue is a subject folder: put that subject\u2019s PDFs and videos in it, see your progress, and take a quiz on the whole subject.';}
    var cards=grid.querySelectorAll('.catalogue-card');var cats=S().catalogues||[];
    if(!cards.length||cards.length!==cats.length)return;
    enhancing=true;
    try{
      await loadCatMeta();
      cards.forEach(function(card,i){
        var cat=cats[i];if(!cat)return;
        card.classList.add('lxt-cat');card.dataset.catId=cat.id;
        var old=card.querySelector('.lxt-cat-actions-old')||[].slice.call(card.querySelectorAll(':scope > div:not(.lxt-cat-btns):not(.lxt-cat-prog):not(.lxt-cat-due):not(.cat-icon):not(.cat-resource-preview)')).filter(function(d){return d.querySelector('button');})[0];if(old)old.classList.add('lxt-cat-actions-old');
        var pr=catProgress(cat.id);
        var meta=card.querySelector('.cat-meta');if(meta)meta.textContent=pr.n+' '+(pr.n===1?'item':'items');
        var prog=card.querySelector('.lxt-cat-prog');if(!prog){prog=document.createElement('div');prog.className='lxt-cat-prog';(meta||card.querySelector('h3')).insertAdjacentElement('afterend',prog);}
        prog.innerHTML='<div class="progress-track"><span class="progress-fill" style="width:'+pr.pct+'%"></span></div><span>'+pr.pct+'%</span>';
        var dl=catMeta.deadline[cat.id];var due=card.querySelector('.lxt-cat-due');
        if(dl){if(!due){due=document.createElement('div');due.className='lxt-cat-due';prog.insertAdjacentElement('afterend',due);}
          var d=new Date(dl);due.textContent='Deadline: '+(isNaN(d)?String(dl):d.toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}));}
        else if(due)due.remove();
        if(!card.querySelector('.lxt-cat-btns')){
          var b=document.createElement('div');b.className='lxt-cat-btns';
          b.innerHTML='<button type="button" class="secondary-button btn-sm" data-a="open">Open</button><button type="button" class="primary-button btn-sm" data-a="quiz">Quiz me</button><button type="button" class="ghost-button btn-sm lxt-cat-more" data-a="more" aria-label="More options" title="Add resource or delete">\u22EF</button>';
          card.appendChild(b);if(old)card.appendChild(old);
          b.querySelector('[data-a="open"]').onclick=function(){if(window.openLucidCatalogue)window.openLucidCatalogue(cat.id).catch(function(e){if(typeof showToast==='function')showToast(e.message,'\u26A0');});};
          b.querySelector('[data-a="quiz"]').onclick=function(){
            if(!catProgress(cat.id).n){if(typeof showToast==='function')showToast('Add a PDF or video to this catalogue first.','\u2139');return;}
            if(window.lucidAgentNewChat&&window.lucidAgentAttach){window.lucidAgentNewChat();window.lucidAgentAttach({kind:'catalogue',id:cat.id,title:cat.title},{quiz:true});}
          };
          b.querySelector('[data-a="more"]').onclick=function(){card.classList.toggle('lxt-more-open');};
        }
      });
    }finally{enhancing=false;}
  }
  function watchCatalogues(){
    var grid=$('catalogueGrid');if(!grid||grid.__lxt)return;grid.__lxt=true;
    var t=null;new MutationObserver(function(){clearTimeout(t);t=setTimeout(enhanceCatalogues,80);}).observe(grid,{childList:true});
  }

  /* ---------- 6. Insights out of the sidebar ---------- */
  function hideInsightsNav(){document.querySelectorAll('.nav-item[data-page="analytics"]').forEach(function(b){b.classList.add('lxt-hidden');});}

  function init(){
    [trimReader,watchTimerLabel,trimInsights,goalsIntoSettings,hookOpenPage,hookMetrics,watchCatalogues,enhanceCatalogues,hideInsightsNav].forEach(function(f){try{f();}catch(e){console.warn('lucid-tweaks',e);}});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
  // Other scripts (agent sidebar, rooms) load after this one and rebuild/wrap things; re-apply a few times.
  var n=0;var iv=setInterval(function(){n++;init();if(n>=10)clearInterval(iv);},700);
})();
