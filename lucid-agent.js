/* Lucid Agent home — Gemini-style chat (2026-12-16, approved by RIKS).
 * - One prompt bar is the main screen. "+" attaches a resource (upload a new PDF/YouTube link, or pick one from the
 *   Library or a catalogue). With a resource attached, questions go to the AI Guide with that resource's text/transcript.
 *   With nothing attached, Lucid Agent answers normal and personal (progress, weak topics, goals) questions.
 * - Quizzes are generated in the chat from the attached resource. Answers are checked and saved to the same tables as
 *   the Practice quiz (save_lucid_quiz / record_lucid_quiz_answer / submit_lucid_quiz_attempt), so XP, mastery,
 *   weak/strong topics and Insights keep updating.
 * - AI is called only through the existing frontend paths and edge functions (ai-guide, lucid-agent via
 *   invokeLucidAgentLocalFirst, ai-learning via callLucidLocalQuiz/callLearningEngine). No server, prompt, timeout or
 *   local-bridge change. Chats are kept in this browser only (localStorage, per user).
 */
(function(){
'use strict';
if(window.__lucidAgent)return;window.__lucidAgent=true;
function addCss(href){if(document.querySelector('link[href^="'+href.split('?')[0]+'"]'))return;var l=document.createElement('link');l.rel='stylesheet';l.href=href;document.head.appendChild(l);}
addCss('lucid-agent.css?v=2');

/* ---------- helpers ---------- */
const $=id=>document.getElementById(id);
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const st=()=>(typeof state!=='undefined'?state:{});
const uid=()=>{try{return (typeof lucidSession!=='undefined'&&lucidSession&&lucidSession.user&&lucidSession.user.id)||null;}catch(_){return null;}};
const db=()=>lucidSupabase;
const toast=(m,i)=>{try{showToast(m,i||'✦');}catch(_){}};
const ic=(name,size)=>'<span data-icon="'+name+'" data-size="'+(size||16)+'" aria-hidden="true"></span>';
const deco=root=>{try{window.decorateLucidIcons&&window.decorateLucidIcons(root);}catch(_){}};
function md(text){
  try{if(window.lucidRenderMarkdown){const h=window.lucidRenderMarkdown(String(text||''));if(h)return '<div class="lf-md">'+h+'</div>';}}catch(_){}
  return '<div class="lf-md"><p>'+esc(text).replace(/\n{2,}/g,'</p><p>').replace(/\n/g,'<br>')+'</p></div>';
}
function firstName(){
  try{const L=window.getLucidLearnerState&&window.getLucidLearnerState();const n=(L&&L.profile&&L.profile.display_name)||(st().preferences&&st().preferences.name)||'';return String(n).trim().split(/\s+/)[0]||'';}catch(_){return '';}
}

/* ---------- chat storage (this browser only) ---------- */
const MAX_CHATS=12;
let chats=[],chat=null,attached=null,busy=false;
const storeKey=()=>'lucid-agent-chats-v1:'+(uid()||'anon');
function loadChats(){try{chats=JSON.parse(localStorage.getItem(storeKey())||'[]')||[];}catch(_){chats=[];}}
function saveChats(){
  try{
    if(chat&&chat.messages.length){chats=chats.filter(c=>c.id!==chat.id);chats.unshift(chat);}
    chats=chats.slice(0,MAX_CHATS);
    localStorage.setItem(storeKey(),JSON.stringify(chats.map(c=>({id:c.id,title:c.title,updated:c.updated,attached:c.attached||null,messages:c.messages.slice(-40)}))));
  }catch(_){}
  renderRecent();
}
function newChatObj(){return {id:'c'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),title:'New chat',updated:Date.now(),messages:[],attached:null};}

/* ---------- page shell ---------- */
function ensurePage(){
  if($('agent'))return;
  const home=$('home');if(!home)return;
  const sec=document.createElement('section');sec.className='page';sec.id='agent';sec.setAttribute('aria-label','Lucid Agent');
  sec.innerHTML=
   '<div class="lxa is-empty" id="lxa">'+
    '<div class="lxa-hero" id="lxaHero"><h1 class="lxa-hello" id="lxaHello">Hello</h1><p class="lxa-sub">What would you like to learn today?</p></div>'+
    '<div class="lxa-thread" id="lxaThread" aria-live="polite"></div>'+
    '<div class="lxa-dock">'+
     '<div class="lxa-box" id="lxaBox">'+
      '<div class="lxa-attach" id="lxaAttach" hidden></div>'+
      '<textarea id="lxaInput" rows="1" placeholder="Ask Lucid" aria-label="Ask Lucid"></textarea>'+
      '<div class="lxa-row">'+
       '<div class="lxa-plus-wrap"><button type="button" class="lxa-icon-btn" id="lxaPlus" aria-label="Add a resource" aria-haspopup="true" aria-expanded="false">'+ic('plus',20)+'</button>'+
        '<div class="lxa-menu" id="lxaMenu" role="menu" hidden>'+
         '<button type="button" role="menuitem" data-act="pdf">'+ic('upload',16)+'<span><strong>Upload a PDF</strong><small>Add a new document</small></span></button>'+
         '<button type="button" role="menuitem" data-act="yt">'+ic('video',16)+'<span><strong>Add a YouTube link</strong><small>Video or playlist</small></span></button>'+
         '<button type="button" role="menuitem" data-act="pick">'+ic('library',16)+'<span><strong>Choose from Library</strong><small>A resource or a whole catalogue</small></span></button>'+
        '</div></div>'+
       '<span class="lxa-mode" id="lxaMode">Lucid Agent</span>'+
       '<button type="button" class="lxa-send" id="lxaSend" aria-label="Send" disabled>'+ic('arrow',18)+'</button>'+
      '</div>'+
     '</div>'+
     '<div class="lxa-chips" id="lxaChips"></div>'+
     '<p class="lxa-foot">Lucid can make mistakes. Check important facts against your material.</p>'+
    '</div>'+
   '</div>';
  home.parentNode.insertBefore(sec,home);
  try{if(typeof pageNames!=='undefined')pageNames.agent='Lucid';}catch(_){}
  deco(sec);bindShell();
}
function bindShell(){
  const input=$('lxaInput'),send=$('lxaSend');
  const grow=()=>{input.style.height='auto';input.style.height=Math.min(200,input.scrollHeight)+'px';send.disabled=busy||!input.value.trim();};
  input.addEventListener('input',grow);
  input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();submit();}});
  send.addEventListener('click',submit);
  const plus=$('lxaPlus'),menu=$('lxaMenu');
  plus.addEventListener('click',e=>{e.stopPropagation();const open=menu.hidden;menu.hidden=!open;plus.setAttribute('aria-expanded',open?'true':'false');});
  document.addEventListener('click',e=>{if(!menu.hidden&&!menu.contains(e.target)&&e.target!==plus){menu.hidden=true;plus.setAttribute('aria-expanded','false');}});
  menu.addEventListener('click',e=>{const b=e.target.closest('button[data-act]');if(!b)return;menu.hidden=true;plus.setAttribute('aria-expanded','false');
    if(b.dataset.act==='pick')openPicker();else openUpload(b.dataset.act);});
}
function submit(){const input=$('lxaInput');const t=input.value.trim();if(!t||busy)return;input.value='';input.style.height='auto';$('lxaSend').disabled=true;send(t);}

