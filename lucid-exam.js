/* Lucid Exam mode (2026-12-16): general vs exam-specific study, exam countdown and
 * today's focus on Today, exam-linked goals and catalogues, and a Settings card.
 * Uses the owner-only `exams` table. No AI calls. Wraps existing functions only.
 */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const toast=(m,i)=>{try{(window.showToast||console.log)(m,i);}catch(_){}};
const db=()=>lucidSupabase;
const uid=()=>(typeof lucidSession!=='undefined'&&lucidSession&&lucidSession.user&&lucidSession.user.id)||null;
const ic=(n,s)=>window.lucidIcon?window.lucidIcon(n,s||16):'';
const learner=()=>window.getLucidLearnerState?window.getLucidLearnerState():null;
const S=()=>typeof state!=='undefined'?state:{};
const DAY=86400000;
/* =====================================================================
 * 1. EXAM MODE
 * ===================================================================== */
const COMMON_EXAMS=['JEE Main','JEE Advanced','NEET UG','GATE','CAT','UPSC CSE Prelims','SSC CGL','CUET UG','NIMCET (MCA entrance)','University semester exam','Class 12 board exams','Class 10 board exams'];
let exams=[],examsLoaded=false;
function onboarding(){const s=learner();return (s&&s.profile&&s.profile.onboarding)||{};}
function studyMode(){return onboarding().study_mode||null;}
function activeExam(){
  const o=onboarding();
  return exams.find(e=>e.id===o.exam_id)||exams.find(e=>e.is_active)||null;
}
function daysLeft(exam){
  if(!exam||!exam.exam_date)return null;
  const d=new Date(exam.exam_date+'T00:00:00'),t=new Date();t.setHours(0,0,0,0);
  return Math.round((d-t)/DAY);
}
function fmtDate(iso){try{return new Date(iso+'T12:00:00').toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});}catch(_){return iso;}}
async function loadExams(){
  if(!uid()){exams=[];examsLoaded=false;return exams;}
  const {data,error}=await db().from('exams').select('id,name,exam_date,subjects,is_active,created_at').eq('owner_id',uid()).order('created_at',{ascending:false});
  if(error){console.warn('Exams unavailable:',error.message);return exams;}
  exams=data||[];examsLoaded=true;return exams;
}
window.loadLucidExams=loadExams;
window.getLucidActiveExam=()=>activeExam();

async function saveMode(mode,examId){
  const patch={study_mode:mode};
  if(mode==='exam'&&examId)patch.exam_id=examId;
  const {data,error}=await db().rpc('save_onboarding',{p_data:patch});
  if(error)throw error;
  const s=learner();if(s&&s.profile)s.profile.onboarding=data||Object.assign({},s.profile.onboarding||{},patch);
  return data;
}
async function upsertExam(input,existingId){
  const subjects=String(input.subjects||'').split(',').map(x=>x.trim()).filter(Boolean).slice(0,30).map(x=>x.slice(0,60));
  const row={name:String(input.name||'').trim().slice(0,120),exam_date:input.exam_date||null,subjects,is_active:true};
  if(!row.name)throw new Error('Enter the exam name.');
  let res;
  if(existingId)res=await db().from('exams').update(row).eq('id',existingId).eq('owner_id',uid()).select('id,name,exam_date,subjects,is_active,created_at').single();
  else res=await db().from('exams').insert(Object.assign({owner_id:uid()},row)).select('id,name,exam_date,subjects,is_active,created_at').single();
  if(res.error)throw res.error;
  // Only one active exam at a time keeps Today simple.
  await db().from('exams').update({is_active:false}).eq('owner_id',uid()).neq('id',res.data.id).eq('is_active',true);
  await loadExams();
  return res.data;
}
window.saveLucidExam=upsertExam;

/* ---- Exam modal ---- */
function examModal(){
  let m=$('lxExamModal');if(m)return m;
  m=document.createElement('div');m.className='modal-backdrop';m.id='lxExamModal';m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');m.setAttribute('aria-labelledby','lxExamTitle');
  m.innerHTML='<div class="modal lx-exam-modal"><div class="modal-header"><h2 id="lxExamTitle">Your exam</h2><button class="close-button" type="button" aria-label="Close" data-close>×</button></div>'+
    '<div class="form-stack">'+
    '<label class="form-label">Exam<input id="lxExamName" list="lxExamList" maxlength="120" placeholder="e.g. GATE, NEET UG, MCA semester exam" autocomplete="off"></label>'+
    '<datalist id="lxExamList">'+COMMON_EXAMS.map(x=>'<option value="'+esc(x)+'"></option>').join('')+'</datalist>'+
    '<label class="form-label">Exam date<input id="lxExamDate" type="date"></label>'+
    '<label class="form-label">Subjects <span class="muted">(optional, comma separated)</span><input id="lxExamSubjects" maxlength="600" placeholder="e.g. DBMS, Operating Systems, Java"></label>'+
    '<p class="muted small-text">Today will show a countdown and a daily focus. You can link goals and catalogues to this exam.</p>'+
    '<button class="primary-button full-width" type="button" id="lxExamSave">Save exam</button></div></div>';
  document.body.appendChild(m);
  m.querySelector('[data-close]').onclick=()=>closeModal('lxExamModal');
  m.addEventListener('click',e=>{if(e.target===m)closeModal('lxExamModal');});
  return m;
}
window.openLucidExamModal=function(opts){
  if(!uid()){toast('Sign in to set up an exam.','⚠');return;}
  const m=examModal(),ex=(opts&&opts.fresh)?null:activeExam();
  $('lxExamTitle').textContent=ex?'Edit your exam':'Set up your exam';
  $('lxExamName').value=ex?ex.name:'';$('lxExamDate').value=ex&&ex.exam_date?ex.exam_date:'';
  $('lxExamSubjects').value=ex&&ex.subjects?ex.subjects.join(', '):'';
  $('lxExamDate').min=new Date().toISOString().slice(0,10);
  $('lxExamSave').onclick=async()=>{
    const b=$('lxExamSave');b.disabled=true;b.textContent='Saving…';
    try{
      const saved=await upsertExam({name:$('lxExamName').value,exam_date:$('lxExamDate').value,subjects:$('lxExamSubjects').value},ex&&ex.id);
      await saveMode('exam',saved.id);
      closeModal('lxExamModal');toast('Exam saved: '+saved.name+'.','✓');renderExamUI();
    }catch(e){toast('Could not save exam: '+(e.message||e),'⚠');}
    finally{b.disabled=false;b.textContent='Save exam';}
  };
  openModal('lxExamModal');setTimeout(()=>$('lxExamName').focus(),60);
};
window.setLucidStudyMode=async function(mode){
  if(!uid())return;
  try{
    if(mode==='exam'&&!activeExam()){window.openLucidExamModal({fresh:true});return;}
    await saveMode(mode,mode==='exam'?activeExam().id:null);
    toast(mode==='exam'?'Exam-specific study is on.':'General study is on.','✓');renderExamUI();
  }catch(e){toast('Could not save: '+(e.message||e),'⚠');}
};