/* ---------- rendering ---------- */
function renderHero(){
  const n=firstName();const h=$('lxaHello');if(h)h.textContent=n?('Hello, '+n):'Hello';
  const box=$('lxa');if(box)box.classList.toggle('is-empty',!chat||!chat.messages.length);
}
function renderChips(){
  const host=$('lxaChips');if(!host)return;
  const list=attached?[['Summarize this','Summarize this in five clear points.'],['Quiz me','Quiz me with 5 questions on this.'],['Key concepts','What are the key concepts I should know from this?'],['Explain simply','Explain the main idea in simple words with an example.'],['Explain it back','__explain__']]
    :[['How am I doing?','How am I doing this week? Summarise my progress.'],['My weak topics','What are my weak and strong topics, and what should I work on next?'],['Study plan','Make a short study plan for this week based on my goals and exam.'],['Quiz me on a resource','__pick_quiz__'],['Explain it back','__pick_explain__']];
  host.innerHTML=list.map((c,i)=>'<button type="button" class="lxa-chip" data-i="'+i+'">'+esc(c[0])+'</button>').join('');
  host.querySelectorAll('.lxa-chip').forEach(b=>b.onclick=()=>{const c=list[Number(b.dataset.i)];if(c[1]==='__pick_quiz__'){openPicker({thenQuiz:true});return;}if(c[1]==='__pick_explain__'){openPicker({thenExplain:true});return;}if(c[1]==='__explain__'){if(!busy)startExplain(true);return;}if(!busy)send(c[1]);});
  host.hidden=!!(chat&&chat.messages.length>2);
}
function renderAttach(){
  const a=$('lxaAttach'),mode=$('lxaMode');if(!a)return;
  if(!attached){a.hidden=true;a.innerHTML='';if(mode)mode.textContent='Lucid Agent';renderChips();return;}
  const kindIcon=attached.kind==='video'?'video':attached.kind==='catalogue'?'catalogue':'book';
  const kindLabel=attached.kind==='video'?'Video':attached.kind==='catalogue'?'Catalogue':'PDF';
  a.hidden=false;
  a.innerHTML='<span class="lxa-att-chip">'+ic(kindIcon,15)+'<span class="lxa-att-text"><strong>'+esc(attached.title)+'</strong><small>'+kindLabel+(attached.note?' · '+esc(attached.note):'')+'</small></span><button type="button" class="lxa-att-x" aria-label="Remove attached resource">'+ic('close',14)+'</button></span>';
  a.querySelector('.lxa-att-x').onclick=()=>{setAttached(null);};
  if(mode)mode.textContent='Answers from your resource';
  deco(a);renderChips();
}
function setAttached(a){attached=a;if(chat)chat.attached=a;renderAttach();}
function msgEl(role){const d=document.createElement('div');d.className='lxa-msg lxa-'+role;return d;}
function scrollEnd(){const t=$('lxaThread');if(!t)return;const last=t.lastElementChild;if(last)last.scrollIntoView({block:'end',behavior:'smooth'});}
function addUser(text,silent){
  const t=$('lxaThread');const d=msgEl('user');d.innerHTML='<div class="lxa-bubble">'+esc(text).replace(/\n/g,'<br>')+'</div>';t.appendChild(d);
  if(!silent){chat.messages.push({role:'user',text});if(chat.title==='New chat')chat.title=text.slice(0,60);chat.updated=Date.now();}
  renderHero();scrollEnd();
}
function addBot(text,opts){
  opts=opts||{};const t=$('lxaThread');const d=msgEl('bot');
  d.innerHTML='<div class="lxa-avatar" aria-hidden="true">L</div><div class="lxa-body">'+(opts.label?'<div class="lxa-label">'+esc(opts.label)+'</div>':'')+md(text)+'</div>';
  t.appendChild(d);
  if(!opts.silent){chat.messages.push({role:'bot',text,label:opts.label||''});chat.updated=Date.now();saveChats();}
  renderHero();scrollEnd();return d;
}
function addThinking(label){
  const t=$('lxaThread');const d=msgEl('bot');d.classList.add('lxa-thinking');
  d.innerHTML='<div class="lxa-avatar" aria-hidden="true">L</div><div class="lxa-body"><span class="lxa-dots"><i></i><i></i><i></i></span><span class="lxa-think-text">'+esc(label||'Thinking…')+'</span></div>';
  t.appendChild(d);scrollEnd();
  return {el:d,set:txt=>{const s=d.querySelector('.lxa-think-text');if(s)s.textContent=txt;},done:()=>d.remove()};
}
function renderThread(){
  const t=$('lxaThread');if(!t)return;t.innerHTML='';
  (chat&&chat.messages||[]).forEach(m=>{
    if(m.role==='user')addUser(m.text,true);
    else if(m.role==='bot')addBot(m.text,{silent:true,label:m.label});
    else if(m.role==='quiz'){const d=msgEl('bot');d.innerHTML='<div class="lxa-avatar" aria-hidden="true">L</div><div class="lxa-body"><div class="lxa-quiz lxa-quiz-past"><div class="lxa-quiz-head"><strong>Quiz · '+esc(m.title)+'</strong><span>'+(m.score!=null?('Score '+m.score+'/'+m.total):(m.total+' questions'))+'</span></div><p class="muted small-text">Saved to your progress. Ask for a new quiz to practise again.</p></div></div>';t.appendChild(d);}
  });
  renderHero();renderChips();
}