/* ---- Today: exam card, today's focus, and the one-time choice ---- */
function focusSuggestions(exam,s){
  const out=[];const sig=(s&&s.signals)||{};const left=daysLeft(exam);
  const weak=(sig.weak_concepts||[]).filter(w=>w&&w.name);
  if(left!==null&&left>=0&&left<=7)out.push({icon:'quiz',text:'Final stretch: take a full quiz on each subject and revise mistakes.',page:'practice',cta:'Practice'});
  if(weak.length)out.push({icon:'target',text:'Revise '+weak[0].name+' — mastery '+Math.round(Number(weak[0].mastery)||0)+'%.',page:'practice',cta:'Practice'});
  if(Number(sig.reviews_due)>0)out.push({icon:'layers',text:sig.reviews_due+' flashcard review'+(sig.reviews_due==1?'':'s')+' due.',page:'practice',cta:'Review'});
  const subs=(exam&&exam.subjects)||[];
  if(subs.length){const today=subs[Math.floor(Date.now()/DAY)%subs.length];out.push({icon:'book',text:'Today\'s subject: '+today+'.',page:'library',cta:'Open library'});}
  const minsLeft=Number(sig.minutes_left)||0,daysWeek=Math.max(1,Number(sig.days_left_in_week)||1);
  if(minsLeft>0)out.push({icon:'clock',text:'Aim for about '+Math.max(15,Math.round(minsLeft/daysWeek/5)*5)+' minutes of focused study today.',page:'library',cta:'Start'});
  if(!out.length)out.push({icon:'spark',text:'Add your syllabus PDFs or lectures, then quiz yourself on one topic.',page:'library',cta:'Add material'});
  return out.slice(0,3);
}
function renderExamUI(){
  try{renderTodayExam();}catch(e){console.warn(e);}
  try{renderSettingsMode();}catch(e){console.warn(e);}
  try{syncExamSelects();}catch(e){console.warn(e);}
}
window.renderLucidExamUI=renderExamUI;
function renderTodayExam(){
  const host=$('lxExamToday');if(!host)return;
  if(!uid()){host.hidden=true;return;}
  const s=learner(),o=onboarding(),mode=o.study_mode;
  const ex=activeExam();
  if(!mode&&(o.completed_at||o.skipped_at)&&!sessionStorage.getItem('lx-mode-later')){
    host.hidden=false;host.className='card card-padding lx-mode-pick';
    host.innerHTML='<div class="lx-card-head"><div><div class="kicker">One quick choice</div><h3>How are you studying?</h3></div></div>'+
      '<div class="lx-mode-options"><button type="button" class="lx-choice" data-mode="general"><span class="lx-choice-icon">'+ic('book',20)+'</span><span class="lx-choice-text"><strong>General study</strong><small>Learn at your own pace</small></span></button>'+
      '<button type="button" class="lx-choice" data-mode="exam"><span class="lx-choice-icon">'+ic('target',20)+'</span><span class="lx-choice-text"><strong>Exam-specific</strong><small>Countdown, daily focus and exam goals</small></span></button></div>'+
      '<div class="lx-card-foot"><button type="button" class="lx-link" data-later>Decide later</button></div>';
    host.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>window.setLucidStudyMode(b.dataset.mode));
    host.querySelector('[data-later]').onclick=()=>{sessionStorage.setItem('lx-mode-later','1');host.hidden=true;};
    return;
  }
  if(mode!=='exam'||!ex){host.hidden=true;return;}
  const left=daysLeft(ex);
  const big=left===null?'—':left<0?'Done':left===0?'Today':String(left);
  const unit=left===null?'Add a date':left<0?'exam date passed':left===0?'exam day':left===1?'day left':'days left';
  const subs=(ex.subjects||[]).slice(0,6).map(x=>'<span class="tag">'+esc(x)+'</span>').join('');
  const sug=focusSuggestions(ex,s);
  host.hidden=false;host.className='card card-padding lx-exam-card';
  host.innerHTML='<div class="lx-exam-top"><div class="lx-exam-count'+(left!==null&&left<=7&&left>=0?' soon':'')+'"><strong>'+esc(big)+'</strong><span>'+esc(unit)+'</span></div>'+
    '<div class="lx-exam-meta"><div class="kicker">Exam</div><h3>'+esc(ex.name)+'</h3><p class="muted small-text">'+(ex.exam_date?esc(fmtDate(ex.exam_date)):'No date set')+'</p>'+(subs?'<div class="lx-exam-subjects">'+subs+'</div>':'')+'</div>'+
    '<button type="button" class="lx-link lx-exam-edit" data-edit>Edit</button></div>'+
    '<div class="lx-focus"><div class="kicker">Today\'s focus</div><ul>'+sug.map((x,i)=>'<li><span class="lx-focus-ic">'+ic(x.icon,15)+'</span><span>'+esc(x.text)+'</span><button type="button" class="lx-link" data-sug="'+i+'">'+esc(x.cta)+'</button></li>').join('')+'</ul></div>'+
    '<div class="lx-card-foot"><span></span><button type="button" class="lx-link" data-goal>Add exam goal</button></div>';
  host.querySelector('[data-edit]').onclick=()=>window.openLucidExamModal();
  host.querySelectorAll('[data-sug]').forEach(b=>b.onclick=()=>{const x=sug[Number(b.dataset.sug)];if(x.page==='library'&&x.cta==='Add material')openModal('uploadModal');else openPage(x.page);});
  host.querySelector('[data-goal]').onclick=()=>{openPage('goals');openGoalModalFor(ex.id);};
}
function renderSettingsMode(){
  const host=$('lxStudyModeSettings');if(!host)return;
  const mode=studyMode()||'general',ex=activeExam();
  host.innerHTML='<div class="lx-seg" role="radiogroup" aria-label="Study mode">'+
    '<button type="button" role="radio" aria-checked="'+(mode!=='exam')+'" class="'+(mode!=='exam'?'active':'')+'" data-m="general">General study</button>'+
    '<button type="button" role="radio" aria-checked="'+(mode==='exam')+'" class="'+(mode==='exam'?'active':'')+'" data-m="exam">Exam-specific</button></div>'+
    (mode==='exam'&&ex?'<p class="small-text" style="margin-top:12px"><strong>'+esc(ex.name)+'</strong>'+(ex.exam_date?' · '+esc(fmtDate(ex.exam_date)):'')+'</p><div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><button type="button" class="secondary-button btn-sm" data-edit>Edit exam</button><button type="button" class="ghost-button btn-sm" data-new>Switch to a different exam</button></div>':'<p class="muted small-text" style="margin-top:12px">Exam-specific adds a countdown and daily focus to Today, and lets you link goals and catalogues to your exam.</p>')+
    '<p class="muted small-text" style="margin-top:10px">Saved straight away.</p>';
  host.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>window.setLucidStudyMode(b.dataset.m));
  const e=host.querySelector('[data-edit]');if(e)e.onclick=()=>window.openLucidExamModal();
  const n=host.querySelector('[data-new]');if(n)n.onclick=()=>window.openLucidExamModal({fresh:true});
}

/* ---- Goals and catalogues linked to the exam ---- */
function examOptions(selected){
  return '<option value="">General (no exam)</option>'+exams.map(e=>'<option value="'+esc(e.id)+'"'+(e.id===selected?' selected':'')+'>'+esc(e.name)+(e.is_active?'':' (past)')+'</option>').join('');
}
function syncExamSelects(){
  const def=(studyMode()==='exam'&&activeExam())?activeExam().id:'';
  [['lxGoalExam','lxGoalExamWrap'],['lxCatExam','lxCatExamWrap']].forEach(([sid,wid])=>{
    const sel=$(sid),wrap=$(wid);if(!sel||!wrap)return;
    wrap.hidden=!exams.length;
    const keep=sel.dataset.touched?sel.value:def;
    sel.innerHTML=examOptions(keep);
  });
  renderGoalSuggestions();
}
function openGoalModalFor(examId){
  syncExamSelects();const sel=$('lxGoalExam');if(sel&&examId){sel.value=examId;sel.dataset.touched='1';}
  renderGoalSuggestions();openModal('goalModal');
}
window.openLucidGoalModalForExam=openGoalModalFor;
function renderGoalSuggestions(){
  const host=$('lxGoalSuggest');if(!host)return;
  const sel=$('lxGoalExam'),ex=sel&&exams.find(e=>e.id===sel.value);
  if(!ex){host.hidden=true;host.innerHTML='';return;}
  const left=daysLeft(ex),hours=left&&left>0?Math.max(5,Math.min(200,Math.round(left*1.5))):20;
  const items=[
    {t:'Finish the '+ex.name+' syllabus',type:'Milestone',v:'',d:ex.exam_date},
    {t:'Reach 80% quiz accuracy for '+ex.name,type:'Quiz accuracy',v:80,d:ex.exam_date},
    {t:'Study '+hours+' hours before '+ex.name,type:'Focus hours',v:hours,d:ex.exam_date}
  ];
  host.hidden=false;
  host.innerHTML='<span class="muted small-text">Quick picks:</span>'+items.map((x,i)=>'<button type="button" class="lx-chip" data-i="'+i+'">'+esc(x.t)+'</button>').join('');
  host.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{const x=items[Number(b.dataset.i)];$('goalDesc').value=x.t;$('goalType').value=x.type;$('goalTarget').value=x.v;if(x.d)$('goalDeadline').value=x.d;});
}
function wrapGoalsAndCatalogues(){
  const baseCreateGoal=window.createLucidGoal;
  if(typeof baseCreateGoal==='function'&&!baseCreateGoal.__lxExam){
    window.createLucidGoal=async function(input){
      const examId=($('lxGoalExam')&&!$('lxGoalExamWrap').hidden&&$('lxGoalExam').value)||null;
      const res=await baseCreateGoal(input);
      if(examId&&res&&res.id){const {error}=await db().from('learning_goals').update({exam_id:examId}).eq('id',res.id).eq('owner_id',uid());if(error)toast('Goal saved, but not linked to the exam: '+error.message,'⚠');else await window.loadLucidGoals();}
      const sel=$('lxGoalExam');if(sel)delete sel.dataset.touched;
      return res;
    };
    window.createLucidGoal.__lxExam=true;
  }
  const baseLoadGoals=window.loadLucidGoals;
  if(typeof baseLoadGoals==='function'&&!baseLoadGoals.__lxExam){
    window.loadLucidGoals=async function(){
      const goals=await baseLoadGoals.apply(this,arguments);
      try{await tagGoals(goals||[]);}catch(e){console.warn(e);}
      return goals;
    };
    window.loadLucidGoals.__lxExam=true;
  }
  const baseCreateCat=window.createLucidCatalogue;
  if(typeof baseCreateCat==='function'&&!baseCreateCat.__lxExam){
    window.createLucidCatalogue=async function(input){
      const examId=($('lxCatExam')&&!$('lxCatExamWrap').hidden&&$('lxCatExam').value)||null;
      const res=await baseCreateCat(input);
      if(examId&&res&&res.id){const {error}=await db().from('catalogues').update({exam_id:examId}).eq('id',res.id).eq('owner_id',uid());if(error)toast('Catalogue created, but not linked to the exam: '+error.message,'⚠');}
      const sel=$('lxCatExam');if(sel)delete sel.dataset.touched;
      return res;
    };
    window.createLucidCatalogue.__lxExam=true;
  }
  const baseLoadCats=window.loadLucidCatalogues;
  if(typeof baseLoadCats==='function'&&!baseLoadCats.__lxExam){
    window.loadLucidCatalogues=async function(){
      const r=await baseLoadCats.apply(this,arguments);
      try{await tagCatalogues();}catch(e){console.warn(e);}
      return r;
    };
    window.loadLucidCatalogues.__lxExam=true;
  }
}
async function tagGoals(goals){
  const list=$('goalList');if(!list||!uid()||!goals.length)return;
  if(!examsLoaded)await loadExams();
  const {data,error}=await db().from('learning_goals').select('id,exam_id').eq('owner_id',uid()).not('exam_id','is',null);
  if(error)return;
  const byId=new Map((data||[]).map(r=>[r.id,r.exam_id]));
  const items=list.querySelectorAll('.goal-item');
  if(items.length!==goals.length)return;
  goals.forEach((g,i)=>{
    const exId=byId.get(g.id);const ex=exId&&exams.find(e=>e.id===exId);
    const item=items[i];const old=item.querySelector('.lx-exam-tag');if(old)old.remove();
    if(ex){const t=document.createElement('span');t.className='lx-exam-tag';t.textContent=ex.name;const meta=item.querySelector('.muted.small-text');(meta||item).appendChild(t);}
  });
}
async function tagCatalogues(){
  const grid=$('catalogueGrid');if(!grid||!uid())return;
  if(!examsLoaded)await loadExams();
  const {data,error}=await db().from('catalogues').select('id,exam_id').eq('owner_id',uid()).order('created_at',{ascending:false});
  if(error)return;
  const cards=grid.querySelectorAll('.catalogue-card');
  if(cards.length!==(data||[]).length)return;
  (data||[]).forEach((c,i)=>{
    const ex=c.exam_id&&exams.find(e=>e.id===c.exam_id);const card=cards[i];
    const old=card.querySelector('.lx-exam-tag');if(old)old.remove();
    if(ex){const t=document.createElement('span');t.className='lx-exam-tag';t.textContent=ex.name;const h=card.querySelector('h3');if(h)h.insertAdjacentElement('afterend',t);}
  });
}