/* ---------- sending ---------- */
const QUIZ_RE=/\b(quiz me|test me|make (me )?(a )?quiz|give me (a )?quiz|generate (a )?quiz|create (a )?quiz|start (a )?quiz|new quiz|mcqs? (on|from)|quiz (on|from) (this|it)|practice questions)\b|क्विज़ (बनाओ|लो)|टेस्ट लो/i;
const EXPLAIN_RE=/\b(explain it back|oral recall|teach it back)\b/i;
const PROGRESS_RE=/\b(how am i doing|this week|my week|weak topics?|streaks?|my name|what'?s my name|who am i|progress|analyse|analyze|weak|strong|mastery|accuracy|quiz|performance|study|pages|focus|completion|learning|improve|insight|goal|goals|exam|streak|xp|plan)\b/i;
function history(){return (chat&&chat.messages||[]).filter(m=>m.role==='user'||m.role==='bot').slice(-5,-1).map(m=>({role:m.role==='user'?'user':'assistant',content:String(m.text||'').slice(0,1200)}));}
async function send(text){
  if(busy)return;
  if(!uid()){addUser(text);addBot('Please sign in so Lucid can use your learning data.');return;}
  if(!chat)chat=newChatObj();
  addUser(text);busy=true;$('lxaSend').disabled=true;
  try{
    if(EXPLAIN_RE.test(text)){
      if(attached){busy=false;await startExplain(false);return;}
      addBot('Pick the resource you want to explain back (or upload a new one). I will ask you one question about it and check your answer.');openPicker({thenExplain:true});return;
    }
    if(QUIZ_RE.test(text)){
      if(attached){const n=/\b(10|ten)\b/i.test(text)?10:5;await startQuiz(n);return;}
      addBot('Pick the resource you want to be quizzed on (or upload a new one), and I will make the quiz right here.');openPicker({thenQuiz:true});return;
    }
    if(attached)await askResource(text);else await askAgent(text);
  }catch(e){addBot('Sorry, I could not complete that: '+(e&&e.message||e),{label:'Error'});}
  finally{busy=false;const i=$('lxaInput');$('lxaSend').disabled=!(i&&i.value.trim());saveChats();}
}
async function askAgent(text){
  const th=addThinking(PROGRESS_RE.test(text)?'Looking at your learning data…':'Thinking…');
  try{
    const progress=PROGRESS_RE.test(text);
    // Lucid Agent picks which learner data to read from the wording of the request. For personal questions, lead with
    // words it recognises ("mastery", "weak areas") so it reads the learner's data; "quiz" would be taken as a request
    // to make a quiz, so say "practice" instead. Study-plan requests already have their own wording.
    let request=text;
    if(progress&&!/\b(study plan|timetable|learning plan|schedule|roadmap)\b/i.test(text)&&!/\b(progress|summary|performance|weak areas|mastery|quiz history|accuracy|completion|learning stats|how am i doing)\b/i.test(text))
      request='Use my mastery data and weak areas. '+text.replace(/\bquiz(zes)?\b/gi,'practice');
    else if(progress)request=text.replace(/\bquiz(zes)?\b/gi,'practice');
    const payload={action:progress?'home_chat':'chat',request,preferred_name:String((st().preferences&&st().preferences.name)||'').trim()||null,history:history()};
    const data=await window.invokeLucidAgentLocalFirst(payload);
    const out=data.text||(data.result&&data.result.text)||(typeof data.result==='string'?data.result:'');
    th.done();addBot(out||'I did not get an answer back. Please try again.');if(out)recordQuestion('lucid_agent');
  }catch(e){
    th.done();const m=String(e&&e.message||e);
    addBot(/429|quota|rate.?limit/i.test(m)?'The AI is out of free requests for the moment. Your data is safe; please try again in a little while.':'Lucid Agent could not answer: '+m,{label:'Error'});
  }
}

/* ---------- resource context ---------- */
const pageCache=new Map(),videoCache=new Map();
const STOP=new Set('the a an and or of to in on for with about this that what which who how why is are was were be been it its as at by from into my me i you your can could should would do does did explain tell give show make summarize summarise please some any all key main idea ideas concept concepts simple simply words example points five clear know'.split(' '));
function tokens(s){return Array.from(new Set(String(s||'').toLowerCase().match(/[a-z0-9\u0900-\u097f]{3,}/g)||[])).filter(w=>!STOP.has(w));}
async function pdfPages(id){
  if(pageCache.has(id))return pageCache.get(id);
  const pages=(await window.getLucidResourcePages(id))||[];pageCache.set(id,pages);return pages;
}
async function videoTranscript(resourceId,title,onWait){
  if(videoCache.has(resourceId))return videoCache.get(resourceId);
  let transcript='';
  const cur=st().currentVideoContext;if(cur&&cur.resource_id===resourceId&&String(cur.transcript||'').trim())transcript=String(cur.transcript).trim();
  if(!transcript){
    const r=await db().from('resource_videos').select('youtube_video_id,transcript').eq('resource_id',resourceId).maybeSingle();
    if(r.error)throw new Error(r.error.message);
    transcript=String(r.data&&r.data.transcript||'').trim();
    if(!transcript&&r.data&&r.data.youtube_video_id){
      // Same on-demand request as the Videos page (lucid-video-tracking.js): the server prepares the transcript once,
      // caches it per video and saves it on the resource.
      try{
        if(onWait)onWait('Lucid is watching this video to prepare its transcript (about 30–60 seconds, first time only)…');
        const fetched=await window.invokeLucidFunction('youtube-transcript',{video_id:r.data.youtube_video_id,resource_id:resourceId,generate:true});
        transcript=String(fetched&&fetched.transcript||'').trim();
      }catch(e){console.warn('Transcript unavailable:',e&&e.message);}
    }
  }
  if(transcript)videoCache.set(resourceId,transcript);
  return transcript;
}
function books(){return (st().uploadedBooks||[]);}
function resourcesOf(a){
  if(!a)return [];
  if(a.kind==='catalogue')return books().filter(r=>(r.catalogueIds||[]).includes(a.id)&&(r.type==='pdf'||r.type==='video'));
  const r=books().find(x=>(x.resourceId||x.id)===a.id);return r?[r]:[{id:a.id,resourceId:a.id,name:a.title,type:a.kind}];
}
function bestPages(pages,q,limit){
  const words=tokens(q);
  const scored=pages.filter(p=>String(p.text_content||'').trim()).map(p=>{const t=String(p.text_content).toLowerCase();let s=0;words.forEach(w=>{let i=t.indexOf(w);while(i!==-1&&s<400){s++;i=t.indexOf(w,i+w.length);}});return {p,s};});
  const hits=scored.filter(x=>x.s>0).sort((a,b)=>b.s-a.s).slice(0,limit).map(x=>x.p);
  if(hits.length)return hits.sort((a,b)=>a.page_number-b.page_number);
  const all=scored.map(x=>x.p);if(all.length<=limit)return all;
  const out=[];for(let i=0;i<limit;i++)out.push(all[Math.floor(i*(all.length-1)/Math.max(1,limit-1))]);return out;
}
async function buildResourceContext(q,onWait){
  const list=resourcesOf(attached);if(!list.length)throw new Error('The attached resource is no longer in your Library.');
  const pdfs=list.filter(r=>r.type==='pdf'),vids=list.filter(r=>r.type==='video');
  const parts=[];let topPdf=null,topPage=null,budget=8500;
  for(const r of pdfs.slice(0,6)){
    const pages=await pdfPages(r.resourceId||r.id);
    const picked=bestPages(pages,q,pdfs.length>1?2:3);
    picked.forEach(p=>{if(budget<=0)return;const txt=String(p.text_content).slice(0,Math.min(2600,budget));budget-=txt.length;parts.push('SOURCE: '+r.name+' — PAGE '+p.page_number+'\n'+txt);if(!topPdf){topPdf=r.resourceId||r.id;topPage=p.page_number;}});
  }
  let video=null;
  if(vids.length&&(!pdfs.length||attached.kind==='video')){
    const v=vids[0];const tr=await videoTranscript(v.resourceId||v.id,v.name,onWait);
    video={title:v.name,transcript:tr};
  }else if(vids.length&&budget>1500){
    for(const v of vids.slice(0,2)){const tr=await videoTranscript(v.resourceId||v.id,v.name,onWait);if(tr&&budget>800){const s=tr.slice(0,Math.min(3000,budget));budget-=s.length;parts.push('SOURCE: video "'+v.name+'" (transcript excerpt)\n'+s);}}
  }
  return {parts,topPdf,topPage,video,pdfCount:pdfs.length,vidCount:vids.length};
}
async function askResource(text){
  const th=addThinking('Reading '+(attached.kind==='video'?'the video transcript':attached.kind==='catalogue'?'your catalogue':'your PDF')+'…');
  try{
    const ctx=await buildResourceContext(text,th.set);
    if(ctx.video&&!ctx.video.transcript&&!ctx.parts.length){th.done();addBot('I could not prepare a transcript for **'+attached.title+'** yet, so I can\'t answer from this video. Please try again in a minute.');return;}
    if(!ctx.video&&!ctx.parts.length){th.done();addBot('I could not find readable text in **'+attached.title+'**. If it is a scanned PDF, it may still be processing or need text extraction.');return;}
    th.set('Thinking…');
    let question;
    if(ctx.video&&!ctx.parts.length){
      question='Question about the learner\'s video document "'+ctx.video.title+'". Answer only from its transcript.\n\nStudent question: '+text;
    }else{
      question='Question about the learner\'s uploaded document "'+attached.title+'". Use these excerpts from the document (page numbers are given). If they do not cover the question, say so and clearly label any general explanation.\n\nEXCERPTS:\n'+ctx.parts.join('\n\n---\n\n')+'\n\nStudent question: '+text;
    }
    const body={question,style:String(st().coachMode||'Gentle'),resource_id:ctx.video&&!ctx.parts.length?null:(attached.kind==='pdf'?attached.id:ctx.topPdf),
      video_context:ctx.video&&ctx.video.transcript&&!ctx.parts.length?{title:ctx.video.title,transcript:ctx.video.transcript}:null,
      current_page:Number(ctx.topPage)||1,history:history()};
    const data=await window.invokeLucidFunction('ai-guide',body);
    let answer=String(data&&data.text||'');
    if(!/^\s*(hi|hello|hey|namaste)\b/i.test(text))answer=answer.replace(/^\s*(hello|hi|hey)[^.!\n]{0,40}[.!]\s*(i'?m here to help[.!]?)?\s*/i,'');
    th.done();addBot(answer||'The AI Guide returned an empty answer.',{label:'From '+attached.title});if(answer)recordQuestion('lucid_agent_resource');
  }catch(e){th.done();const m=String(e&&e.message||e);addBot(/429|quota|rate.?limit/i.test(m)?'The AI is out of free requests for the moment. Please try again in a little while.':'I could not answer from this resource: '+m,{label:'Error'});}
}

/* ---------- quizzes in the chat ---------- */
let quizChain=Promise.resolve();
const validMcq=q=>q&&q.prompt&&Array.isArray(q.options)&&q.options.length===4&&Number.isInteger(Number(q.answer_index))&&Number(q.answer_index)>=0&&Number(q.answer_index)<=3&&q.options.every(o=>String(o||'').trim());
async function generateFromPdfs(list,count,th){
  const selection={resourceIds:list.map(r=>r.resourceId||r.id),catalogueId:attached.kind==='catalogue'?attached.id:null,resources:list};
  const context=await window.collectLucidPracticeContext(selection);
  const full=String(context.page_content||'');if(!full.trim())throw new Error('No extracted text was found in this resource.');
  const total=Math.ceil(count/5),out=[];
  for(let b=0;b<total;b++){
    const n=Math.min(5,count-out.length),seg=Math.ceil(full.length/total),start=b*seg;
    const excerpt=full.slice(start,Math.min(full.length,start+seg)).slice(0,3600);
    const bctx={source_resource_ids:context.source_resource_ids,source_titles:context.source_titles,catalogue_id:context.catalogue_id,page_content:excerpt,question_count:n,difficulty:'Balanced',question_format:'mcq'};
    const request='Generate batch '+(b+1)+' of '+total+'. Create exactly '+n+' distinct MCQs using only this excerpt. Test conceptual understanding, comparisons and application. Avoid repeating concepts/questions from previous batches.';
    th.set('Writing questions'+(total>1?' ('+(b+1)+' of '+total+')':'')+'…');
    let qs;
    try{const local=await window.callLucidLocalQuiz(request,bctx);qs=local.questions;}
    catch(localError){console.warn('Local quiz unavailable; using cloud:',localError&&localError.message);const cloud=await window.callLearningEngine('quiz',request,bctx);qs=(cloud.result&&cloud.result.questions)||cloud.questions||[];}
    const valid=(qs||[]).filter(validMcq);
    if(valid.length<n)throw new Error('The AI returned '+valid.length+' usable questions instead of '+n+'. Please try again.');
    out.push(...valid.slice(0,n));
  }
  return {questions:out,sourceIds:context.source_resource_ids,catalogueId:context.catalogue_id,sourceTitle:context.source_titles.join(', '),coverage:'sampled_source_batches'};
}
async function generateFromVideo(v,th){
  th.set('Getting the video transcript…');
  const tr=await videoTranscript(v.resourceId||v.id,v.name,th.set);
  if(!tr)throw new Error('A transcript for this video is not ready yet, so a quiz can\'t be made from it. Please try again in a minute.');
  th.set('Writing questions…');
  const data=await window.callLearningEngine('quiz','Create five multiple-choice questions using only this video transcript. Include explanations.',{video_title:v.name,video_transcript:tr,question_count:5,question_format:'mcq'});
  const qs=((data.result&&data.result.questions)||[]).filter(q=>q.prompt&&Array.isArray(q.options)&&q.options.length>=2&&q.options.length<=6&&Number.isInteger(Number(q.answer_index))&&Number(q.answer_index)>=0&&Number(q.answer_index)<q.options.length);
  if(!qs.length)throw new Error('No valid questions came back from the transcript. Please try again.');
  return {questions:qs,sourceIds:[v.resourceId||v.id],catalogueId:null,sourceTitle:v.name,coverage:'video_transcript'};
}
async function startQuiz(count){
  const th=addThinking('Preparing your quiz…');
  try{
    const list=resourcesOf(attached),pdfs=list.filter(r=>r.type==='pdf'),vids=list.filter(r=>r.type==='video');
    let g;
    if(pdfs.length&&attached.kind!=='video')g=await generateFromPdfs(pdfs,count,th);
    else if(vids.length)g=await generateFromVideo(vids[0],th);
    else throw new Error('This resource has no PDF text or video to make a quiz from.');
    th.set('Saving the quiz…');
    const quizId=await window.saveLucidQuiz({resourceId:g.sourceIds.length===1?g.sourceIds[0]:null,resourceIds:g.sourceIds,catalogueId:g.catalogueId,sourceTitle:g.sourceTitle,format:'mcq',difficulty:'Balanced',coverage:g.coverage,instructions:'Lucid Agent chat quiz',
      questions:g.questions.map(q=>({prompt:String(q.prompt),options:q.options.map(String),answer_index:Number(q.answer_index),explanation:String(q.explanation||''),type:'mcq',concept_key:String(q.concept_key||'').trim()}))});
    if(!quizId)throw new Error('The quiz could not be saved. Please sign in again and retry.');
    const card={quizId,qids:(window.currentGeneratedQuestionIds||[]).slice(),sourceIds:g.sourceIds,catalogueId:g.catalogueId,attemptId:null,attemptKey:null,
      title:attached.title,questions:g.questions.map(q=>({q:String(q.prompt),opts:q.options.map(String),ans:Number(q.answer_index),explanation:String(q.explanation||'')})),answers:{},graded:0,correct:0,submitted:false};
    th.done();renderQuizCard(card);
  }catch(e){th.done();const m=String(e&&e.message||e);addBot(/429|quota|rate.?limit/i.test(m)?'The AI is out of free requests for the moment, so I could not make the quiz. Please try again in a little while.':'I could not make the quiz: '+m,{label:'Error'});}
}
function useCard(c){window.currentGeneratedQuestionIds=c.qids;window.currentGeneratedQuizId=c.quizId;window.currentQuizAttemptId=c.attemptId;window.currentQuizAttemptKey=c.attemptKey;window.currentQuizSourceIds=c.sourceIds;window.currentQuizSourceId=c.sourceIds[0]||null;window.currentQuizCatalogueId=c.catalogueId;window.currentQuizSubmitted=false;}
function keepCard(c){c.attemptId=window.currentQuizAttemptId||c.attemptId;c.attemptKey=window.currentQuizAttemptKey||c.attemptKey;}
function renderQuizCard(card){
  const t=$('lxaThread');const d=msgEl('bot');
  d.innerHTML='<div class="lxa-avatar" aria-hidden="true">L</div><div class="lxa-body"><div class="lxa-quiz"><div class="lxa-quiz-head"><strong>Quiz · '+esc(card.title)+'</strong><span class="lxa-quiz-progress">0 / '+card.questions.length+' answered</span></div>'+
    card.questions.map((q,i)=>'<div class="lxa-q" data-i="'+i+'"><div class="lxa-q-text"><span class="lxa-q-num">'+(i+1)+'</span><div>'+md(q.q)+'</div></div><div class="lxa-opts">'+
      q.opts.map((o,j)=>'<button type="button" class="lxa-opt" data-j="'+j+'"><span class="lxa-opt-key">'+String.fromCharCode(65+j)+'</span><span class="lxa-opt-text">'+esc(o)+'</span></button>').join('')+
    '</div><div class="lxa-q-feedback" hidden></div></div>').join('')+
    '<div class="lxa-quiz-result" hidden></div></div></div>';
  t.appendChild(d);
  const msgIndex=chat.messages.push({role:'quiz',title:card.title,total:card.questions.length,score:null})-1;saveChats();
  d.querySelectorAll('.lxa-q').forEach(qel=>{
    const i=Number(qel.dataset.i);
    qel.querySelectorAll('.lxa-opt').forEach(btn=>btn.onclick=()=>answer(card,d,qel,i,Number(btn.dataset.j),msgIndex));
  });
  scrollEnd();
}
function answer(card,root,qel,i,j,msgIndex){
  if(card.answers[i]!=null||card.submitted)return;
  card.answers[i]=j;
  const q=card.questions[i];
  qel.querySelectorAll('.lxa-opt').forEach(b=>{b.disabled=true;});
  qel.querySelector('.lxa-opt[data-j="'+j+'"]').classList.add('picked');
  const fb=qel.querySelector('.lxa-q-feedback');fb.hidden=false;fb.innerHTML='<span class="muted small-text">Checking…</span>';
  quizChain=quizChain.then(async()=>{
    let ok=(j===q.ans),saved=true;
    try{useCard(card);const r=await window.recordLucidQuizAnswer({quizId:card.quizId,quizIndex:i,question:q.q,selectedOption:q.opts[j],skipped:false,explanation:q.explanation});keepCard(card);ok=!!r.isCorrect;}
    catch(e){saved=false;console.warn('Quiz answer not saved:',e&&e.message);}
    if(ok)card.correct++;
    qel.classList.add(ok?'is-right':'is-wrong');
    const right=qel.querySelector('.lxa-opt[data-j="'+q.ans+'"]');if(right)right.classList.add('correct');
    if(!ok)qel.querySelector('.lxa-opt[data-j="'+j+'"]').classList.add('wrong');
    fb.innerHTML='<div class="lxa-verdict">'+(ok?ic('check',15)+' Correct':ic('close',15)+' Not quite — the answer is '+String.fromCharCode(65+q.ans))+'</div>'+(q.explanation?md(q.explanation):'')+(saved?'':'<p class="muted small-text">This answer could not be saved (connection issue).</p>');
    deco(fb);
    card.graded++;const done=card.graded;
    const prog=root.querySelector('.lxa-quiz-progress');if(prog)prog.textContent=done+' / '+card.questions.length+' answered';
    if(done===card.questions.length)await finishQuiz(card,root,msgIndex);
  }).catch(e=>console.warn(e));
}
async function finishQuiz(card,root,msgIndex){
  card.submitted=true;
  const res=root.querySelector('.lxa-quiz-result');res.hidden=false;res.innerHTML='<span class="muted small-text">Saving your result…</span>';
  let correct=card.correct,total=card.questions.length,savedNote='Saved to your progress. XP, mastery and Insights are updated.';
  try{useCard(card);const r=await window.submitLucidQuizAttempt({});keepCard(card);if(r){correct=Number(r.correct_count??correct);total=Number(r.total_questions||total);}}
  catch(e){savedNote='Your score could not be saved ('+String(e&&e.message||e).slice(0,120)+').';}
  try{window.scheduleLucidRefresh&&window.scheduleLucidRefresh(400);}catch(_){}
  const pct=total?Math.round(correct/total*100):0;
  res.innerHTML='<div class="lxa-score"><div class="lxa-score-num">'+correct+'/'+total+'</div><div><strong>'+(pct>=80?'Great work!':pct>=50?'Good effort.':'Keep practising.')+' '+pct+'%</strong><p class="muted small-text">'+esc(savedNote)+'</p></div></div>'+
    '<div class="lxa-score-actions"><button type="button" class="lxa-chip" data-a="again">New quiz on this</button><button type="button" class="lxa-chip" data-a="explain">Explain what I got wrong</button><button type="button" class="lxa-chip" data-a="weak">My weak topics</button><button type="button" class="lxa-chip" data-a="teach">Explain it back</button></div>';
  if(chat.messages[msgIndex])chat.messages[msgIndex].score=correct;saveChats();
  res.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{
    if(busy)return;const a=b.dataset.a;
    if(a==='teach'){if(attached)startExplain(true);else openPicker({thenExplain:true});return;}
    if(a==='again'){if(attached)send('Quiz me with 5 new questions on this.');else addBot('Attach the resource again with **+** to get a new quiz.');}
    else if(a==='weak'){const keep=attached;attached=null;send('What are my weak and strong topics, and what should I work on next?').finally(()=>{setAttached(keep);});}
    else{const wrong=card.questions.map((q,i)=>card.answers[i]!=null&&card.answers[i]!==q.ans?('Q: '+q.q+'\nMy answer: '+q.opts[card.answers[i]]+'\nCorrect: '+q.opts[q.ans]):null).filter(Boolean);
      if(!wrong.length){addBot('You got everything right — nothing to explain. Try a harder quiz or a new resource.');return;}
      const keep=attached;attached=null;send('Explain these quiz questions I got wrong, simply and briefly:\n\n'+wrong.join('\n\n')).finally(()=>{setAttached(keep);});}
  });
  scrollEnd();
}

/* ---------- Explain it back, in the chat (2026-12-16, approved by RIKS) ----------
 * Same flow and server calls as the old Practice > Explain it back panel (newOralQuestion / evaluateOral):
 * ai-learning 'teach' makes one source-grounded question, ai-learning 'evaluate_recall' checks the answer against the
 * same source, and the result is recorded as an oral_recall_evaluated learning event, then the learning profile reloads.
 */
function recordQuestion(surface){
  try{if(!uid())return;const rid=attached&&attached.kind!=='catalogue'?attached.id:null;
    db().rpc('track_learning_event',{p_event_type:'ai_question',p_catalogue_id:null,p_resource_id:rid,p_session_id:null,p_payload:{surface}}).then(r=>{if(!r.error&&window.scheduleLucidRefresh)window.scheduleLucidRefresh(1500);});}catch(_){}
}
async function recallContext(set){
  const list=resourcesOf(attached),pdfs=list.filter(r=>r.type==='pdf'),vids=list.filter(r=>r.type==='video');
  if(pdfs.length&&attached.kind!=='video'){
    const selection={resourceIds:pdfs.map(r=>r.resourceId||r.id),catalogueId:attached.kind==='catalogue'?attached.id:null,resources:pdfs};
    const c=await window.collectLucidPracticeContext(selection);
    if(!String(c&&c.page_content||'').trim())throw new Error('No extracted text was found in this resource.');
    return c;
  }
  if(vids.length){
    const v=vids[0];set('Getting the video transcript…');
    const tr=await videoTranscript(v.resourceId||v.id,v.name,set);
    if(!tr)throw new Error('A transcript for this video is not ready yet. Please try again in a minute.');
    return {source_resource_ids:[v.resourceId||v.id],source_titles:[v.name],catalogue_id:null,source_type:'video',video_title:v.name,page_content:String(tr).slice(0,24000)};
  }
  throw new Error('This resource has no PDF text or video transcript to explain from.');
}
async function startExplain(showUser){
  if(busy)return;
  if(!uid()){addBot('Please sign in so Lucid can save your explanation.');return;}
  if(!attached){openPicker({thenExplain:true});return;}
  if(!chat)chat=newChatObj();
  if(showUser)addUser('Explain it back');
  busy=true;const sendBtn=$('lxaSend');if(sendBtn)sendBtn.disabled=true;
  const th=addThinking('Preparing a question from '+attached.title+'…');
  try{
    const context=await recallContext(th.set);
    th.set('Writing your question…');
    const data=await window.callLearningEngine('teach','Generate one challenging but fair open-ended oral-recall question from the supplied source material. Put the question in checkpoints[0].question. Do not use outside facts.',context);
    const question=data&&data.result&&data.result.checkpoints&&data.result.checkpoints[0]&&data.result.checkpoints[0].question;
    if(!question)throw new Error('No source-grounded question was returned.');
    th.done();renderExplainCard(question,context,attached.title);
  }catch(e){th.done();const m=String(e&&e.message||e);addBot(/429|quota|rate.?limit/i.test(m)?'The AI is out of free requests for the moment. Please try again in a little while.':'I could not prepare an Explain it back question: '+m,{label:'Error'});}
  finally{busy=false;const i=$('lxaInput');if(sendBtn)sendBtn.disabled=!(i&&i.value.trim());saveChats();}
}
function renderExplainCard(question,context,title){
  const d=addBot('**'+question+'**\n\nAnswer in your own words. I will check it against **'+title+'** and save the result to your progress.',{label:'Explain it back · '+title});
  const body=d.querySelector('.lxa-body');
  const box=document.createElement('div');box.className='lxa-explain';
  box.innerHTML='<textarea class="lxa-explain-input" rows="4" aria-label="Your explanation" placeholder="Explain the idea in your own words…"></textarea><div class="lxa-explain-actions"><button type="button" class="primary-button btn-sm lxa-explain-check">Check my answer</button></div>';
  body.appendChild(box);scrollEnd();
  const ta=box.querySelector('textarea'),btn=box.querySelector('.lxa-explain-check');
  setTimeout(()=>{try{ta.focus();}catch(_){}},60);
  btn.onclick=async()=>{
    const answer=ta.value.trim();
    if(!answer){toast('Write your explanation first.','⚠');ta.focus();return;}
    if(busy)return;busy=true;btn.disabled=true;ta.disabled=true;
    addUser(answer);
    const th=addThinking('Checking your answer against the source…');
    try{
      const data=await window.callLearningEngine('evaluate_recall','Evaluate the learner response strictly against the supplied source. Identify missing concepts and unsupported claims. Question: '+question+' Learner response: '+answer,Object.assign({},context,{question,answer}));
      const result=(data&&data.result)||{};
      let saved=true;
      try{const r=await db().rpc('track_learning_event',{p_event_type:'oral_recall_evaluated',p_catalogue_id:context.catalogue_id||null,p_resource_id:(context.source_resource_ids&&context.source_resource_ids[0])||null,p_session_id:null,
        p_payload:{question,answer,score:result.score,coverage:result.coverage,accuracy:result.accuracy,clarity:result.clarity,missing:result.missing||[]}});if(r&&r.error)throw r.error;}
      catch(err){saved=false;console.warn('Explain it back not saved:',err&&err.message);}
      th.done();
      const text=(typeof window.formatLearningResult==='function'?window.formatLearningResult(result):JSON.stringify(result))+'\n\n'+(saved?'_Saved to your progress._':'_This result could not be saved (connection issue)._');
      const fb=addBot(text,{label:'Explain it back · feedback'});
      const acts=document.createElement('div');acts.className='lxa-score-actions';
      acts.innerHTML='<button type="button" class="lxa-chip" data-a="more">Another question</button><button type="button" class="lxa-chip" data-a="quiz">Quiz me on this</button>';
      fb.querySelector('.lxa-body').appendChild(acts);
      acts.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{if(busy)return;if(b.dataset.a==='more')startExplain(false);else if(attached)send('Quiz me with 5 questions on this.');else openPicker({thenQuiz:true});});
      try{window.lucidMarkLearningActivity&&window.lucidMarkLearningActivity();}catch(_){}
      try{if(window.loadLucidLearningProfile)window.loadLucidLearningProfile().catch(()=>{});}catch(_){}
      try{window.scheduleLucidRefresh&&window.scheduleLucidRefresh(800);}catch(_){}
    }catch(e){th.done();btn.disabled=false;ta.disabled=false;const m=String(e&&e.message||e);addBot(/429|quota|rate.?limit/i.test(m)?'The AI is out of free requests for the moment. Your answer is still in the box; please try again in a little while.':'I could not check your answer: '+m,{label:'Error'});}
    finally{busy=false;saveChats();scrollEnd();}
  };
}

/* ---------- "+" : upload or pick ---------- */
let uploadWatch=null;
function openUpload(kind){
  if(typeof openModal!=='function')return;
  const before=new Set(books().map(r=>r.resourceId||r.id));
  openModal('uploadModal');
  try{const tab=document.querySelector('#uploadModal .tab-btn[onclick*="\''+(kind==='yt'?'youtube':'file')+'\'"]');if(tab&&typeof switchTab==='function')switchTab('uploadTab',kind==='yt'?'youtube':'file',tab);}catch(_){}
  clearInterval(uploadWatch);let ticks=0;
  uploadWatch=setInterval(()=>{
    ticks++;if(ticks>120){clearInterval(uploadWatch);return;}
    const fresh=books().find(r=>!before.has(r.resourceId||r.id)&&(r.type==='pdf'||r.type==='video'));
    if(fresh){clearInterval(uploadWatch);
      setAttached({kind:fresh.type==='video'?'video':'pdf',id:fresh.resourceId||fresh.id,title:fresh.name,note:fresh.type==='pdf'&&fresh.status==='processing'?'still processing':''});
      toast('Attached "'+fresh.name+'" to your chat.','✦');
      if(!document.querySelector('#agent.page.active')&&typeof openPage==='function')openPage('agent');}
  },2500);
}
function openPicker(opts){
  opts=opts||{};
  const old=$('lxaPicker');if(old)old.remove();
  const res=books().filter(r=>(r.type==='pdf'&&r.status!=='failed')||r.type==='video');
  const cats=(st().catalogues||[]);
  const m=document.createElement('div');m.className='modal-backdrop open';m.id='lxaPicker';
  m.innerHTML='<div class="modal lxa-picker" role="dialog" aria-label="Choose a resource"><div class="modal-header"><h2>Choose a resource</h2><button class="close-button" type="button" aria-label="Close">×</button></div>'+
    '<input type="search" class="lxa-pick-search" placeholder="Search your library" aria-label="Search your library">'+
    '<div class="lxa-pick-tabs" role="tablist"><button type="button" class="active" data-t="res">Resources</button><button type="button" data-t="cat">Catalogues</button></div>'+
    '<div class="lxa-pick-list" data-list="res">'+(res.length?res.map(r=>'<button type="button" class="lxa-pick-item" data-kind="'+(r.type==='video'?'video':'pdf')+'" data-id="'+esc(r.resourceId||r.id)+'" data-title="'+esc(r.name)+'">'+ic(r.type==='video'?'video':'book',16)+'<span><strong>'+esc(r.name)+'</strong><small>'+(r.type==='video'?'Video':'PDF'+(Number(r.pages)?' · '+r.pages+' pages':''))+(r.status==='processing'?' · processing':'')+'</small></span></button>').join(''):'<p class="muted small-text">Your library is empty. Use “Upload a PDF” or “Add a YouTube link” first.</p>')+'</div>'+
    '<div class="lxa-pick-list" data-list="cat" hidden>'+(cats.length?cats.map(c=>{const n=books().filter(r=>(r.catalogueIds||[]).includes(c.id)).length;return '<button type="button" class="lxa-pick-item" data-kind="catalogue" data-id="'+esc(c.id)+'" data-title="'+esc(c.title)+'">'+ic('catalogue',16)+'<span><strong>'+esc(c.title)+'</strong><small>'+n+' resource'+(n===1?'':'s')+'</small></span></button>';}).join(''):'<p class="muted small-text">No catalogues yet.</p>')+'</div>'+
    '<div class="lxa-pick-foot"><button type="button" class="ghost-button btn-sm" data-act="pdf">'+ic('upload',14)+' Upload a PDF</button><button type="button" class="ghost-button btn-sm" data-act="yt">'+ic('video',14)+' Add a YouTube link</button></div></div>';
  document.body.appendChild(m);deco(m);
  const close=()=>m.remove();
  m.querySelector('.close-button').onclick=close;m.addEventListener('click',e=>{if(e.target===m)close();});
  m.querySelectorAll('.lxa-pick-tabs button').forEach(b=>b.onclick=()=>{m.querySelectorAll('.lxa-pick-tabs button').forEach(x=>x.classList.toggle('active',x===b));m.querySelectorAll('.lxa-pick-list').forEach(l=>l.hidden=l.dataset.list!==b.dataset.t);});
  m.querySelector('.lxa-pick-search').oninput=e=>{const q=e.target.value.toLowerCase();m.querySelectorAll('.lxa-pick-item').forEach(it=>{it.hidden=!!q&&!it.dataset.title.toLowerCase().includes(q);});};
  m.querySelectorAll('.lxa-pick-foot [data-act]').forEach(b=>b.onclick=()=>{close();openUpload(b.dataset.act);});
  m.querySelectorAll('.lxa-pick-item').forEach(it=>it.onclick=()=>{
    close();setAttached({kind:it.dataset.kind,id:it.dataset.id,title:it.dataset.title});
    if(typeof openPage==='function'&&!document.querySelector('#agent.page.active'))openPage('agent');
    if(opts.thenQuiz&&!busy){send('Quiz me with 5 questions on this.');}
    else if(opts.thenExplain&&!busy){startExplain(true);}
    else{const i=$('lxaInput');if(i)i.focus();}
  });
  setTimeout(()=>{const s=m.querySelector('.lxa-pick-search');if(s)s.focus();},50);
}

/* ---------- sidebar: Gemini-style ---------- */
function navItem(container,page){return container.querySelector('.nav-item[data-page="'+page+'"]');}
function relabel(btn,text){if(!btn)return;const spans=btn.querySelectorAll(':scope > span');const last=spans[spans.length-1];if(last)last.textContent=text;}
function arrangeNav(){
  document.querySelectorAll('aside.sidebar nav').forEach(nav=>{
    const mobile=!!nav.closest('#mobileDrawer');
    const sections=[...nav.querySelectorAll(':scope > .nav-section')];
    const first=sections.find(s=>!s.querySelector('.nav-label')&&s.tagName!=='DETAILS');
    const learn=sections.find(s=>{const l=s.querySelector('.nav-label');return l&&l.textContent.trim()==='Learn';});
    const prog=sections.find(s=>{const l=s.querySelector('.nav-label');return l&&l.textContent.trim()==='Progress';});
    const more=nav.querySelector('details.nav-more');
    if(!first||!learn||!prog||!more)return;
    // New chat (opens the agent home)
    if(!nav.querySelector('.lxa-newchat')){
      const b=document.createElement('button');b.type='button';b.className='nav-item lxa-newchat';b.dataset.page='agent';
      b.innerHTML='<span class="nav-icon" data-icon="plus" data-size="18" aria-hidden="true"></span><span>New chat</span>';
      b.addEventListener('click',()=>{window.lucidAgentNewChat();if(mobile&&typeof toggleMobileDrawer==='function')toggleMobileDrawer();});
      first.insertBefore(b,first.firstChild);
    }
    // Lucid Agent: always one tap back to the current conversation (keeps the thread; New chat starts fresh).
    if(!nav.querySelector('.lxa-agentnav')){
      const a=document.createElement('button');a.type='button';a.className='nav-item lxa-agentnav';a.dataset.page='agent';
      a.innerHTML='<span class="nav-icon" data-icon="spark" data-size="18" aria-hidden="true"></span><span>Lucid Agent</span>';
      a.addEventListener('click',()=>{if(typeof openPage==='function')openPage('agent');if(mobile&&typeof toggleMobileDrawer==='function')toggleMobileDrawer();});
      const nc=nav.querySelector('.lxa-newchat');if(nc)nc.insertAdjacentElement('afterend',a);else first.insertBefore(a,first.firstChild);
    }
    { const nc=nav.querySelector('.lxa-newchat');if(nc&&nc.dataset.page){delete nc.dataset.page;nc.classList.remove('active');} }
    { const pa=document.querySelector('.page.active');const a=nav.querySelector('.lxa-agentnav');if(a)a.classList.toggle('active',!!pa&&pa.id==='agent'); }
    const label=learn.querySelector('.nav-label');
    ['rooms','library','catalogues','reader','video'].forEach(p=>{const it=navItem(nav,p);if(it)learn.appendChild(it);});
    relabel(navItem(nav,'library'),'Resources');
    const pr=navItem(nav,'practice');if(pr)pr.classList.add('lxa-nav-hidden');
    // AI Guide does the same job as the Lucid Agent: hide it (node kept so scripts keep working); its routes open the agent.
    const ag=navItem(nav,'aiGuide');if(ag)ag.classList.add('lxa-nav-hidden');
    if(label&&learn.firstChild!==label)learn.insertBefore(label,learn.firstChild);
    ['analytics','leaderboard'].forEach(p=>{const it=navItem(nav,p);if(it)prog.appendChild(it);});
    // Explain it back now lives in the Lucid Agent chat (chip), not in More.
    nav.querySelectorAll('.lxa-explain').forEach(x=>x.remove());
    const goals=navItem(nav,'goals');if(goals){const sum=more.querySelector('summary');sum.insertAdjacentElement('afterend',goals);}
    // Recent chats
    if(!nav.querySelector('.lxa-recent')){const r=document.createElement('div');r.className='nav-section lxa-recent';r.innerHTML='<div class="nav-label">Recent chats</div><div class="lxa-recent-list"></div>';more.insertAdjacentElement('afterend',r);}
  });
  deco(document);renderRecent();
}
function renderRecent(){
  document.querySelectorAll('.lxa-recent').forEach(sec=>{
    const mobile=!!sec.closest('#mobileDrawer');
    const list=sec.querySelector('.lxa-recent-list');const items=chats.filter(c=>c.messages&&c.messages.length).slice(0,6);
    sec.hidden=!items.length;
    list.innerHTML=items.map(c=>'<button type="button" class="lxa-recent-item'+(chat&&chat.id===c.id?' active':'')+'" data-id="'+esc(c.id)+'" title="'+esc(c.title)+'">'+esc(c.title)+'</button>').join('');
    list.querySelectorAll('.lxa-recent-item').forEach(b=>b.onclick=()=>{openChat(b.dataset.id);if(mobile&&typeof toggleMobileDrawer==='function')toggleMobileDrawer();});
  });
}
function openChat(id){
  const c=chats.find(x=>x.id===id);if(!c)return;chat=c;attached=c.attached||null;
  if(typeof openPage==='function')openPage('agent');renderThread();renderAttach();renderRecent();
}
window.lucidAgentNewChat=function(){
  if(chat&&chat.messages.length)saveChats();
  chat=newChatObj();attached=null;
  if(typeof openPage==='function')openPage('agent');
  renderThread();renderAttach();renderRecent();
  setTimeout(()=>{const i=$('lxaInput');if(i)i.focus();},60);
};
window.lucidAgentAttach=function(a,opts){if(!$('agent'))ensurePage();if(!chat)chat=newChatObj();setAttached(a);if(typeof openPage==='function')openPage('agent');if(opts&&opts.quiz&&!busy)send('Quiz me with 5 questions on this.');};

/* ---------- page routing ---------- */
function hookOpenPage(){
  const op=window.openPage;if(typeof op!=='function'||op.__lxa)return;
  const w=function(pageId){
    // The separate Practice page is no longer in the menu. Without a quiz already loaded there, go to the agent.
    if(pageId==='practice'&&!window.__lxaAllowPractice&&!(typeof quizBank!=='undefined'&&quizBank.length)){
      const r=op.call(this,'agent');setTimeout(()=>{if(!attached){addBotOnce('To practise, attach a resource with **+** and ask me to **quiz you** on it. I will check every answer and save your score.');}},50);return r;
    }
    if(pageId==='aiGuide'&&$('agent')){
      const from=document.querySelector('.page.active'),S=st();let ctx=null;
      if(from&&from.id==='video'&&S.currentVideoContext&&S.currentVideoContext.resource_id)ctx={kind:'video',id:S.currentVideoContext.resource_id,title:S.currentVideoContext.title||'This video'};
      else if(S.currentResourceId){const r=books().find(x=>(x.resourceId||x.id)===S.currentResourceId);if(r&&(r.type==='pdf'||r.type==='video'))ctx={kind:r.type,id:r.resourceId||r.id,title:r.name};}
      const r=op.call(this,'agent');
      if(ctx&&(!attached||attached.id!==ctx.id)){if(!chat)chat=newChatObj();setAttached(ctx);}
      return r;
    }
    if(pageId!=='practice')window.__lxaAllowPractice=false;
    const r=op.apply(this,arguments);
    if(pageId==='agent'){renderHero();setTimeout(()=>{const i=$('lxaInput');if(i&&window.innerWidth>700)i.focus();},60);}
    return r;
  };
  w.__lxa=true;window.openPage=w;
}
let hinted=false;
function addBotOnce(text){if(hinted)return;hinted=true;if(!chat)chat=newChatObj();addBot(text,{silent:true});}
function hookVideoQuiz(){
  const orig=window.generateVideoQuiz;if(typeof orig!=='function'||orig.__lxa)return;
  const w=function(){
    const v=st().currentVideoContext;
    if(!v||!v.resource_id||!$('agent'))return orig.apply(this,arguments);
    window.lucidAgentNewChat();window.lucidAgentAttach({kind:'video',id:v.resource_id,title:v.title||'This video'},{quiz:true});
  };
  w.__lxa=true;window.generateVideoQuiz=w;
}
function hookAuth(){
  const up=window.updateLucidAuthUI;if(typeof up!=='function'||up.__lxa)return;
  const w=async function(session){const prevUid=uid();const r=await up.apply(this,arguments);
    if(uid()!==prevUid){loadChats();chat=newChatObj();attached=null;renderThread();renderAttach();renderRecent();}
    renderHero();return r;};
  w.__lxa=true;window.updateLucidAuthUI=w;
}

/* ---------- init ---------- */
function init(){
  ensurePage();if(!$('agent'))return;
  loadChats();chat=newChatObj();renderThread();renderAttach();
  hookOpenPage();hookVideoQuiz();hookAuth();
  arrangeNav();setTimeout(arrangeNav,1200);
  // Make the agent the landing page (unless the learner has already moved to another page).
  const active=document.querySelector('.page.active');
  if(!active||active.id==='home'){if(typeof openPage==='function')openPage('agent');}
  // Greeting follows the learner state as it loads.
  const rs=window.refreshLucidLearnerState;
  if(typeof rs==='function'&&!rs.__lxaHello){const w=function(){const p=rs.apply(this,arguments);Promise.resolve(p).then(()=>renderHero());return p;};w.__lxaHello=true;
    for(const k in rs)if(Object.prototype.hasOwnProperty.call(rs,k))w[k]=rs[k];window.refreshLucidLearnerState=w;}
}
window.__lucidAgentInit=init;
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