function onSignedIn(){loadExams().then(()=>renderExamUI()).catch(e=>console.warn(e));}
function boot(){
  wrapGoalsAndCatalogues();
  const baseRefresh=window.refreshLucidLearnerState;
  if(typeof baseRefresh==='function'&&!baseRefresh.__lxExam){
    window.refreshLucidLearnerState=function(){
      return baseRefresh.apply(this,arguments).then(s=>{try{if(s){if(!examsLoaded)loadExams().then(renderExamUI);else renderExamUI();}}catch(e){console.warn(e);}return s;});
    };
    window.refreshLucidLearnerState.__lxExam=true;
  }
  const baseAuth=window.updateLucidAuthUI;
  if(typeof baseAuth==='function'&&!baseAuth.__lxExam){
    window.updateLucidAuthUI=async function(session){
      const r=await baseAuth.apply(this,arguments);
      if(session&&session.user)onSignedIn();else{exams=[];examsLoaded=false;renderExamUI();}
      return r;
    };
    window.updateLucidAuthUI.__lxExam=true;
  }
  const ge=$('lxGoalExam');if(ge)ge.addEventListener('change',()=>{ge.dataset.touched='1';renderGoalSuggestions();});
  const ce=$('lxCatExam');if(ce)ce.addEventListener('change',()=>{ce.dataset.touched='1';});
  const baseModal=window.openModal;
  if(typeof baseModal==='function'&&!baseModal.__lxExam){window.openModal=function(id){if(id==='goalModal'||id==='catalogueModal')try{syncExamSelects();}catch(_){}return baseModal.apply(this,arguments);};window.openModal.__lxExam=true;}
  if(uid())onSignedIn();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
