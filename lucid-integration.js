/* Lucid: Supabase Auth + server-side AI routing. No provider API keys belong in this file. */
const LUCID_SUPABASE_URL = 'https://hnrxozghykcmfoozbeii.supabase.co';
const LUCID_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_iJ_-Do2rNTaJf1bDL2y2DQ_7rEH4juU';
const lucidSupabase = window.supabase.createClient(LUCID_SUPABASE_URL, LUCID_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
let lucidSession = null;
let lucidAuthMode = 'signin';
function lucidAuthMessage(message, type) { const el=document.getElementById('authMessage'); if(!el)return; el.textContent=message||''; el.className='auth-message'+(type?' '+type:''); }
window.toggleAuthMode = function(){ lucidAuthMode=lucidAuthMode==='signin'?'signup':'signin'; const signup=lucidAuthMode==='signup'; document.getElementById('authTitle').textContent=signup?'Create your account.':'Welcome back.'; document.getElementById('authDescription').textContent=signup?'Create a secure account to start learning with Lucid.':'Sign in to securely access your learning workspace and AI agents.'; document.getElementById('authSubmit').textContent=signup?'Create account':'Sign in'; document.getElementById('authModeSwitch').textContent=signup?'Already have an account? Sign in':'New to Lucid? Create an account'; document.getElementById('authPassword').autocomplete=signup?'new-password':'current-password'; lucidAuthMessage(''); };
window.updateLucidAuthUI = async function(session){
  lucidSession=session||null;
  const gate=document.getElementById('authGate'); if(gate)gate.style.display=lucidSession?'none':'flex';
  const out=document.getElementById('signOutButton'); if(out)out.style.display=lucidSession?'':'none';
  const status=document.getElementById('aiConnectionStatus'); if(status)status.textContent=lucidSession?'Authenticated · AI requests are routed through Supabase.':'Sign in to activate AI services.';
  if(lucidSession&&lucidSession.user){try{await window.loadLucidProfile();}catch(error){console.warn('Could not load learner profile:',error.message);}try{await window.loadLucidCatalogues();}catch(error){console.warn('Could not load catalogues:',error.message);}try{await window.loadLucidVideoLibrary();}catch(error){console.warn('Could not load video library:',error.message);}try{await window.loadLucidPracticeCards();}catch(error){console.warn('Could not load due practice cards:',error.message);}try{await window.loadLucidSavedQuizzes();}catch(error){console.warn('Could not load saved quizzes:',error.message);}try{await window.loadLucidGoals();}catch(error){console.warn('Could not load goals:',error.message);}try{await window.loadLucidAchievements();}catch(error){console.warn('Could not load achievements:',error.message);}try{await window.loadLucidLearningProfile();}catch(error){console.warn('Could not load learning evidence:',error.message);}try{await window.loadLucidLeaderboard();}catch(error){console.warn('Could not load leaderboard:',error.message);}try{await window.loadLucidDashboardMetrics();}catch(error){console.warn('Could not load dashboard metrics:',error.message);}}
};
window.handleAuthSubmit = async function(event){ event.preventDefault(); const email=document.getElementById('authEmail').value.trim(); const password=document.getElementById('authPassword').value; const button=document.getElementById('authSubmit'); button.disabled=true; button.textContent=lucidAuthMode==='signup'?'Creating account…':'Signing in…'; lucidAuthMessage(''); try { if(lucidAuthMode==='signup'){ const {data,error}=await lucidSupabase.auth.signUp({email,password,options:{emailRedirectTo:window.location.origin+window.location.pathname}}); if(error)throw error; if(data.session){window.updateLucidAuthUI(data.session);lucidAuthMessage('Account created. You are signed in.','success');}else{lucidAuthMessage('Account created. Check your email to confirm it, then return here and sign in.','success');} } else { const {data,error}=await lucidSupabase.auth.signInWithPassword({email,password}); if(error)throw error; window.updateLucidAuthUI(data.session); if(typeof showToast==='function')showToast('Signed in securely.','✓'); } } catch(error){lucidAuthMessage(error?.message||'Authentication failed. Please try again.','error');} finally {button.disabled=false;button.textContent=lucidAuthMode==='signup'?'Create account':'Sign in';} };
window.signOutLucid = async function(){const {error}=await lucidSupabase.auth.signOut();if(error){showToast('Sign out failed: '+error.message,'⚠');return;}window.updateLucidAuthUI(null);showToast('You have signed out.','✓');};
window.invokeLucidFunction = async function(name,body){
  let {data:{session},error:sessionError}=await lucidSupabase.auth.getSession();
  if(sessionError)throw new Error('Could not read your sign-in session: '+sessionError.message);
  const needsRefresh=!session?.access_token||!session.expires_at||session.expires_at*1000<Date.now()+30000;
  if(needsRefresh){
    const refreshed=await lucidSupabase.auth.refreshSession();
    if(refreshed.error||!refreshed.data?.session?.access_token)throw new Error('Your sign-in session expired. Please sign in again.');
    session=refreshed.data.session;lucidSession=session;
    if(window.updateLucidAuthUI)await window.updateLucidAuthUI(session);
  }
  async function send(accessToken){
    const response=await fetch(LUCID_SUPABASE_URL+'/functions/v1/'+encodeURIComponent(name),{
      method:'POST',headers:{'Authorization':'Bearer '+accessToken,'apikey':LUCID_SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},
      body:JSON.stringify(body||{})
    });
    const raw=await response.text();let payload={};try{payload=raw?JSON.parse(raw):{};}catch(_){payload={error:raw||'The server returned an unreadable response.'};}
    return {response,payload,raw};
  }
  let result=await send(session.access_token);
  if(result.response.status===401){
    const refreshed=await lucidSupabase.auth.refreshSession();
    if(!refreshed.error&&refreshed.data?.session?.access_token){
      session=refreshed.data.session;lucidSession=session;
      if(window.updateLucidAuthUI)await window.updateLucidAuthUI(session);
      result=await send(session.access_token);
    }
  }
  if(!result.response.ok){if(result.response.status===429)throw new Error(result.payload.error||'AI provider quota reached. Configured fallback providers could not complete this request.');throw new Error('HTTP '+result.response.status+' · '+(result.payload.error||result.payload.message||result.payload.msg||result.raw||'Edge Function request failed'));}
  if(result.payload?.error)throw new Error(result.payload.error);
  return result.payload;
};
window.callAIGuide = async function(prompt,style){
  if(typeof state!=='undefined'&&state.currentVideoContext&&!String(state.currentVideoContext.transcript||'').trim())return 'Lucid could not retrieve public captions for this video. Try a video with captions enabled; Lucid will use its transcript automatically when available.';
  try{
    const data=await window.invokeLucidFunction('ai-guide',{
      question:prompt,
      style:style||'',
      resource_id:typeof state!=='undefined'&&state.currentVideoContext?null:(typeof state!=='undefined'?state.currentResourceId:null),
      video_context:typeof state!=='undefined'&&state.currentVideoContext?{title:state.currentVideoContext.title,transcript:state.currentVideoContext.transcript}:null,
      current_page:typeof state!=='undefined'?Number(state.currentResourcePage)||1:1
    });
    return data.text||'The AI Guide returned an empty response.';
  }catch(error){return 'AI Guide error: '+(error&&error.message||'Unknown error');}
};
window.callLearningEngine = async function(action,request,context){return await window.invokeLucidFunction('ai-learning',{action,request,context:context||{}});};
// Local-first source-grounded quiz generation. Gemini is used by the caller only if Ollama is unavailable or returns invalid JSON.
window.callLucidLocalQuiz = async function(request,context){
  const {data:{session},error}=await lucidSupabase.auth.getSession();
  if(error||!session?.access_token)throw new Error('Sign in again to use local quiz generation.');
  const sourceText=String(context?.page_content||'').slice(0,3600);
  if(!sourceText.trim())throw new Error('No extracted source text was supplied to Ollama.');
  const healthResponse=await fetch('http://127.0.0.1:3210/health',{signal:AbortSignal.timeout(4000)});
  const health=await healthResponse.json().catch(()=>({}));
  if(!healthResponse.ok||!health.ollama)throw new Error(health.error||'Ollama is not reachable on this PC.');
  if(health.model_installed===false)throw new Error('Configured local model "'+health.configured_model+'" is not installed. Installed: '+(health.installed_models||[]).join(', ')+'. Run ollama pull '+health.configured_model+'.');
  const count=Math.max(1,Math.min(5,Number(context?.question_count)||3));
  const prompt=[
    'You are Lucid, an exam-question writer.',
    'Use only the supplied source excerpt. Never add outside facts.',
    'Output exactly '+count+' distinct MCQs. Every question must have exactly four short options.',
    'Each object must contain prompt, type="mcq", options, answer_index (integer 0 to 3), explanation and concept_key.',
    'Use concise wording. Keep the full JSON compact. Do not include markdown, headings or commentary.',
    'Difficulty: '+String(context?.difficulty||'Balanced')+'. Focus: '+String(request||'Test understanding and application.'),
    'Return this exact JSON shape: {"questions":[{"prompt":"...","type":"mcq","options":["...","...","...","..."],"answer_index":0,"explanation":"...","concept_key":"..."}]}',
    'SOURCE: '+String((context?.source_titles||[]).join(', ')).slice(0,180),
    'SOURCE EXCERPT:\n'+sourceText
  ].join('\n\n');
  const response=await fetch('http://127.0.0.1:3210/chat',{method:'POST',headers:{'Authorization':'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({prompt}),signal:AbortSignal.timeout(125000)});
  const raw=await response.text();let payload={};try{payload=raw?JSON.parse(raw):{};}catch(_){payload={error:raw};}
  if(!response.ok||!payload.text)throw new Error(payload.error||('Ollama bridge returned HTTP '+response.status));
  const cleaned=String(payload.text).trim().replace(/^\x60\x60\x60(?:json)?/i,'').replace(/\x60\x60\x60$/,'').trim();
  let parsed;try{parsed=JSON.parse(cleaned);}catch(_){const first=cleaned.indexOf('{'),last=cleaned.lastIndexOf('}');if(first<0||last<=first)throw new Error('Ollama model "'+(payload.model||health.configured_model)+'" returned invalid JSON.');parsed=JSON.parse(cleaned.slice(first,last+1));}
  const questions=Array.isArray(parsed.questions)?parsed.questions:[];
  if(questions.length!==count)throw new Error('Ollama model "'+(payload.model||health.configured_model)+'" returned '+questions.length+' of '+count+' requested questions. The local model may be too small for this output size.');
  for(const q of questions){if(!q||!String(q.prompt||'').trim()||!Array.isArray(q.options)||q.options.length!==4||!Number.isInteger(Number(q.answer_index))||Number(q.answer_index)<0||Number(q.answer_index)>3||q.options.some(x=>!String(x||'').trim()))throw new Error('Ollama returned an incomplete MCQ structure. JSON mode was enabled; try a smaller local model or use Gemini fallback.');}
  return {questions,model:payload.model||health.configured_model||'ollama-local',provider:'ollama'};
};

window.formatLearningResult = function(result){if(!result)return 'No learning result was returned.';if(result.feedback)return 'Score: '+(result.score??'—')+'\nCoverage: '+(result.coverage??'—')+'\nAccuracy: '+(result.accuracy??'—')+'\nClarity: '+(result.clarity??'—')+'\nFeedback: '+result.feedback+(result.missing?.length?'\nReview: '+result.missing.join(', '):'');if(result.questions?.length)return result.questions.map((q,i)=>(i+1)+'. '+q.prompt+'\n'+(q.options||[]).map((o,j)=>String.fromCharCode(65+j)+'. '+o).join('\n')+'\nAnswer: '+(q.options?.[q.answer_index]||'Not provided')+'\n'+(q.explanation||'')).join('\n\n');if(result.cards?.length)return result.cards.map((c,i)=>(i+1)+'. '+c.front+'\n'+c.back).join('\n\n');return result.lesson||result.text||JSON.stringify(result,null,2);};
// Local-first Home/Progress Agent. Supabase prepares authenticated learner context;
// the browser sends that context only to the loopback bridge. Cloud agent remains fallback.
window.invokeLucidAgentLocalFirst = async function(body){
  const payload=body||{};
  const localEligible=payload.action==='home_chat'||(payload.action==='chat'&&!payload.resource_id);
  if(!localEligible)return await window.invokeLucidFunction('lucid-agent',payload);
  try{
    const prepared=await window.invokeLucidFunction('lucid-agent-context',payload);
    if(!prepared||!prepared.prompt)throw new Error('Supabase did not return learner context.');
    // Progress summaries are rendered from authenticated database aggregates,
    // not paraphrased by a small local model that could invent or duplicate metrics.
    const progressSummaryRequest=/\\b(progress report|progress summary|my progress|how am i doing|progress so far|summari[sz]e my progress|summary of my progress)\\b/i.test(String(payload.request||''));
    if(progressSummaryRequest&&prepared.progress_report){
      return {ok:true,action:payload.action||'home_chat',text:prepared.progress_report,result:{text:prepared.progress_report},provider:'supabase-progress-snapshot',model:'deterministic'};
    }
    let {data:{session},error}=await lucidSupabase.auth.getSession();
    if(error||!session?.access_token)throw new Error('Please sign in again to use local AI.');
    const response=await fetch('http://127.0.0.1:3210/chat',{
      method:'POST',
      headers:{'Authorization':'Bearer '+session.access_token,'Content-Type':'application/json'},
      body:JSON.stringify({prompt:prepared.prompt})
    });
    const raw=await response.text();let result={};try{result=raw?JSON.parse(raw):{};}catch(_){result={error:raw};}
    if(!response.ok||!result.text)throw new Error(result.error||('Local bridge returned HTTP '+response.status));
    return {ok:true,action:payload.action||'chat',text:result.text,result:{text:result.text},model:result.model||'llama3.2:1b',provider:'ollama'};
  }catch(localError){
    console.warn('Lucid local AI unavailable; using cloud fallback:',localError?.message||localError);
    const cloud=await window.invokeLucidFunction('lucid-agent',payload);
    cloud.provider='cloud-fallback';
    cloud.localFallbackReason=String(localError?.message||localError).slice(0,240);
    return cloud;
  }
};
window.callLucidAgent = async function(prompt){
  if(typeof state!=='undefined'&&state.currentVideoContext){if(!String(state.currentVideoContext.transcript||'').trim())return 'Lucid could not retrieve public captions for this video. Try a video with captions enabled; Lucid will use its transcript automatically when available.';return await window.callAIGuide(prompt,state.coachMode||'Gentle');}
  const progressIntent=/\b(my name|what'?s my name|who am i|progress|analyse|analyze|weak|strong|mastery|accuracy|quiz|performance|study|pages|focus|completion|learning|improve|insight)\b/i.test(String(prompt||''));
  const payload={action:progressIntent?'home_chat':'chat',request:prompt,preferred_name:typeof state!=='undefined'?String(state.preferences?.name||'').trim():null,...(progressIntent?{}:{resource_id:typeof state!=='undefined'?state.currentResourceId:null})};
  const data=await window.invokeLucidAgentLocalFirst(payload);
  return data.text||data.result&&data.result.text||(typeof data.result==='string'?data.result:JSON.stringify(data.result||data,null,2));
};
// Source-first practice: every generated activity must start with an explicit learner-selected source.
window.openLucidPracticeSourcePicker = function(){
  const resources=(state.uploadedBooks||[]).filter(r=>r.type==='pdf'&&r.status!=='processing'&&r.status!=='failed');
  if(!resources.length){showToast('Add a text-readable PDF to your Library before generating practice.','⚠');return Promise.resolve(null);}
  const catalogues=state.catalogues||[];
  return new Promise(resolve=>{
    const modal=document.createElement('div');modal.id='lucidPracticeSourcePicker';modal.className='modal-backdrop open';
    modal.innerHTML='<div class="modal"><div class="modal-header"><h2>Choose learning sources</h2><button class="close-button" type="button" id="practiceSourceClose">×</button></div><div class="form-stack"><p class="muted small-text">Select one or more processed resources, or choose a catalogue. AI will use only text extracted from the selected resources.</p><label class="form-label">Use an entire catalogue<select id="practiceCatalogue"><option value="">Choose catalogue (optional)</option></select></label><div class="kicker">PDF resources</div><div id="practiceSourceList" style="display:grid;gap:8px;max-height:260px;overflow:auto;"></div><div style="display:flex;gap:8px;"><button class="secondary-button full-width" type="button" id="practiceSourceCancel">Cancel</button><button class="primary-button full-width" type="button" id="practiceSourceContinue">Use selected sources →</button></div><p class="muted small-text" id="practiceSourceStatus" aria-live="polite"></p></div></div>';
    document.body.appendChild(modal);
    const select=modal.querySelector('#practiceCatalogue'),list=modal.querySelector('#practiceSourceList');
    catalogues.forEach(cat=>select.add(new Option(cat.title,cat.id)));
    resources.forEach(resource=>{
      const label=document.createElement('label');label.style.cssText='display:flex;gap:10px;align-items:flex-start;padding:9px;border:1px solid var(--line);border-radius:10px;cursor:pointer;';
      const check=document.createElement('input');check.type='checkbox';check.value=resource.resourceId||resource.id;check.className='practice-source-check';check.style.marginTop='3px';
      const text=document.createElement('span');text.textContent=resource.name+' · '+(resource.type==='video'?'video transcript':((Number(resource.pages)||'—')+' pages'));
      label.append(check,text);list.appendChild(label);
    });
    select.addEventListener('change',()=>{
      const catId=select.value;
      list.querySelectorAll('.practice-source-check').forEach(check=>{
        const resource=resources.find(r=>(r.resourceId||r.id)===check.value);
        check.checked=!!catId&&(resource.catalogueIds||[]).includes(catId);
      });
    });
    let settled=false;
    const finish=value=>{if(settled)return;settled=true;modal.remove();resolve(value);};
    modal.querySelector('#practiceSourceClose').onclick=()=>finish(null);
    modal.querySelector('#practiceSourceCancel').onclick=()=>finish(null);
    modal.addEventListener('click',e=>{if(e.target===modal)finish(null);});
    modal.querySelector('#practiceSourceContinue').onclick=()=>{
      const ids=Array.from(list.querySelectorAll('.practice-source-check:checked')).map(x=>x.value);
      if(!ids.length){modal.querySelector('#practiceSourceStatus').textContent='Select at least one PDF or choose a catalogue containing PDFs.';return;}
      finish({resourceIds:ids,catalogueId:select.value||null,resources:resources.filter(r=>ids.includes(r.resourceId||r.id))});
    };
  });
};
window.collectLucidPracticeContext = async function(selection){
  if(!selection?.resourceIds?.length)throw new Error('Choose at least one source.');
  const sources=[];
  for(const id of selection.resourceIds){
    const resource=(state.uploadedBooks||[]).find(r=>(r.resourceId||r.id)===id);
    if(!resource)continue;
    const pages=await window.getLucidResourcePages(id,{sampleCount:6});
    if(!pages.length)continue;
    // Random page sampling prevents large PDFs from exhausting the model context window.
    sources.push({id,title:resource.name,pages:pages.map(p=>({page_number:p.page_number,text_content:String(p.text_content||'').slice(0,1100)}))});
  }
  const pageContent=sources.map(source=>'SOURCE: '+source.title+'\n'+source.pages.map(page=>'PAGE '+page.page_number+':\n'+page.text_content).join('\n\n')).join('\n\n---\n\n').slice(0,12000);
  if(!pageContent.trim())throw new Error('The selected PDFs have no extracted text. Reprocess the PDFs or run OCR before generating practice.');
  return {source_resource_ids:sources.map(x=>x.id),source_titles:sources.map(x=>x.title),catalogue_id:selection.catalogueId||null,page_content:pageContent,sources};
};
window.generateAIQuiz = async function(options={}){
  let selection=null;
  if(options.sameSource){
    selection=window.currentQuizSelection||null;
    if(!selection){
      const ids=Array.from(new Set(window.currentQuizSourceIds||[window.currentQuizSourceId].filter(Boolean)));
      const resources=ids.map(id=>(state.uploadedBooks||[]).find(r=>(r.resourceId||r.id)===id)).filter(Boolean);
      if(resources.length)selection={resourceIds:resources.map(r=>r.resourceId||r.id),catalogueId:window.currentQuizCatalogueId||null,resources};
    }
  }
  if(!selection){selection=await window.openLucidPracticeSourcePicker();if(!selection)return;}
  const previous=window.currentQuizSettings||{};
  const modal=document.createElement('div');modal.id='lucidQuizSettings';modal.className='modal-backdrop open';
  modal.innerHTML='<div class="modal"><div class="modal-header"><h2>Configure your source-based quiz</h2><button class="close-button" type="button" id="quizSettingsClose">×</button></div><div class="form-stack"><p class="muted small-text" id="quizSelectedSources"></p><div class="form-row"><label class="form-label">Question count<select id="lucidQuizCount"><option>5</option><option>10</option></select></label><label class="form-label">Difficulty<select id="lucidQuizDifficulty"><option>Balanced</option><option>Easy</option><option>Moderate</option><option>Hard</option><option>Exam level</option></select></label></div><label class="form-label">Focus instructions<textarea id="lucidQuizInstructions" placeholder="e.g. Focus on definitions, comparisons, applications or exam-style problems"></textarea></label><button class="primary-button full-width" id="lucidBuildQuiz">Generate quiz →</button><p class="muted small-text" id="lucidQuizStatus" aria-live="polite"></p></div></div>';
  document.body.appendChild(modal);
  modal.querySelector('#quizSelectedSources').textContent='Sources: '+selection.resources.map(x=>x.name).join(', ');
  modal.querySelector('#lucidQuizCount').value=String(previous.count||5);
  modal.querySelector('#lucidQuizDifficulty').value=previous.difficulty||'Balanced';
  modal.querySelector('#lucidQuizInstructions').value=previous.instructions||'';
  const close=()=>modal.remove();modal.querySelector('#quizSettingsClose').onclick=close;modal.addEventListener('click',e=>{if(e.target===modal)close();});
  modal.querySelector('#lucidBuildQuiz').onclick=async()=>{
    const btn=modal.querySelector('#lucidBuildQuiz'),status=modal.querySelector('#lucidQuizStatus');btn.disabled=true;btn.textContent='Preparing source material…';
    try{
      const context=await window.collectLucidPracticeContext(selection);
      const count=Math.max(1,Math.min(10,Number(modal.querySelector('#lucidQuizCount').value)||5));
      const difficulty=modal.querySelector('#lucidQuizDifficulty').value,instructions=modal.querySelector('#lucidQuizInstructions').value.trim();
      const fullSource=String(context.page_content||'');if(!fullSource.trim())throw new Error('No extracted source text was found.');
      const totalBatches=Math.ceil(count/5),generatedQuestions=[];let localBatchCount=0,geminiBatchCount=0;const localErrors=[];
      for(let batchIndex=0;batchIndex<totalBatches;batchIndex++){
        const batchCount=Math.min(5,count-generatedQuestions.length),segmentSize=Math.ceil(fullSource.length/totalBatches),segmentStart=batchIndex*segmentSize;
        const excerpt=fullSource.slice(segmentStart,Math.min(fullSource.length,segmentStart+segmentSize)).slice(0,3600);
        const batchContext={source_resource_ids:context.source_resource_ids,source_titles:context.source_titles,catalogue_id:context.catalogue_id,page_content:excerpt,question_count:batchCount,difficulty,question_format:'mcq'};
        const request='Generate batch '+(batchIndex+1)+' of '+totalBatches+'. Create exactly '+batchCount+' distinct MCQs using only this excerpt. '+(instructions||'Test conceptual understanding, comparisons and application.')+' Avoid repeating concepts/questions from previous batches.';
        status.textContent='Trying local Ollama for batch '+(batchIndex+1)+' of '+totalBatches+'…';
        let batchQuestions;
        try{const localResult=await window.callLucidLocalQuiz(request,batchContext);batchQuestions=localResult.questions;localBatchCount++;}
        catch(localError){localErrors.push(localError?.message||String(localError));console.warn('Local Ollama quiz generation failed; falling back to Gemini:',localError);geminiBatchCount++;status.textContent='Local Ollama failed ('+(localError?.message||'unknown local error')+'). Gemini is generating this batch…';const cloud=await window.callLearningEngine('quiz',request,batchContext);batchQuestions=cloud.result?.questions||cloud.questions||[];}
        const valid=(batchQuestions||[]).filter(q=>q?.prompt&&Array.isArray(q.options)&&q.options.length===4&&Number.isInteger(Number(q.answer_index))&&Number(q.answer_index)>=0&&Number(q.answer_index)<=3&&q.options.every(o=>String(o||'').trim())).map(q=>({q:String(q.prompt),opts:q.options.map(String),ans:Number(q.answer_index),explanation:String(q.explanation||''),type:'mcq',conceptKey:String(q.concept_key||'').trim()}));
        if(valid.length!==batchCount)throw new Error('Batch '+(batchIndex+1)+' returned '+valid.length+' valid questions; expected '+batchCount+'. No incomplete quiz was saved.');
        generatedQuestions.push(...valid);
      }
      const questions=generatedQuestions;if(questions.length!==count)throw new Error('Generation returned '+questions.length+' of '+count+' questions.');
      const quizId=await window.saveLucidQuiz({resourceId:context.source_resource_ids.length===1?context.source_resource_ids[0]:null,resourceIds:context.source_resource_ids,catalogueId:context.catalogue_id,sourceTitle:context.source_titles.join(', '),format:'mcq',difficulty,coverage:'sampled_source_batches',instructions,questions:questions.map(q=>({prompt:q.q,options:q.opts,answer_index:q.ans,explanation:q.explanation,type:q.type,concept_key:q.conceptKey}))});
      if(!quizId)throw new Error('The quiz was generated but could not be saved. Please sign in again and retry.');
      window.currentQuizSelection=selection;window.currentQuizSettings={count,difficulty,instructions};
      const report=document.getElementById('quizReportCard');if(report){report.hidden=true;report.innerHTML='';}
      window.currentQuizPersistenceError=null;quizBank.length=0;quizBank.push(...questions);currentQuizIdx=0;state.quizCorrect=0;state.quizTotal=0;
      window.currentQuizAttemptId=null;window.currentQuizAttemptKey=null;window.currentQuizSubmitted=false;window.currentQuizAnswers={};window.currentGeneratedQuizId=quizId;window.currentQuizSourceId=context.source_resource_ids[0]||null;window.currentQuizSourceIds=context.source_resource_ids;window.currentQuizCatalogueId=context.catalogue_id;
      const label=document.getElementById('quizSourceLabel');if(label)label.textContent='Sources: '+context.source_titles.join(', ');const diff=document.getElementById('quizDifficultyTag');if(diff)diff.textContent='Difficulty: '+difficulty;
      loadQuiz(0);close();openPage('practice');const providerLabel=geminiBatchCount===0?'local Ollama':localBatchCount===0?'Gemini cloud':'Ollama + Gemini fallback';showToast(questions.length+' questions generated via '+providerLabel+'.','✦');
      if(localErrors.length){const result=document.getElementById('quizResult');if(result)result.textContent='Local AI fallback reason: '+localErrors[0];}
    }catch(error){status.textContent='Generation failed: '+error.message;btn.disabled=false;btn.textContent='Try again →';}
  };
};

window.loadLucidSavedQuizzes=async function(){
  if(!lucidSession?.user)return [];
  const {data,error}=await lucidSupabase.from('quizzes').select('id,title,quiz_type,difficulty,resource_id,catalogue_id,source_context,created_at').eq('owner_id',lucidSession.user.id).order('created_at',{ascending:false}).limit(30);
  if(error)throw error;
  const quizzes=data||[];
  let host=document.getElementById('lucidSavedQuizList');
  if(!host){
    host=document.createElement('section');host.id='lucidSavedQuizList';host.className='card card-padding';host.style.marginBottom='16px';
    const practice=document.getElementById('practiceTab-quiz'),grid=practice?.querySelector('.grid.two-col');
    if(grid)practice.insertBefore(host,grid);
  }
  if(host){
    host.innerHTML='<div class="section-row" style="margin-top:0"><div><div class="kicker">Saved quiz library</div><h3>Continue a saved quiz</h3></div><span class="tag">'+quizzes.length+' available</span></div>';
    if(!quizzes.length){host.insertAdjacentHTML('beforeend','<p class="muted small-text">Generated quizzes will be saved here for later attempts.</p>');}
    quizzes.forEach(quiz=>{
      const button=document.createElement('button');button.type='button';button.className='secondary-button btn-sm';button.style.cssText='display:flex;justify-content:space-between;align-items:center;width:100%;margin-top:8px;text-align:left;';
      const title=document.createElement('span');title.textContent=quiz.title||'Practice quiz';
      const meta=document.createElement('span');meta.className='muted small-text';meta.textContent=(quiz.difficulty||'Balanced')+' · '+(quiz.source_context?.sample_data?'Sample':'Saved');
      button.append(title,meta);button.addEventListener('click',()=>window.startLucidSavedQuiz(quiz.id));host.appendChild(button);
    });
  }
  window.currentLucidSavedQuizzes=quizzes;
  return quizzes;
};
window.startLucidSavedQuiz=async function(quizId){
  if(!lucidSession?.user)throw new Error('Sign in to start a saved quiz.');
  const quiz=(window.currentLucidSavedQuizzes||[]).find(x=>x.id===quizId);
  if(!quiz)throw new Error('Saved quiz not found. Refresh the quiz library.');
  const {data,error}=await lucidSupabase.from('questions').select('id,prompt,options,answer,explanation,concept_id,question_type,order_index').eq('quiz_id',quizId).order('order_index',{ascending:true});
  if(error)throw error;
  if(!data?.length)throw new Error('This saved quiz has no questions.');
  const questions=data.map(q=>({q:q.prompt,opts:Array.isArray(q.options)?q.options:[],ans:Number(q.answer?.answer_index??q.answer?.index??0),explanation:q.explanation||'',type:q.question_type||'mcq',conceptKey:''}));
  if(questions.some(q=>q.opts.length!==4||!Number.isInteger(q.ans)||q.ans<0||q.ans>3))throw new Error('A saved question is malformed. Regenerate this quiz.');
  quizBank.length=0;quizBank.push(...questions);currentQuizIdx=0;state.quizCorrect=0;state.quizTotal=0;
  window.currentQuizAttemptId=null;window.currentQuizAttemptKey=null;window.currentQuizSubmitted=false;window.currentQuizAnswers={};window.currentGeneratedQuizId=quiz.id;
  window.currentGeneratedQuestionIds=data.map(q=>q.id);window.currentGeneratedConceptIds=data.map(q=>q.concept_id||null);
  window.currentQuizSourceId=quiz.resource_id||null;
  window.currentQuizSourceIds=quiz.source_context?.source_resource_ids||[quiz.resource_id].filter(Boolean);
  window.currentQuizCatalogueId=quiz.catalogue_id||null;
  const label=document.getElementById('quizSourceLabel');if(label)label.textContent='Saved source: '+(quiz.source_context?.source_title||quiz.title);
  const diff=document.getElementById('quizDifficultyTag');if(diff)diff.textContent='Difficulty: '+(quiz.difficulty||'Balanced');
  const report=document.getElementById('quizReportCard');if(report){report.hidden=true;report.innerHTML='';}
  loadQuiz(0);openPage('practice');showToast('Saved quiz loaded. Your attempt will be recorded when completed.','✓');
};
window.loadLucidPracticeCards=async function(){
  if(!lucidSession?.user)return [];
  const {data,error}=await lucidSupabase.from('practice_cards').select('id,front,back,resource_id,catalogue_id,due_at,stability,repetitions').eq('user_id',lucidSession.user.id).order('due_at',{ascending:true}).limit(200);
  if(error)throw error;
  const now=Date.now(),due=(data||[]).filter(x=>!x.due_at||new Date(x.due_at).getTime()<=now);
  state.flashcardRecords=due;state.flashcards=due.map(x=>({id:x.id,q:x.front,a:x.back,repetitions:x.repetitions,stability:x.stability}));state.flashcardIndex=0;
  const front=document.getElementById('flashFront'),back=document.getElementById('flashBack'),progress=document.getElementById('cardProgress');
  if(!due.length){if(front)front.textContent='No cards due right now. Generate cards from your learning sources or return when a card is due.';if(back)back.textContent='The answer will appear here.';if(progress)progress.textContent='No cards due';}
  else{if(front)front.textContent=state.flashcards[0].q;if(back)back.textContent=state.flashcards[0].a;if(progress)progress.textContent='Card 1 of '+due.length+' due · Click to flip';}
  document.getElementById('flashcard')?.classList.remove('flipped');
  return due;
};
window.generateFlashcards = async function(){
  const selection=await window.openLucidPracticeSourcePicker();if(!selection)return;
  showToast('Preparing flashcards from selected PDFs…','✦');
  try{
    const context=await window.collectLucidPracticeContext(selection);
    const data=await window.callLearningEngine('flashcards','Create concise active-recall flashcards from the supplied sources only. Avoid duplicate cards. Return clear fronts and accurate backs.',{...context,card_count:15});
    const cards=(data.result?.cards||[]).filter(x=>x.front&&x.back);
    if(!cards.length)throw new Error('No valid flashcards were returned.');
    const now=new Date().toISOString();
    const rows=cards.map(x=>({user_id:lucidSession.user.id,resource_id:context.source_resource_ids.length===1?context.source_resource_ids[0]:null,catalogue_id:context.catalogue_id,front:String(x.front).slice(0,2000),back:String(x.back).slice(0,5000),concept_key:x.concept_key|| (context.source_resource_ids.length>1?'source_set:'+context.source_resource_ids.join(','):null),due_at:now,stability:1,repetitions:0,updated_at:now}));
    const saved=await lucidSupabase.from('practice_cards').insert(rows).select('id,front,back,resource_id,catalogue_id,due_at,stability,repetitions');
    if(saved.error)throw saved.error;
    state.flashcardRecords=saved.data||[];state.flashcards=state.flashcardRecords.map(x=>({id:x.id,q:x.front,a:x.back,repetitions:x.repetitions,stability:x.stability}));state.flashcardIndex=0;
    document.getElementById('flashFront').textContent=state.flashcards[0].q;document.getElementById('flashBack').textContent=state.flashcards[0].a;document.getElementById('cardProgress').textContent='Card 1 of '+state.flashcards.length+' · Click to flip';
    document.getElementById('flashcard').classList.remove('flipped');showToast(state.flashcards.length+' flashcards generated and saved.','✦');
  }catch(error){showToast('Flashcard generation failed: '+error.message,'⚠');}
};
window.rateCard = async function(rating){
  const card=state.flashcards?.[state.flashcardIndex];if(!card){showToast('No flashcards are due. Generate cards from a source first.','⚠');return;}
  try{
    const days=rating==='hard'?0.25:rating==='okay'?1:4,repetitions=(Number(card.repetitions)||0)+(rating==='hard'?0:1),stability=Math.max(1,Number(card.stability)||1)*(rating==='hard'?1.1:rating==='okay'?1.6:2.4),dueAt=new Date(Date.now()+days*86400000).toISOString();
    const {error}=await lucidSupabase.from('practice_cards').update({repetitions,stability,due_at:dueAt,updated_at:new Date().toISOString()}).eq('id',card.id).eq('user_id',lucidSession.user.id);
    if(error)throw error;
    if(rating==='easy'){state.xp+=5;updateXP();}
    showToast('Card scheduled for review in '+(days<1?'6 hours':days+' days')+'.','✓');
    state.flashcards.splice(state.flashcardIndex,1);state.flashcardRecords=state.flashcardRecords.filter(x=>x.id!==card.id);state.flashcardIndex=0;
    const next=state.flashcards[0],front=document.getElementById('flashFront'),back=document.getElementById('flashBack'),progress=document.getElementById('cardProgress');
    document.getElementById('flashcard')?.classList.remove('flipped');
    if(next){front.textContent=next.q;back.textContent=next.a;progress.textContent='Next due card · '+state.flashcards.length+' remaining';}
    else{front.textContent='No more cards due right now.';back.textContent='You have completed today’s due review.';progress.textContent='Review complete';}
  }catch(error){showToast('Could not save card rating: '+error.message,'⚠');}
};
window.newOralQuestion = async function(){
  const selection=await window.openLucidPracticeSourcePicker();if(!selection)return;
  const el=document.getElementById('oralQuestion');el.textContent='Generating a question from your sources…';
  try{
    const context=await window.collectLucidPracticeContext(selection);
    const data=await window.callLearningEngine('teach','Generate one challenging but fair open-ended oral-recall question from the supplied source material. Put the question in checkpoints[0].question. Do not use outside facts.',context);
    const question=data.result?.checkpoints?.[0]?.question;
    if(!question)throw new Error('No source-grounded question was returned.');
    state.currentOralContext=context;state.currentOralQuestion=question;el.textContent=question;document.getElementById('oralAnswer').value='';document.getElementById('oralResult').style.display='none';
  }catch(error){el.textContent='Could not generate a question: '+error.message;}
};
window.evaluateOral = async function(){
  const question=state.currentOralQuestion||document.getElementById('oralQuestion').textContent,answer=document.getElementById('oralAnswer').value.trim(),resultEl=document.getElementById('oralResult');
  if(!state.currentOralContext){showToast('Generate a question from selected sources first.','⚠');return;}
  if(!answer){showToast('Write your explanation first.','⚠');return;}
  resultEl.style.display='block';resultEl.textContent='Evaluating your answer against the selected source…';
  try{
    const data=await window.callLearningEngine('evaluate_recall','Evaluate the learner response strictly against the supplied source. Identify missing concepts and unsupported claims. Question: '+question+' Learner response: '+answer,{...state.currentOralContext,question,answer});
    const result=data.result||{};resultEl.textContent=window.formatLearningResult(result);
    await lucidSupabase.rpc('track_learning_event',{p_event_type:'oral_recall_evaluated',p_catalogue_id:state.currentOralContext.catalogue_id||null,p_resource_id:state.currentOralContext.source_resource_ids?.[0]||null,p_session_id:null,p_payload:{question,answer,score:result.score,coverage:result.coverage,accuracy:result.accuracy,clarity:result.clarity,missing:result.missing||[]}});
    showToast('Oral recall evaluated and recorded.','🎙');
    try{await window.loadLucidLearningProfile();}catch(_){}
  }catch(error){resultEl.textContent='Evaluation failed: '+error.message;showToast('Oral recall evaluation failed: '+error.message,'⚠');}
};
window.practiceWeak = async function(topic){
  const selection=await window.openLucidPracticeSourcePicker();if(!selection)return;
  try{
    const context=await window.collectLucidPracticeContext(selection),profile=await window.loadLucidLearningProfile();
    const data=await window.callLearningEngine('quiz','Create five remedial multiple-choice questions about the learner weak area "'+topic+'". Use only the selected source material and explain each answer.',{...context,learner_evidence:profile,topic,question_count:5,question_format:'mcq'});
    const questions=(data.result?.questions||[]).filter(q=>q.prompt&&Array.isArray(q.options)&&q.options.length>=2).map(q=>({q:q.prompt,opts:q.options,ans:Number(q.answer_index)||0,explanation:q.explanation||'',conceptKey:String(q.concept_key||'').trim()}));
    if(!questions.length)throw new Error('No source-grounded remedial questions were returned.');
    let quizId=null;window.currentGeneratedQuestionIds=[];
    quizId=await window.saveLucidQuiz({resourceId:context.source_resource_ids.length===1?context.source_resource_ids[0]:null,resourceIds:context.source_resource_ids,catalogueId:context.catalogue_id,sourceTitle:context.source_titles.join(', '),format:'mcq',difficulty:'Balanced',coverage:'weak_area',instructions:'Remedial practice for '+topic,questions:questions.map(q=>({prompt:q.q,options:q.opts,answer_index:q.ans,explanation:q.explanation,concept_key:q.conceptKey}))});
    quizBank.length=0;quizBank.push(...questions);currentQuizIdx=0;state.quizCorrect=0;state.quizTotal=0;window.currentQuizAttemptId=null;window.currentQuizAttemptKey=null;window.currentQuizSubmitted=false;window.currentQuizAnswers={};window.currentGeneratedQuizId=quizId;window.currentQuizSourceId=context.source_resource_ids[0]||null;window.currentQuizCatalogueId=context.catalogue_id;window.currentGeneratedQuestionIds=window.currentGeneratedQuestionIds||[];const sourceLabel=document.getElementById('quizSourceLabel');if(sourceLabel)sourceLabel.textContent='Weak area: '+topic+' · '+context.source_titles.join(', ');loadQuiz(0);openPage('practice');showToast('Remedial practice generated from selected sources for '+topic+'.','✦');
  }catch(error){showToast('Weak-area practice failed: '+error.message,'⚠');}
};
window.renderLucidWeakAreas = function(profile){
  const list=document.getElementById('weakAreaList');if(!list)return;
  const items=(profile?.allConcepts||profile?.weakConcepts||[]).filter(x=>Number.isFinite(Number(x.mastery))).sort((a,b)=>a.mastery-b.mastery);
  list.innerHTML='';
  if(!items.length){list.innerHTML='<p class="muted small-text">No measured concept mastery is available yet. Complete a source-based quiz or oral recall to build this list.</p>';return;}
  const weakItems=items.filter(x=>x.mastery<70).slice(0,10),strongItems=items.filter(x=>x.mastery>=80).slice(0,10);
  const groups=[{title:'Weak topics',items:weakItems,action:true},{title:'Strong topics',items:strongItems,action:false}];
  groups.forEach(group=>{
   const heading=document.createElement('h3');heading.textContent=group.title;heading.style.margin='12px 0 2px';list.appendChild(heading);
   if(!group.items.length){const empty=document.createElement('p');empty.className='muted small-text';empty.textContent=group.action?'No weak topics measured yet. Complete a quiz to build evidence.':'No strong topics measured yet. Reach 80% mastery to appear here.';list.appendChild(empty);}
   group.items.forEach(item=>{
    const row=document.createElement('div');row.className='goal-item';
    const body=document.createElement('div');body.style.flex='1';
    const title=document.createElement('strong');title.textContent=item.name;
    const meta=document.createElement('div');meta.className='muted small-text';meta.textContent='Recorded mastery: '+Math.round(item.mastery)+'% · Recall '+Math.round(item.recall||0)+'% · Application '+Math.round(item.application||0)+'%';
    const track=document.createElement('div');track.className='progress-track';track.style.marginTop='6px';
    const fill=document.createElement('span');fill.className='progress-fill rose';fill.style.width=Math.max(0,Math.min(100,item.mastery))+'%';track.appendChild(fill);body.append(title,meta,track);
    if(group.action){const button=document.createElement('button');button.className='secondary-button btn-sm';button.textContent='Practice';button.onclick=()=>window.practiceWeak(item.name);row.append(body,button);}else row.append(body);
    list.appendChild(row);
   });
  });
};

window.askGuide = async function(){const q=document.getElementById('aiQuestion').value.trim();const el=document.getElementById('aiAnswer');if(!q){el.style.display='block';el.textContent='Ask a question first.';return;}el.style.display='block';el.textContent='Thinking…';const selected=(state.selectedText||'').trim();const context=state.currentVideoContext?'Current video: '+state.currentVideoContext.title+'. Use only the saved transcript provided as video context.':'Current resource: '+(state.currentResourceTitle||'Reading Room document')+'. '+(selected?'SELECTED PASSAGE (answer specifically about this text):\n'+selected:'No passage is currently selected. Use the current resource and notes only.')+'\nSaved annotations: '+state.annotations.slice(-5).join('; ');const answer=await window.callAIGuide('Learning context:\n'+context+'\n\nStudent question: '+q,systemInstructions[state.coachMode]||systemInstructions.Gentle);el.innerHTML='<strong>Guide ('+escapeHTML(state.coachMode)+'):</strong><br>'+escapeHTML(answer).replace(/\n/g,'<br>');};
window.quickAIModal = async function(prompt){const el=document.getElementById('aiAnswer');document.getElementById('aiQuestion').value=prompt;el.style.display='block';el.textContent='Thinking…';const selected=(state.selectedText||'').trim();const context=state.currentVideoContext?'Current video: '+state.currentVideoContext.title+'. Use only its saved transcript.':(selected?'Selected passage (use this exact text as the subject):\n'+selected+'\n\n':'Current resource and saved annotations: '+(state.currentResourceTitle||'Reading Room document')+'; '+state.annotations.slice(-5).join('; ')+'\n\n');const answer=await window.callAIGuide(context+'Student request: '+prompt,systemInstructions[state.coachMode]||systemInstructions.Gentle);el.innerHTML='<strong>Guide:</strong><br>'+escapeHTML(answer).replace(/\n/g,'<br>');};
window.sendAIChatWithPrompt = async function(prompt){const chat=document.getElementById('aiChat');const empty=document.getElementById('aiChatEmpty');if(empty)empty.style.display='none';state.chatMessages.push({role:'user',text:prompt});const userEl=document.createElement('div');userEl.className='ai-msg user';userEl.textContent=prompt;chat.appendChild(userEl);const thinking=document.createElement('div');thinking.className='ai-msg bot thinking';thinking.textContent='✦ Thinking…';chat.appendChild(thinking);chat.scrollTop=chat.scrollHeight;document.getElementById('chatCount').textContent=state.chatMessages.length;const selected=(state.selectedText||'').trim();const context=state.currentVideoContext?'Current video: '+state.currentVideoContext.title+'. Use only the selected video transcript; do not substitute PDF content.':'Learner: '+state.preferences.name+'. Current study: '+(state.currentResourceTitle||'Reading Room document')+'. '+(selected?'SELECTED PASSAGE — answer the request specifically about this exact text:\\n'+selected:'No passage is selected.')+'\\nRecent annotations: '+state.annotations.slice(-5).join('; ')+'. Coach mode: '+state.coachMode+'.';let answer;try{answer=await window.callLucidAgent('Learning context:\\n'+context+'\\n\\nCoaching style: '+(systemInstructions[state.coachMode]||systemInstructions.Gentle)+'\\n\\nStudent: '+prompt);}catch(error){answer='Lucid Agent error: '+error.message;}thinking.className='ai-msg bot';thinking.style.whiteSpace='pre-wrap';thinking.textContent=answer;state.chatMessages.push({role:'bot',text:answer});chat.scrollTop=chat.scrollHeight;document.getElementById('chatCount').textContent=state.chatMessages.length;saveState();};
// Video classroom: persist imports, select the exact video, save transcript context and record playback per resource.
window.currentLucidPlaylistResourceId=null;
window.currentLucidVideoResourceId=null;
window.currentLucidVideoSessionId=null;
window.currentLucidVideoContext=null;
window.currentLucidVideoMetadata={};
window.currentLucidVideoNotes=[];
window.lucidVideoPlayer=null;
window.lucidVideoPersistTimer=null;
window.lucidVideoLastTick=null;
window.lucidVideoActiveSeconds=0;
window.lucidVideoDuration=0;
window.lucidVideoWatchedContentSeconds=0;
window.lucidVideoLastPositionSeconds=0;
window.lucidVideoBaseActiveSeconds=0;
window.lucidVideoBaseWatchedContentSeconds=0;
window.lucidVideoPlaylistItems=[];
window.lucidYTApiPromise=null;
window.formatLucidDuration=function(seconds){
  const s=Math.max(0,Math.floor(Number(seconds)||0)),h=Math.floor(s/3600),m=Math.floor((s%3600)/60),r=s%60;
  return h?h+'h '+m+'m':m+'m '+r+'s';
};
window.loadLucidYouTubeApi=function(){
  if(window.YT&&window.YT.Player)return Promise.resolve();
  if(window.lucidYTApiPromise)return window.lucidYTApiPromise;
  window.lucidYTApiPromise=new Promise(resolve=>{
    const previous=window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady=function(){if(typeof previous==='function')previous();resolve();};
    if(!document.querySelector('script[data-lucid-youtube-api]')){
      const script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';script.async=true;script.dataset.lucidYoutubeApi='true';document.head.appendChild(script);
    }
  });
  return window.lucidYTApiPromise;
};
window.persistLucidYouTubeImport=async function(imported,url){
  if(!lucidSession?.user)throw new Error('Sign in before importing videos.');
  if(imported.type==='playlist'&&!imported.api_key_configured)throw new Error('Playlist import needs a configured YouTube Data API key. No placeholder playlist was saved.');
  const owner=lucidSession.user.id,catalogueId=state.selectedCatalogueId||document.getElementById('videoPageCatalogue')?.value||document.getElementById('uploadYoutubeCatalogue')?.value||null;
  const saveResource=async(row)=>{
    const existing=await lucidSupabase.from('lucid_resources').select('id').eq('owner_id',owner).eq('source_url',row.source_url).limit(1).maybeSingle();
    if(existing.error&&existing.error.code!=='PGRST116')throw existing.error;
    if(existing.data?.id){
      const updated=await lucidSupabase.from('lucid_resources').update({...row,updated_at:new Date().toISOString()}).eq('id',existing.data.id).eq('owner_id',owner).select('id').single();
      if(updated.error)throw updated.error;return updated.data.id;
    }
    const inserted=await lucidSupabase.from('lucid_resources').insert(row).select('id').single();
    if(inserted.error)throw inserted.error;return inserted.data.id;
  };
  const saveVideoRecord=async(row)=>{
    const existing=await lucidSupabase.from('resource_videos').select('id,transcript,metadata').eq('resource_id',row.resource_id).limit(1).maybeSingle();
    if(existing.error)throw existing.error;
    if(existing.data?.id){
      const updated=await lucidSupabase.from('resource_videos').update({...row,transcript:row.transcript||existing.data.transcript||null,metadata:{...(existing.data.metadata||{}),...(row.metadata||{})}}).eq('id',existing.data.id);
      if(updated.error)throw updated.error;
    }else{
      const inserted=await lucidSupabase.from('resource_videos').insert(row);
      if(inserted.error)throw inserted.error;
    }
  };
  let playlistId=null,items=[];
  if(imported.type==='playlist'){
    const playlist=imported.playlist||{},playlistUrl=url;
    playlistId=await saveResource({owner_id:owner,type:'playlist',title:playlist.title||'YouTube Playlist',source_url:playlistUrl,mime_type:'text/html',metadata:{youtube_playlist_id:imported.playlist_id,channel_title:playlist.channel_title||null,thumbnail:playlist.thumbnail||null,item_count:Number(playlist.item_count||imported.items?.length||0),items:[]}});
    for(const item of imported.items||[]){
      const videoUrl='https://www.youtube.com/watch?v='+encodeURIComponent(item.video_id);
      const resourceId=await saveResource({owner_id:owner,type:'video',title:item.title||'YouTube video',source_url:videoUrl,mime_type:'text/html',metadata:{youtube_video_id:item.video_id,youtube_playlist_id:imported.playlist_id,channel_title:item.channel_title||null,thumbnail:item.thumbnail||null,duration_seconds:Number(item.duration_seconds)||0,playlist_index:Number(item.playlist_index)||0}});
      await saveVideoRecord({resource_id:resourceId,youtube_video_id:item.video_id,youtube_playlist_id:imported.playlist_id,duration_seconds:Number(item.duration_seconds)||0,transcript:'',metadata:{source_url:videoUrl,playlist_resource_id:playlistId,thumbnail:item.thumbnail||null,channel_title:item.channel_title||null,playlist_index:Number(item.playlist_index)||0}});
      items.push({...item,resource_id:resourceId});
    }
    const parentUpdate=await lucidSupabase.from('lucid_resources').update({metadata:{youtube_playlist_id:imported.playlist_id,channel_title:playlist.channel_title||null,thumbnail:playlist.thumbnail||null,item_count:Number(playlist.item_count||items.length),items}}).eq('id',playlistId).eq('owner_id',owner);
    if(parentUpdate.error)throw parentUpdate.error;
    if(catalogueId){
      const ids=[playlistId,...items.map(x=>x.resource_id)];
      const existing=await lucidSupabase.from('catalogue_resources').select('resource_id').eq('catalogue_id',catalogueId).in('resource_id',ids);
      if(existing.error)throw existing.error;
      const have=new Set((existing.data||[]).map(x=>x.resource_id));
      const missing=ids.filter(id=>!have.has(id));
      if(missing.length){const linked=await lucidSupabase.from('catalogue_resources').insert(missing.map((id,index)=>({catalogue_id:catalogueId,resource_id:id,order_index:index,status:'active'})));if(linked.error)throw linked.error;}
    }
  }else if(imported.type==='video'&&imported.item?.video_id){
    const item=imported.item,videoUrl='https://www.youtube.com/watch?v='+encodeURIComponent(item.video_id);
    const resourceId=await saveResource({owner_id:owner,type:'video',title:item.title||'YouTube video',source_url:videoUrl,mime_type:'text/html',metadata:{youtube_video_id:item.video_id,channel_title:item.channel_title||null,thumbnail:item.thumbnail||null,duration_seconds:Number(item.duration_seconds)||0}});
    await saveVideoRecord({resource_id:resourceId,youtube_video_id:item.video_id,youtube_playlist_id:null,duration_seconds:Number(item.duration_seconds)||0,transcript:'',metadata:{source_url:videoUrl,thumbnail:item.thumbnail||null,channel_title:item.channel_title||null}});
    if(catalogueId){
      const existing=await lucidSupabase.from('catalogue_resources').select('resource_id').eq('catalogue_id',catalogueId).eq('resource_id',resourceId).maybeSingle();
      if(!existing.data){const linked=await lucidSupabase.from('catalogue_resources').insert({catalogue_id:catalogueId,resource_id:resourceId,order_index:0,status:'active'});if(linked.error)throw linked.error;}
    }
    items=[{...item,resource_id:resourceId}];
  }else throw new Error('The YouTube import did not return a supported video or playlist.');
  await window.loadLucidCatalogues();
  return {playlistResourceId:playlistId,items};
};
window.loadLucidVideoLibrary=async function(preferredPlaylistId){
  if(!lucidSession?.user)return [];
  const owner=lucidSession.user.id;
  const {data:resources,error}=await lucidSupabase.from('lucid_resources').select('id,title,type,source_url,metadata,created_at').eq('owner_id',owner).in('type',['video','playlist']).order('created_at',{ascending:false});
  if(error)throw error;
  const videos=(resources||[]).filter(x=>x.type==='video'),playlists=(resources||[]).filter(x=>x.type==='playlist'),videoIds=videos.map(x=>x.id);
  let videoRows=[],sessions=[];
  if(videoIds.length){
    const vr=await lucidSupabase.from('resource_videos').select('resource_id,youtube_video_id,youtube_playlist_id,duration_seconds,transcript,metadata').in('resource_id',videoIds);
    if(vr.error)throw vr.error;videoRows=vr.data||[];
    const sr=await lucidSupabase.from('video_sessions').select('id,resource_id,active_seconds,last_timestamp_seconds,playback_speed,result,completed,started_at').eq('user_id',owner).in('resource_id',videoIds);
    if(sr.error)throw sr.error;sessions=sr.data||[];
  }
  const videoById=new Map(videos.map(x=>[x.id,x])),videoMeta=new Map(videoRows.map(x=>[x.resource_id,x]));
  const sessionById=new Map();
  sessions.forEach(s=>{const item=sessionById.get(s.resource_id)||{active:0,completed:false,last:0,watchedContent:0};item.active+=Number(s.active_seconds)||0;item.watchedContent+=Number(s.result?.watched_content_seconds)||0;item.completed=item.completed||!!s.completed;item.last=Math.max(item.last,Number(s.last_timestamp_seconds)||0);sessionById.set(s.resource_id,item);});
  const chosen=preferredPlaylistId==='__standalone__'?null:(playlists.find(x=>x.id===preferredPlaylistId)||playlists[0]||null);
  let items=[];
  if(chosen){
    items=(chosen.metadata?.items||[]).map(item=>({...item,resource:videoById.get(item.resource_id),video:videoMeta.get(item.resource_id),progress:sessionById.get(item.resource_id)||{active:0,completed:false,last:0,watchedContent:0}})).filter(item=>item.resource);
  }else{
    items=videos.map(resource=>({resource_id:resource.id,title:resource.title,video_id:videoMeta.get(resource.id)?.youtube_video_id||resource.metadata?.youtube_video_id,duration_seconds:videoMeta.get(resource.id)?.duration_seconds||resource.metadata?.duration_seconds||0,resource,video:videoMeta.get(resource.id),progress:sessionById.get(resource.id)||{active:0,completed:false,last:0}}));
  }
  window.currentLucidPlaylistResourceId=chosen?.id||null;window.lucidVideoPlaylistItems=items;
  const title=document.getElementById('videoPlaylistTitle');if(title)title.textContent=chosen?chosen.title:'Your imported videos';
  const count=document.getElementById('videoPlaylistCount');if(count)count.textContent=items.length;
  const list=document.getElementById('videoPlaylistList');
  if(list){
    list.innerHTML='';
    if(!items.length)list.innerHTML='<p class="muted small-text">No videos found. Import a video or playlist above.</p>';
    items.forEach((item,index)=>{
      const button=document.createElement('button');button.type='button';button.className='secondary-button btn-sm';button.style.cssText='text-align:left;display:flex;justify-content:space-between;gap:8px;align-items:center;';
      const titleText=document.createElement('span');titleText.textContent=(index+1)+'. '+(item.title||item.resource?.title||'Video');
      const meta=document.createElement('span');meta.className='muted';meta.textContent=item.progress.completed?'✓':window.formatLucidDuration(item.progress.watchedContent)+' watched';
      button.append(titleText,meta);button.onclick=()=>window.selectLucidVideo(item.resource_id);list.appendChild(button);
    });
  }
  const completed=items.filter(x=>x.progress.completed).length,watched=items.reduce((s,x)=>s+(Number(x.progress.active)||0),0),totalDuration=items.reduce((s,x)=>s+(Number(x.duration_seconds||x.video?.duration_seconds||x.resource?.metadata?.duration_seconds)||0),0),watchedContent=items.reduce((s,x)=>s+(Number(x.progress.watchedContent)||0),0),pct=totalDuration?Math.min(100,Math.round(watchedContent/totalDuration*100)):(items.length?Math.round(completed/items.length*100):0);
  const watchedEl=document.getElementById('videoWatchedTime');if(watchedEl)watchedEl.textContent=window.formatLucidDuration(watched);
  const label=document.getElementById('videoProgressLabel');if(label)label.textContent=completed+' of '+items.length+' completed';
  const percent=document.getElementById('videoProgressPercent');if(percent)percent.textContent=pct+'%';
  const bar=document.getElementById('videoProgressBar');if(bar)bar.style.width=pct+'%';
  return items;
};
window.updateLucidVideoProgressUI=function(){
  const items=window.lucidVideoPlaylistItems||[],completed=items.filter(x=>x.progress?.completed).length,totalDuration=items.reduce((s,x)=>s+(Number(x.duration_seconds||x.video?.duration_seconds||x.resource?.metadata?.duration_seconds)||0),0),watchedContent=items.reduce((s,x)=>s+(Number(x.progress?.watchedContent)||0),0),pct=totalDuration?Math.min(100,Math.round(watchedContent/totalDuration*100)):(items.length?Math.round(completed/items.length*100):0);
  const percent=document.getElementById('videoProgressPercent');if(percent)percent.textContent=pct+'%';const bar=document.getElementById('videoProgressBar');if(bar)bar.style.width=pct+'%';const label=document.getElementById('videoProgressLabel');if(label)label.textContent=completed+' of '+items.length+' completed';const watchedEl=document.getElementById('videoWatchedTime');if(watchedEl)watchedEl.textContent=window.formatLucidDuration(items.reduce((s,x)=>s+(Number(x.progress?.active)||0),0));
};
window.ensureLucidVideoTranscript=async function(videoId,resourceId){
  const fetched=await window.invokeLucidFunction('youtube-transcript',{video_id:videoId,resource_id:resourceId});
  const transcript=String(fetched.transcript||'').trim();
  if(!transcript)throw new Error('No transcript text was returned.');
  const {error}=await lucidSupabase.from('resource_videos').update({transcript}).eq('resource_id',resourceId);
  if(error)throw error;
  return {transcript,language:fetched.language||'unknown'};
};
window.selectLucidVideo=async function(resourceId){
  if(!lucidSession?.user||!resourceId)throw new Error('Choose a saved video first.');
  await window.persistLucidVideoProgress(true);
  const [resourceResult,videoResult]=await Promise.all([
    lucidSupabase.from('lucid_resources').select('id,title,source_url,metadata').eq('id',resourceId).eq('owner_id',lucidSession.user.id).single(),
    lucidSupabase.from('resource_videos').select('youtube_video_id,youtube_playlist_id,duration_seconds,transcript,metadata').eq('resource_id',resourceId).single()
  ]);
  if(resourceResult.error)throw resourceResult.error;if(videoResult.error)throw videoResult.error;
  const resource=resourceResult.data,video=videoResult.data;
  window.currentLucidVideoResourceId=resourceId;state.currentVideoResourceId=resourceId;
  const selectedItem=(window.lucidVideoPlaylistItems||[]).find(x=>x.resource_id===resourceId);window.lucidVideoBaseActiveSeconds=Number(selectedItem?.progress?.active)||0;window.lucidVideoBaseWatchedContentSeconds=Number(selectedItem?.progress?.watchedContent)||0;window.lucidVideoWatchedContentSeconds=0;
  window.currentLucidVideoMetadata=video.metadata||{};window.currentLucidVideoNotes=Array.isArray(video.metadata?.notes)?video.metadata.notes:[];
  state.currentVideoContext={resource_id:resourceId,title:resource.title,transcript:video.transcript||''};
  const title=document.getElementById('videoCurrentTitle');if(title)title.textContent=resource.title;
  const meta=document.getElementById('videoCurrentMeta');if(meta)meta.textContent=(resource.metadata?.channel_title||video.metadata?.channel_title||'YouTube')+' · '+window.formatLucidDuration(video.duration_seconds||0);
  const transcript=document.getElementById('videoTranscriptInput');if(transcript)transcript.value=video.transcript||'';
  const status=document.getElementById('videoTranscriptStatus');if(status)status.textContent=video.transcript?'Transcript saved':'Transcript unavailable';
  const saveStatus=document.getElementById('videoTranscriptSaveStatus');if(saveStatus)saveStatus.textContent=video.transcript?'Saved transcript · '+video.transcript.length.toLocaleString()+' characters':'No transcript saved for this video.';
  window.renderLucidVideoNotes();
  const videoId=video.youtube_video_id||resource.metadata?.youtube_video_id;
  if(!videoId)throw new Error('This saved resource has no YouTube video ID.');
  if(!String(video.transcript||'').trim()){
    const transcriptStatus=document.getElementById('videoTranscriptSaveStatus');
    if(transcriptStatus)transcriptStatus.textContent='Finding available captions for this video automatically…';
    try{
      const fetched=await window.invokeLucidFunction('youtube-transcript',{video_id:videoId,resource_id:resourceId});
      const transcript=String(fetched.transcript||'').trim();
      if(!transcript)throw new Error('YouTube returned no transcript text.');
      const saved=await lucidSupabase.from('resource_videos').update({transcript}).eq('resource_id',resourceId);
      if(saved.error)throw saved.error;
      video.transcript=transcript;
      state.currentVideoContext={...state.currentVideoContext,transcript};
      const transcriptInput=document.getElementById('videoTranscriptInput');if(transcriptInput)transcriptInput.value=transcript;
      const transcriptStatusLabel=document.getElementById('videoTranscriptStatus');if(transcriptStatusLabel)transcriptStatusLabel.textContent='Transcript loaded automatically · '+(fetched.language||'captions');
      if(transcriptStatus)transcriptStatus.textContent='Automatically retrieved and saved · '+transcript.length.toLocaleString()+' characters';
    }catch(transcriptError){
      if(transcriptStatus)transcriptStatus.textContent='Automatic captions unavailable: '+transcriptError.message;
      const transcriptStatusLabel=document.getElementById('videoTranscriptStatus');if(transcriptStatusLabel)transcriptStatusLabel.textContent='No public transcript found';
    }
  }
  await window.startLucidVideoPlayer(videoId);
  const response=document.getElementById('videoAiResponse');if(response){response.style.display='block';response.textContent=video.transcript?'This AI assistant is grounded in the selected video transcript.':'No public transcript was retrieved for this video. Try another video with captions enabled.';}
  return resource;
};
window.startLucidVideoPlayer=async function(videoId){
  await window.loadLucidYouTubeApi();
  const wrapper=document.getElementById('youtubePlayerWrapper'),host=document.getElementById('videoPlayerHost'),mount=document.getElementById('ytPlayerMount');
  if(wrapper)wrapper.style.display='none';if(host)host.style.display='block';
  if(window.lucidVideoPlayer){try{window.lucidVideoPlayer.destroy();}catch(_){}window.lucidVideoPlayer=null;}
  if(mount)mount.innerHTML='';
  const parent=document.getElementById('videoPlayerHost');if(parent)parent.innerHTML='<div id="ytPlayerMount" style="width:100%;height:100%;"></div>';
  window.lucidVideoPlayer=new YT.Player('ytPlayerMount',{height:'100%',width:'100%',videoId,playerVars:{rel:0,modestbranding:1,playsinline:1},events:{
    onReady:event=>{window.lucidVideoDuration=event.target.getDuration()||0;if(window.lucidVideoDuration>0&&window.currentLucidVideoResourceId){const duration=Math.round(window.lucidVideoDuration),item=(window.lucidVideoPlaylistItems||[]).find(x=>x.resource_id===window.currentLucidVideoResourceId);if(item){item.duration_seconds=duration;item.video={...(item.video||{}),duration_seconds:duration};}if(window.updateLucidVideoProgressUI)window.updateLucidVideoProgressUI();lucidSupabase.from('resource_videos').update({duration_seconds:duration}).eq('resource_id',window.currentLucidVideoResourceId).then(({error})=>{if(error)console.warn('Could not save video duration:',error.message);});}},
    onStateChange:event=>{
      if(event.data===YT.PlayerState.PLAYING){window.startLucidVideoSession();if(window.lucidVideoPersistTimer)clearInterval(window.lucidVideoPersistTimer);window.lucidVideoPersistTimer=setInterval(()=>window.persistLucidVideoProgress(false),15000);}
      else if(event.data===YT.PlayerState.PAUSED||event.data===YT.PlayerState.ENDED){if(window.lucidVideoPersistTimer)clearInterval(window.lucidVideoPersistTimer);window.lucidVideoPersistTimer=null;window.persistLucidVideoProgress(event.data===YT.PlayerState.ENDED);}
    }
  }});
};
window.startLucidVideoSession=async function(){
  if(!lucidSession?.user||!window.currentLucidVideoResourceId||window.currentLucidVideoSessionId)return;
  const current=window.lucidVideoPlayer?.getCurrentTime?.()||0;
  const {data,error}=await lucidSupabase.from('video_sessions').insert({user_id:lucidSession.user.id,resource_id:window.currentLucidVideoResourceId,catalogue_id:state.selectedCatalogueId||null,active_seconds:0,last_timestamp_seconds:current,playback_speed:window.lucidVideoPlayer?.getPlaybackRate?.()||1,completed:false,result:{source:'youtube_iframe_player'}}).select('id').single();
  if(error){console.warn('Could not start video session:',error.message);return;}
  window.currentLucidVideoSessionId=data.id;window.lucidVideoActiveSeconds=0;window.lucidVideoWatchedContentSeconds=0;window.lucidVideoLastPositionSeconds=current;window.lucidVideoLastTick=Date.now();
};
window.persistLucidVideoProgress=async function(endSession){
  if(!lucidSession?.user||!window.currentLucidVideoSessionId||!window.lucidVideoPlayer)return;
  const now=Date.now(),current=Number(window.lucidVideoPlayer.getCurrentTime?.()||0),duration=Number(window.lucidVideoPlayer.getDuration?.()||window.lucidVideoDuration||0),playing=window.lucidVideoPlayer.getPlayerState?.()===1;
  const elapsed=playing&&window.lucidVideoLastTick?Math.max(0,Math.min(20,Math.round((now-window.lucidVideoLastTick)/1000))):0,speed=window.lucidVideoPlayer.getPlaybackRate?.()||1;
  const positionDelta=current-(Number(window.lucidVideoLastPositionSeconds)||current),maxContentDelta=elapsed*speed*1.25+1,watchedDelta=playing&&positionDelta>0?Math.min(positionDelta,maxContentDelta):0;
  window.lucidVideoActiveSeconds+=elapsed;window.lucidVideoWatchedContentSeconds+=watchedDelta;window.lucidVideoLastPositionSeconds=current;window.lucidVideoLastTick=now;
  const totalWatched=window.lucidVideoBaseWatchedContentSeconds+window.lucidVideoWatchedContentSeconds,completed=duration>0&&totalWatched>=duration*.9;
  const patch={active_seconds:window.lucidVideoActiveSeconds,last_timestamp_seconds:current,playback_speed:speed,completed,ended_at:endSession?new Date().toISOString():null,result:{source:'youtube_iframe_player',watched_content_seconds:window.lucidVideoWatchedContentSeconds,watched_content_total_seconds:totalWatched}};
  const {error}=await lucidSupabase.from('video_sessions').update(patch).eq('id',window.currentLucidVideoSessionId).eq('user_id',lucidSession.user.id);
  const currentItem=(window.lucidVideoPlaylistItems||[]).find(x=>x.resource_id===window.currentLucidVideoResourceId);if(currentItem){currentItem.progress=currentItem.progress||{active:0,completed:false,last:0,watchedContent:0};currentItem.progress.active=window.lucidVideoBaseActiveSeconds+window.lucidVideoActiveSeconds;currentItem.progress.last=current;currentItem.progress.watchedContent=totalWatched;currentItem.progress.completed=completed;}if(window.updateLucidVideoProgressUI)window.updateLucidVideoProgressUI();
  if(error)console.warn('Could not persist video progress:',error.message);
  if(endSession){window.currentLucidVideoSessionId=null;window.lucidVideoLastTick=null;try{await window.loadLucidVideoLibrary(window.currentLucidPlaylistResourceId);}catch(_){}}
};
document.addEventListener('visibilitychange',()=>{if(document.hidden){window.persistLucidVideoProgress(false);if(state.timerRunning&&window.currentLucidReadingSessionId&&window.saveLucidReadingSessionProgress)window.saveLucidReadingSessionProgress({id:window.currentLucidReadingSessionId,activeSeconds:state.sessionTimerSeconds,pagesCompleted:state.sessionPagesCompleted}).catch(error=>console.warn('Could not save focus checkpoint on tab hide:',error.message));}});
window.saveCurrentVideoTranscript=async function(){
  const transcript=document.getElementById('videoTranscriptInput').value.trim();
  if(!window.currentLucidVideoResourceId){showToast('Select a saved video first.','⚠');return;}
  if(!transcript){showToast('Paste the transcript before saving.','⚠');return;}
  const {error}=await lucidSupabase.from('resource_videos').update({transcript}).eq('resource_id',window.currentLucidVideoResourceId);
  if(error){showToast('Transcript save failed: '+error.message,'⚠');return;}
  state.currentVideoContext={...state.currentVideoContext,transcript};
  document.getElementById('videoTranscriptStatus').textContent='Transcript saved';
  document.getElementById('videoTranscriptSaveStatus').textContent='Saved transcript · '+transcript.length.toLocaleString()+' characters';
  showToast('Transcript saved to this video.','✓');
};
window.askAboutCurrentVideo=async function(prompt){
  const output=document.getElementById('videoAiResponse');if(output){output.style.display='block';output.textContent='Preparing video-specific answer…';}
  if(!state.currentVideoContext?.resource_id){if(output)output.textContent='Select a video first.';return;}
  if(!String(state.currentVideoContext.transcript||'').trim()){if(output)output.textContent='This video has no saved transcript. Paste its captions in the Transcript panel and save them first. Lucid will not invent what the video says.';return;}
  try{
    const answer=await window.callAIGuide(prompt,state.coachMode||'Gentle');
    if(output)output.textContent=answer;
  }catch(error){if(output)output.textContent='Video AI failed: '+error.message;}
};
window.generateVideoQuiz=async function(){
  if(!state.currentVideoContext?.resource_id){showToast('Select a video first.','⚠');return;}
  const resourceId=state.currentVideoContext.resource_id;
  try{
    let transcript=String(state.currentVideoContext.transcript||'').trim();
    if(!transcript){
      showToast('Loading captions for this video…','✦');
      const item=await lucidSupabase.from('resource_videos').select('youtube_video_id').eq('resource_id',resourceId).single();
      if(item.error)throw item.error;
      const videoId=item.data?.youtube_video_id;
      if(!videoId)throw new Error('This saved video has no YouTube video ID.');
      const fetched=await window.invokeLucidFunction('youtube-transcript',{video_id:videoId,resource_id:resourceId});
      transcript=String(fetched.transcript||'').trim();
      if(!transcript)throw new Error('No public captions are available for this video.');
      const saved=await lucidSupabase.from('resource_videos').update({transcript}).eq('resource_id',resourceId);
      if(saved.error)throw saved.error;
      state.currentVideoContext={...state.currentVideoContext,transcript};
      const preview=document.getElementById('videoTranscriptInput');if(preview)preview.value=transcript;
      const label=document.getElementById('videoTranscriptStatus');if(label)label.textContent='Transcript loaded automatically';
    }
    const data=await window.callLearningEngine('quiz','Create five multiple-choice questions using only this video transcript. Include explanations.',{video_title:state.currentVideoContext.title,video_transcript:transcript,question_count:5,question_format:'mcq'});
    const qs=(data.result?.questions||[]).filter(q=>q.prompt&&Array.isArray(q.options)&&q.options.length>=2).map(q=>({q:q.prompt,opts:q.options,ans:Number(q.answer_index)||0,explanation:q.explanation||''}));
    if(!qs.length)throw new Error('No valid questions were returned from the transcript.');
    let quizId=null;window.currentGeneratedQuestionIds=[];try{quizId=await window.saveLucidQuiz({resourceId:state.currentVideoContext.resource_id,sourceTitle:state.currentVideoContext.title,format:'mcq',difficulty:'Balanced',coverage:'video_transcript',questions:qs.map(q=>({prompt:q.q,options:q.opts,answer_index:q.ans,explanation:q.explanation}))});}catch(e){console.warn('Video quiz history save failed:',e.message);}
    quizBank.length=0;quizBank.push(...qs);currentQuizIdx=0;state.quizCorrect=0;state.quizTotal=0;window.currentGeneratedQuizId=quizId;window.currentQuizSourceId=state.currentVideoContext.resource_id;window.currentQuizSourceIds=[state.currentVideoContext.resource_id];window.currentQuizCatalogueId=null;loadQuiz(0);openPage('practice');showToast('Quiz generated from the selected video transcript.','✦');
  }catch(error){showToast('Video quiz failed: '+error.message,'⚠');}
};
window.renderLucidVideoNotes=function(){
  const list=document.getElementById('videoNoteList'),count=document.getElementById('videoNoteCount');if(!list)return;
  list.innerHTML='';if(count)count.textContent=window.currentLucidVideoNotes.length;
  if(!window.currentLucidVideoNotes.length){list.innerHTML='<p class="muted small-text">No notes saved for this video yet.</p>';return;}
  window.currentLucidVideoNotes.forEach(note=>{const row=document.createElement('div');row.className='note blue';const time=document.createElement('strong');time.textContent=window.formatLucidDuration(note.timestamp);const text=document.createElement('span');text.textContent=' — '+note.text;row.append(time,text);list.appendChild(row);});
};
window.addTimestampNote=async function(){
  if(!window.currentLucidVideoResourceId||!window.lucidVideoPlayer){showToast('Select a video before adding a timestamp note.','⚠');return;}
  const input=document.getElementById('videoNoteInput'),text=input.value.trim();if(!text){showToast('Enter a note first.','⚠');return;}
  const note={timestamp:Math.floor(window.lucidVideoPlayer.getCurrentTime?.()||0),text,created_at:new Date().toISOString()};
  window.currentLucidVideoNotes.push(note);
  const metadata={...(window.currentLucidVideoMetadata||{}),notes:window.currentLucidVideoNotes};
  const {error}=await lucidSupabase.from('resource_videos').update({metadata}).eq('resource_id',window.currentLucidVideoResourceId);
  if(error){window.currentLucidVideoNotes.pop();showToast('Could not save timestamp note: '+error.message,'⚠');return;}
  window.currentLucidVideoMetadata=metadata;input.value='';window.renderLucidVideoNotes();showToast('Timestamp note saved.','✓');
};
window.videoSpeed=function(rate){if(!window.lucidVideoPlayer){showToast('Load a video first.','⚠');return;}window.lucidVideoPlayer.setPlaybackRate(Number(rate)||1);showToast('Playback speed set to '+rate+'×.','⚡');};
window.loadYoutubeURL=async function(url){
  const input=String(url||'').trim();if(!input){showToast('Paste a YouTube URL first.','⚠');return;}
  const status=document.getElementById('videoImportStatus');if(status)status.textContent='Checking the selected YouTube video or playlist…';
  try{
    const imported=await window.invokeLucidFunction('youtube-import',{url:input});
    const saved=await window.persistLucidYouTubeImport(imported,input);
    if(status)status.textContent='Imported and saved to your Library.';
    openPage('video');
    const items=await window.loadLucidVideoLibrary(saved.playlistResourceId||'__standalone__');
    const first=saved.items?.[0]?.resource_id||items[0]?.resource_id;
    if(first)await window.selectLucidVideo(first);
    const urlInput=document.getElementById('videoUrlInput');if(urlInput)urlInput.value='';
    showToast('YouTube content imported and saved.','▶');
  }catch(error){if(status)status.textContent='Import failed: '+error.message;showToast('YouTube import failed: '+error.message,'⚠');}
};
window.quickAI=async function(prompt){await window.askAboutCurrentVideo(prompt);};


window.recordLucidQuizAnswer = async function(answer){
  if(!lucidSession?.user||typeof lucidSupabase==='undefined')throw new Error('Your session expired. Sign in again before submitting this quiz.');
  if(!answer.quizId)throw new Error('This quiz has no saved quiz record. Generate it again before attempting.');
  const questionId=window.currentGeneratedQuestionIds?.[Number(answer.quizIndex)];if(!questionId)throw new Error('A question record is missing; this answer cannot be safely attached to the attempt.');
  if(!window.currentQuizAttemptKey)window.currentQuizAttemptKey=crypto.randomUUID();
  const payload={question:String(answer.question||'').slice(0,2000),selected_option:String(answer.selectedOption||'').slice(0,1000),skipped:Boolean(answer.skipped),quiz_index:Number(answer.quizIndex)||0,source:'practice_center'};
  const {data:saved,error}=await lucidSupabase.rpc('record_lucid_quiz_answer',{p_answer:{quiz_id:answer.quizId,attempt_id:window.currentQuizAttemptId||null,attempt_key:window.currentQuizAttemptKey,question_id:questionId,selected_option:payload.selected_option,skipped:payload.skipped,feedback:String(answer.explanation||'').slice(0,2000),resource_ids:Array.from(new Set(window.currentQuizSourceIds||[])),catalogue_id:window.currentQuizCatalogueId||null}});
  if(error)throw new Error('Answer could not be saved: '+error.message);if(!saved?.attempt_id)throw new Error('Supabase did not confirm the saved quiz attempt.');
  window.currentQuizAttemptId=saved.attempt_id;
  const isCorrect=Boolean(saved.is_correct);
  const resultPayload={...payload,is_correct:isCorrect,attempt_id:saved.attempt_id};
  const sourceIds=Array.from(new Set((window.currentQuizSourceIds||[window.currentQuizSourceId||state.currentResourceId]).filter(Boolean)));
  const events=await Promise.all((sourceIds.length?sourceIds:[null]).map(resourceId=>lucidSupabase.rpc('track_learning_event',{p_event_type:'quiz_answered',p_catalogue_id:window.currentQuizCatalogueId||state.selectedCatalogueId||null,p_resource_id:resourceId,p_session_id:null,p_payload:resultPayload})));
  const eventError=events.find(x=>x.error)?.error;if(eventError)console.warn('Answer saved; learning event logging failed:',eventError.message);
  return {attemptId:saved.attempt_id,isCorrect,answeredCount:Number(saved.answered_count)||0};
};

window.submitLucidQuizAttempt = async function(input){
  if(!lucidSession?.user||!window.currentQuizAttemptId)throw new Error('No saved quiz attempt is ready to submit.');
  const {data:result,error}=await lucidSupabase.rpc('submit_lucid_quiz_attempt',{p_attempt_id:window.currentQuizAttemptId});
  if(error)throw new Error('Quiz submission failed: '+error.message);
  if(!result?.completed)throw new Error('The server did not confirm quiz completion.');
  const conceptStats=new Map();
  Object.entries(window.currentQuizAnswers||{}).forEach(([rawIndex,answer])=>{
    const index=Number(rawIndex),conceptId=window.currentGeneratedConceptIds?.[index];
    if(!conceptId||answer?.skipped)return;
    const stat=conceptStats.get(conceptId)||{total:0,correct:0};
    stat.total++;if(answer.isCorrect)stat.correct++;conceptStats.set(conceptId,stat);
  });
  for(const [conceptId,stat] of conceptStats){
    const accuracy=stat.total?Math.round(stat.correct/stat.total*100):0;
    const {error:masteryError}=await lucidSupabase.rpc('update_concept_mastery',{p_concept_id:conceptId,p_exposure:100,p_understanding:accuracy,p_recall:accuracy,p_application:accuracy,p_evidence:{source:'submitted_quiz',quiz_id:window.currentGeneratedQuizId,attempt_id:window.currentQuizAttemptId,correct:stat.correct,total:stat.total,submitted_at:new Date().toISOString()}});
    if(masteryError)console.warn('Quiz submitted; concept mastery update deferred:',masteryError.message);
  }
  const sourceIds=Array.from(new Set((window.currentQuizSourceIds||[]).filter(Boolean)));
  const events=await Promise.all((sourceIds.length?sourceIds:[null]).map(resourceId=>lucidSupabase.rpc('track_learning_event',{p_event_type:'quiz_completed',p_catalogue_id:window.currentQuizCatalogueId||state.selectedCatalogueId||null,p_resource_id:resourceId,p_session_id:null,p_payload:{quiz_id:window.currentGeneratedQuizId,attempt_id:window.currentQuizAttemptId,score:result.correct_count,max_score:result.total_questions,accuracy:result.accuracy,duration_seconds:result.duration_seconds}})));
  const eventError=events.find(x=>x.error)?.error;if(eventError)console.warn('Quiz submitted; completion event logging failed:',eventError.message);
  try{await window.loadLucidAchievements();const profile=await window.loadLucidLearningProfile();window.renderLucidWeakAreas?.(profile);if(typeof window.loadLucidDashboardMetrics==='function')await window.loadLucidDashboardMetrics();}catch(refreshError){console.warn('Could not refresh quiz learning evidence:',refreshError.message);}
  return result;
};

window.startLucidReadingSession = async function(){
  if(!lucidSession?.user)return null;
  const {data,error}=await lucidSupabase.from('reading_sessions').insert({
    user_id:lucidSession.user.id,resource_id:state.currentResourceId||null,
    planned_seconds:(Number(state.preferences.focusLength)||25)*60,
    pages_started:Math.max(0,Number(state.sessionPagesCompleted)||0),
    pages_completed:0,objective:state.currentResourceTitle||'Focused study session'
  }).select('id').single();
  if(error)throw error;return data.id;
};
window.saveLucidReadingSessionProgress=async function(input){
  if(!lucidSession?.user||!input?.id)return false;
  const {error}=await lucidSupabase.from('reading_sessions').update({
    active_seconds:Math.max(0,Number(input.activeSeconds)||0),
    pages_completed:Math.max(0,Number(input.pagesCompleted)||0),
    result:{completed:false,source:'reader_focus_timer',checkpoint:true}
  }).eq('id',input.id).eq('user_id',lucidSession.user.id);
  if(error)throw error;return true;
};
window.finishLucidReadingSession = async function(input){
  if(!lucidSession?.user||!input?.id)return false;
  const {error}=await lucidSupabase.from('reading_sessions').update({
    ended_at:new Date().toISOString(),active_seconds:Math.max(0,Number(input.activeSeconds)||0),
    pages_completed:Math.max(0,Number(input.pagesCompleted)||0),
    result:{completed:Boolean(input.completed),source:'reader_focus_timer'}
  }).eq('id',input.id).eq('user_id',lucidSession.user.id);
  if(error)throw error;
  await lucidSupabase.rpc('track_learning_event',{p_event_type:input.completed?'focus_session_completed':'focus_session_stopped',p_catalogue_id:state.selectedCatalogueId||null,p_resource_id:state.currentResourceId||null,p_session_id:input.id,p_payload:{active_seconds:Math.max(0,Number(input.activeSeconds)||0),pages_completed:Math.max(0,Number(input.pagesCompleted)||0)}});
  window.currentLucidReadingSessionId=null;
  try{await window.loadLucidAchievements();await window.loadLucidLearningProfile();}catch(error){console.warn('Could not refresh learning achievements:',error.message);}
  return true;
};
window.syncLucidXP = async function(xp,level){
  if(!lucidSession?.user)return false;
  const {error}=await lucidSupabase.from('profiles').update({xp:Math.max(0,Math.floor(Number(xp)||0)),level:Math.max(1,Math.floor(Number(level)||1)),updated_at:new Date().toISOString()}).eq('id',lucidSession.user.id);
  if(error)throw error;return true;
};
window.loadLucidLeaderboard = async function(){
  const list=document.getElementById('lbList');if(!list||!lucidSession)return;
  list.innerHTML='<div class="muted small-text">Loading learner standings…</div>';
  const {data,error}=await lucidSupabase.from('profiles').select('id,display_name,avatar_url,level,xp').order('xp',{ascending:false}).limit(20);
  if(error){list.textContent='Leaderboard unavailable: '+error.message;return;}
  if(!data?.length){list.textContent='No learner profiles yet. Complete a learning activity to appear here.';return;}
  list.innerHTML='';
  data.forEach((p,index)=>{
    const row=document.createElement('div');row.className='leaderboard-row'+(p.id===lucidSession.user.id?' gold-row':'');
    const rank=document.createElement('div');rank.className='rank-num';rank.textContent=['🥇','🥈','🥉'][index]||String(index+1);
    const avatar=document.createElement('div');avatar.className='mini-avatar';
    if(p.avatar_url){const img=document.createElement('img');img.src=p.avatar_url;img.alt='';img.style.cssText='width:100%;height:100%;object-fit:cover;border-radius:50%';avatar.appendChild(img);}
    else avatar.textContent=(p.display_name||'L').trim().charAt(0).toUpperCase();
    const info=document.createElement('div');info.className='lb-info';
    const name=document.createElement('div');name.className='lb-name';name.textContent=(p.display_name||'Learner')+(p.id===lucidSession.user.id?' (You)':'');
    const sub=document.createElement('div');sub.className='lb-sub';sub.textContent='Level '+(p.level||1)+' · View learner profile';
    info.append(name,sub);
    const xp=document.createElement('div');xp.className='lb-xp';xp.textContent=(p.xp||0).toLocaleString()+' XP';
    row.append(rank,avatar,info,xp);row.style.cursor='pointer';row.title='Open learner profile';
    row.addEventListener('click',()=>window.showPublicLearnerProfile(p.id));list.appendChild(row);
  });
};
window.showPublicLearnerProfile = async function(id){
  const modal=document.getElementById('publicLearnerProfileModal');if(!modal)return;
  const {data,error}=await lucidSupabase.from('profiles').select('display_name,avatar_url,bio,level,xp').eq('id',id).maybeSingle();
  if(error||!data){showToast('Could not load this learner profile.','⚠');return;}
  const name=data.display_name||'Learner',photo=document.getElementById('publicLearnerAvatar'),fallback=document.getElementById('publicLearnerFallback');
  document.getElementById('publicLearnerName').textContent=name;
  document.getElementById('publicLearnerBio').textContent=data.bio||'This learner has not added a bio yet.';
  document.getElementById('publicLearnerLevel').textContent=data.level||1;
  document.getElementById('publicLearnerXP').textContent=(data.xp||0).toLocaleString();
  if(data.avatar_url){photo.src=data.avatar_url;photo.style.display='block';fallback.style.display='none';}
  else{photo.style.display='none';fallback.style.display='grid';fallback.textContent=name.trim().charAt(0).toUpperCase();}
  modal.style.display='flex';
};

window.initLucidAuth = async function(){try{const {data,error}=await lucidSupabase.auth.getSession();if(error)throw error;window.updateLucidAuthUI(data.session);lucidSupabase.auth.onAuthStateChange((_event,session)=>window.updateLucidAuthUI(session));}catch(error){lucidAuthMessage('Supabase connection error: '+(error?.message||'Unknown error'),'error');}};

/* Learner profile, administrator authorization and PDF-to-resource pipeline */
window.loadLucidProfile = async function(){
  if(!lucidSession||!lucidSession.user)return;
  const user=lucidSession.user;
  let result=await lucidSupabase.from('profiles').select('id,display_name,avatar_url,bio,level,xp,weekly_goal').eq('id',user.id).maybeSingle();
  if(result.error)throw result.error;
  let profile=result.data;
  const fallback=(user.user_metadata&&user.user_metadata.display_name)||(user.email&&user.email.split('@')[0])||'Learner';
  if(!profile){
    const ins=await lucidSupabase.from('profiles').insert({id:user.id,display_name:fallback});
    if(ins.error)throw ins.error;
    result=await lucidSupabase.from('profiles').select('id,display_name,avatar_url,bio,level,xp,weekly_goal').eq('id',user.id).single();
    if(result.error)throw result.error;profile=result.data;
  }else if(!profile.display_name){
    const upd=await lucidSupabase.from('profiles').update({display_name:fallback}).eq('id',user.id).select().single();
    if(upd.error)throw upd.error;profile=Object.assign({},profile,upd.data);
  }
  const name=profile.display_name||fallback;
  if(typeof state!=='undefined'){
    state.xp=Math.max(0,Number(profile.xp)||0);
    state.level=Math.max(1,Number(profile.level)||1);
    state.weeklyGoal=Math.max(1,Number(profile.weekly_goal)||200);
    if(typeof updateXP==='function')updateXP();
  }
  const setText=(id,value)=>{const el=document.getElementById(id);if(el)el.textContent=value;};
  const hour=new Date().getHours(),greeting=hour<12?'Good morning':hour<18?'Good afternoon':'Good evening';
  if(typeof state!=='undefined'){state.preferences.name=name;}
  setText('dashGreet',greeting+', '+name+'.');
  setText('dashKicker',new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric',year:'numeric'}));
  const prefName=document.getElementById('prefName');if(prefName)prefName.value=name;
  setText('profileDisplayHeading',name);setText('profileEmail',user.email||'');setText('sideProfileName',name);
  const ni=document.getElementById('profileNameInput');if(ni)ni.value=name;
  const bi=document.getElementById('profileBioInput');if(bi)bi.value=profile.bio||'';
  setText('profileLevel',profile.level==null?1:profile.level);setText('profileXP',profile.xp==null?0:profile.xp);setText('profileWeeklyGoal',profile.weekly_goal==null?200:profile.weekly_goal);
  const preview=document.getElementById('profilePhotoPreview'),fallbackEl=document.getElementById('profilePhotoFallback'),side=document.getElementById('sideAvatar');
  if(profile.avatar_url){
    if(preview){preview.src=profile.avatar_url;preview.style.display='block';}
    if(fallbackEl)fallbackEl.style.display='none';
    if(side){side.innerHTML='';const img=document.createElement('img');img.className='avatar-image';img.src=profile.avatar_url;img.alt='';side.appendChild(img);}
  }else{
    if(preview)preview.style.display='none';
    if(fallbackEl){fallbackEl.style.display='grid';fallbackEl.textContent=name.split(/\s+/).map(x=>x[0]).join('').slice(0,2).toUpperCase();}
    if(side)side.textContent=name.charAt(0).toUpperCase();
  }
  const check=await lucidSupabase.rpc('is_lucid_admin'),isAdmin=!check.error&&check.data===true;
  const badge=document.getElementById('profileRoleBadge');if(badge)badge.textContent=isAdmin?'Administrator':'Learner';
  setText('profileRoleText',isAdmin?'Administrator access enabled':'Learner account');
  setText('sideProfileRole',isAdmin?'Administrator · Lucid':'Learner · Lucid');
  const panel=document.getElementById('adminConsole');if(panel)panel.style.display=isAdmin?'block':'none';
  if(isAdmin)await window.loadLucidAdminStats();
  await window.loadLucidLeaderboard();
};
window.saveLearnerProfile = async function(){
  if(!lucidSession||!lucidSession.user)throw new Error('Sign in first.');
  const status=document.getElementById('profileSaveStatus');if(status)status.textContent='Saving…';
  const user=lucidSession.user,name=document.getElementById('profileNameInput').value.trim(),bio=document.getElementById('profileBioInput').value.trim();
  if(!name){if(status)status.textContent='Display name is required.';return;}
  try{
    const file=document.getElementById('profilePhotoInput').files[0],update={display_name:name,bio:bio,updated_at:new Date().toISOString()};
    if(file){
      if(['image/jpeg','image/png','image/webp'].indexOf(file.type)<0||file.size>5*1024*1024)throw new Error('Choose JPG, PNG or WebP under 5 MB.');
      const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg',path=user.id+'/'+crypto.randomUUID()+'.'+ext;
      const up=await lucidSupabase.storage.from('learner-avatars').upload(path,file,{contentType:file.type,upsert:false});
      if(up.error)throw up.error;
      update.avatar_url=lucidSupabase.storage.from('learner-avatars').getPublicUrl(path).data.publicUrl;
    }
    const saved=await lucidSupabase.from('profiles').update(update).eq('id',user.id);if(saved.error)throw saved.error;
    if(status)status.textContent='Profile saved.';
    await window.loadLucidProfile();showToast('Learner profile updated.','✓');
  }catch(error){if(status)status.textContent='Could not save: '+error.message;showToast('Profile update failed: '+error.message,'⚠');}
};
window.loadLucidAdminStats = async function(){
  const status=document.getElementById('adminStatsStatus');if(status)status.textContent='Loading administrator metrics…';
  const {data,error}=await lucidSupabase.rpc('get_lucid_admin_stats');
  if(error){if(status)status.textContent='Admin metrics unavailable: '+error.message;return;}
  const pairs={adminLearners:'learners',adminResources:'resources',adminQuizzes:'quizzes',adminAttempts:'quiz_attempts'};
  Object.keys(pairs).forEach(id=>{const el=document.getElementById(id);if(el)el.textContent=Number(data[pairs[id]]||0).toLocaleString();});
  if(status)status.textContent='Server-verified administrator access.';
};
window.uploadLucidPdf = async function(file,catalogueId){
  if(!lucidSession||!lucidSession.user)throw new Error('Please sign in before uploading.');
  if(!file||file.type!=='application/pdf')throw new Error('Only PDF files are supported.');
  if(file.size>25*1024*1024)throw new Error('PDF must be 25 MB or smaller.');
  if(!window.pdfjsLib)throw new Error('PDF text reader failed to load. Refresh and try again.');
  const user=lucidSession.user,arrayBuffer=await file.arrayBuffer(),pdf=await window.pdfjsLib.getDocument({data:arrayBuffer}).promise;
  if(pdf.numPages>500)throw new Error('This PDF has more than 500 pages. Split it into smaller files.');
  const pages=[];let totalChars=0;
  for(let n=1;n<=pdf.numPages;n++){
    const page=await pdf.getPage(n),content=await page.getTextContent();
    const pageText=content.items.map(x=>(x.str||'')+(x.hasEOL?'\n':' ')).join('').replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
    totalChars+=pageText.length;if(totalChars>1800000)throw new Error('Extracted text exceeds 1.8 million characters. Split this PDF into smaller files.');
    pages.push({page_number:n,text_content:pageText,metadata:{source:'pdfjs-client-extraction'}});
  }
  const safe=file.name.normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g,'_').slice(-100)||'document.pdf';
  const path=user.id+'/'+crypto.randomUUID()+'-'+safe,title=file.name.replace(/\.pdf$/i,'');
  let resourceId=null,uploaded=false;
  try{
    const created=await lucidSupabase.from('lucid_resources').insert({
      owner_id:user.id,type:'pdf',title:title,mime_type:'application/pdf',
      metadata:{original_name:file.name,page_count:pdf.numPages,extracted_text_chars:totalChars,extraction_method:'pdfjs'},
      processing_status:totalChars?'indexed':'needs_ocr'
    }).select().single();
    if(created.error)throw created.error;resourceId=created.data.id;
    const up=await lucidSupabase.storage.from('learning-assets').upload(path,file,{contentType:'application/pdf',upsert:false});
    if(up.error)throw up.error;uploaded=true;
    const fileRow=await lucidSupabase.from('resource_files').insert({resource_id:resourceId,storage_bucket:'learning-assets',storage_path:path,byte_size:file.size,original_name:file.name,mime_type:'application/pdf'});
    if(fileRow.error)throw fileRow.error;
    if(catalogueId){const linked=await lucidSupabase.from('catalogue_resources').insert({catalogue_id:catalogueId,resource_id:resourceId,order_index:0,status:'active'});if(linked.error)throw linked.error;}
    for(let i=0;i<pages.length;i+=40){
      const batch=pages.slice(i,i+40).map(row=>Object.assign({resource_id:resourceId},row));
      const inserted=await lucidSupabase.from('resource_pages').insert(batch);if(inserted.error)throw inserted.error;
    }
    const journey=await lucidSupabase.from('learning_journeys').insert({owner_id:user.id,catalogue_id:catalogueId||null,resource_id:resourceId,position:{page:1},last_activity_at:new Date().toISOString()});
    if(journey.error)console.warn('Resource saved, but learning journey initialization failed:',journey.error.message);
    return {resource:{id:resourceId,title:title},pageCount:pdf.numPages,extractedPages:pages.filter(p=>p.text_content).length,extractedChars:totalChars};
  }catch(error){
    if(resourceId){
      await lucidSupabase.from('resource_pages').delete().eq('resource_id',resourceId);
      await lucidSupabase.from('resource_files').delete().eq('resource_id',resourceId);
      await lucidSupabase.from('lucid_resources').delete().eq('id',resourceId);
    }
    if(uploaded)await lucidSupabase.storage.from('learning-assets').remove([path]);
    throw error;
  }
};
window.getLucidResourcePages = async function(resourceId,options={}){
  if(!lucidSession?.user||!resourceId)throw new Error('Sign in and choose a source PDF.');
  if(options.page){
    const {data,error}=await lucidSupabase.from('resource_pages').select('page_number,text_content').eq('resource_id',resourceId).eq('page_number',Number(options.page)).limit(1);
    if(error)throw error;return data||[];
  }
  if(options.sampleCount){
    // Fetch only the small page-number index, then retrieve text for randomly selected pages.
    const {data:index,error:indexError}=await lucidSupabase.from('resource_pages').select('page_number').eq('resource_id',resourceId).order('page_number',{ascending:true}).range(0,1999);
    if(indexError)throw indexError;
    const pageNumbers=(index||[]).map(x=>Number(x.page_number)).filter(Number.isFinite);
    if(!pageNumbers.length)return [];
    const shuffled=pageNumbers.slice();
    for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}
    const chosen=shuffled.slice(0,Math.min(Math.max(1,Number(options.sampleCount)||6),pageNumbers.length)).sort((a,b)=>a-b);
    const {data,error}=await lucidSupabase.from('resource_pages').select('page_number,text_content').eq('resource_id',resourceId).in('page_number',chosen).order('page_number',{ascending:true});
    if(error)throw error;return data||[];
  }
  const {data,error}=await lucidSupabase.from('resource_pages').select('page_number,text_content').eq('resource_id',resourceId).order('page_number',{ascending:true}).range(0,499);
  if(error)throw error;return data||[];
};
window.loadLucidGoals = async function(){
  if(!lucidSession?.user)return [];
  const uid=lucidSession.user.id;
  const {data,error}=await lucidSupabase.from('learning_goals').select('id,title,description,target_type,target_value,deadline,status,created_at,completed_at').eq('owner_id',uid).order('created_at',{ascending:false});
  if(error)throw error;
  const goals=data||[],list=document.getElementById('goalList');
  const [resourceProgress,resources,mastery,sessions,videoSessions,attempts]=await Promise.all([
    lucidSupabase.from('resource_item_progress').select('resource_id,item_key').eq('user_id',uid).eq('completed',true).limit(5000),
    lucidSupabase.from('lucid_resources').select('id,type,metadata').eq('owner_id',uid).limit(2000),
    lucidSupabase.from('concept_mastery').select('mastery').eq('user_id',uid).limit(1000),
    lucidSupabase.from('reading_sessions').select('active_seconds').eq('user_id',uid).limit(1000),
    lucidSupabase.from('video_sessions').select('resource_id,active_seconds,completed').eq('user_id',uid).limit(2000),
    lucidSupabase.from('quiz_attempts').select('score,max_score').eq('user_id',uid).not('completed_at','is',null).limit(500)
  ]);
  for(const result of [resourceProgress,resources,mastery,sessions,videoSessions,attempts])if(result.error)throw result.error;
  const progressCounts=new Map();(resourceProgress.data||[]).filter(x=>String(x.item_key||'').startsWith('page:')).forEach(x=>progressCounts.set(x.resource_id,(progressCounts.get(x.resource_id)||0)+1));
  const completedPdfs=(resources.data||[]).filter(r=>r.type==='pdf'&&Number(r.metadata?.page_count)>0&&(progressCounts.get(r.id)||0)>=Number(r.metadata.page_count)).length;
  const completedVideos=new Set((videoSessions.data||[]).filter(x=>x.completed).map(x=>x.resource_id).filter(Boolean)).size;
  const completedResources=completedPdfs+completedVideos;
  const masteryRows=mastery.data||[],avgMastery=masteryRows.length?masteryRows.reduce((s,x)=>s+(Number(x.mastery)||0),0)/masteryRows.length:0;
  const focusHours=((sessions.data||[]).reduce((s,x)=>s+(Number(x.active_seconds)||0),0)+(videoSessions.data||[]).reduce((s,x)=>s+(Number(x.active_seconds)||0),0))/3600;
  const attemptRows=attempts.data||[],quizAccuracy=attemptRows.length?attemptRows.reduce((s,x)=>s+(Number(x.max_score)>0?Number(x.score)/Number(x.max_score)*100:0),0)/attemptRows.length:0;
  const currentByType={resource_completion:completedResources,mastery_target:avgMastery,focus_hours:focusHours,quiz_accuracy:quizAccuracy};
  const unitByType={resource_completion:'resources',mastery_target:'%',focus_hours:'hours',quiz_accuracy:'%'};
  if(list){
    list.innerHTML='';
    if(!goals.length){list.innerHTML='<p class="muted small-text">No goals yet. Add a target to give your learning a measurable direction.</p>';}
    goals.forEach(goal=>{
      const item=document.createElement('div');item.className='goal-item'+(goal.status==='completed'?' done':'');
      const check=document.createElement('button');check.type='button';check.className='goal-check'+(goal.status==='completed'?' checked':'');check.textContent=goal.status==='completed'?'✓':'';check.disabled=goal.status==='completed';check.title=goal.status==='completed'?'Completed':'Mark goal complete';check.onclick=()=>window.completeLucidGoal(goal.id);
      const body=document.createElement('div');body.style.flex='1';
      const title=document.createElement('strong');title.textContent=goal.title;
      const meta=document.createElement('div');meta.className='muted small-text';
      const current=Number(currentByType[goal.target_type]||0),target=Number(goal.target_value||0),unit=unitByType[goal.target_type]||'';
      const currentLabel=goal.target_value?('Progress: '+(goal.target_type==='focus_hours'?current.toFixed(1):Math.round(current))+' / '+target+' '+unit):goal.target_type?.replaceAll('_',' ');
      meta.textContent=[currentLabel,goal.deadline?'Due '+new Date(goal.deadline).toLocaleDateString():null].filter(Boolean).join(' · ')||'Personal learning goal';
      body.append(title,meta);
      if(target>0&&unitByType[goal.target_type]){
        const pct=Math.max(0,Math.min(100,current/target*100)),track=document.createElement('div');track.className='progress-track';track.style.marginTop='6px';
        const fill=document.createElement('span');fill.className='progress-fill';fill.style.width=pct+'%';track.appendChild(fill);body.appendChild(track);
      }
      const tag=document.createElement('span');tag.className='tag';tag.textContent=goal.status==='completed'?'Completed':'Active';
      item.append(check,body,tag);list.appendChild(item);
    });
  }
  return goals;
};
window.createLucidGoal = async function(input){
  if(!lucidSession?.user)throw new Error('Sign in to save a goal.');
  const row={owner_id:lucidSession.user.id,title:String(input.title||'').trim(),description:input.description||null,target_type:input.target_type||'milestone',target_value:input.target_value||null,deadline:input.deadline?new Date(input.deadline+'T23:59:59').toISOString():null,status:'active'};
  if(!row.title)throw new Error('Enter a goal title.');
  const {data,error}=await lucidSupabase.from('learning_goals').insert(row).select('id,title,description,target_type,target_value,deadline,status,created_at,completed_at').single();
  if(error)throw error;await window.loadLucidGoals();return data;
};
window.completeLucidGoal = async function(id){
  if(!lucidSession?.user)throw new Error('Sign in to update a goal.');
  const {error}=await lucidSupabase.from('learning_goals').update({status:'completed',completed_at:new Date().toISOString()}).eq('id',id).eq('owner_id',lucidSession.user.id);
  if(error)throw error;await window.loadLucidGoals();
};
window.loadLucidAchievements = async function(){
  if(!lucidSession?.user)return [];
  const uid=lucidSession.user.id;
  const {data:allBadges,error:badgeError}=await lucidSupabase.from('badges').select('id,slug,name,family,description,rule').order('family').order('name');
  if(badgeError)throw badgeError;
  const badges=(allBadges||[]).filter(b=>b.family!=='collaboration'&&b.slug!=='streak-100');
  const [xp,sessions,resourceProgress,resources,videoSessions,attempts]=await Promise.all([
    lucidSupabase.from('user_xp').select('streak_days').eq('user_id',uid).maybeSingle(),
    lucidSupabase.from('reading_sessions').select('id,active_seconds,pages_completed').eq('user_id',uid).limit(1000),
    lucidSupabase.from('resource_item_progress').select('resource_id,item_key').eq('user_id',uid).eq('completed',true).limit(5000),
    lucidSupabase.from('lucid_resources').select('id,type,metadata').eq('owner_id',uid).limit(2000),
    lucidSupabase.from('video_sessions').select('resource_id,completed').eq('user_id',uid).eq('completed',true).limit(2000),
    lucidSupabase.from('quiz_attempts').select('id').eq('user_id',uid).limit(5000)
  ]);
  for(const result of [sessions,resourceProgress,resources,videoSessions,attempts])if(result.error)throw result.error;
  const attemptIds=(attempts.data||[]).map(x=>x.id);
  let answerCount=0;
  if(attemptIds.length){
    const {count,error}=await lucidSupabase.from('quiz_answers').select('id',{count:'exact',head:true}).in('attempt_id',attemptIds);
    if(error)throw error;
    answerCount=Number(count||0);
  }
  const sessionsRows=sessions.data||[];
  const progressRows=resourceProgress.data||[];
  const progressCounts=new Map();
  progressRows.filter(x=>String(x.item_key||'').startsWith('page:')).forEach(x=>progressCounts.set(x.resource_id,(progressCounts.get(x.resource_id)||0)+1));
  const completedPdfs=(resources.data||[]).filter(r=>r.type==='pdf'&&Number(r.metadata?.page_count)>0&&(progressCounts.get(r.id)||0)>=Number(r.metadata.page_count)).length;
  const completedVideos=new Set((videoSessions.data||[]).map(x=>x.resource_id).filter(Boolean)).size;
  const evidence={
    completion:completedPdfs+completedVideos,
    consistency:Number(xp.data?.streak_days||0),
    deep_work:sessionsRows.filter(x=>Number(x.active_seconds)>=1500).length,
    practice:answerCount,
    reading:sessionsRows.reduce((sum,x)=>sum+(Number(x.pages_completed)||0),0)
  };
  const {data:earnedBefore,error:earnedError}=await lucidSupabase.from('user_badges').select('badge_id,awarded_at,metadata').eq('user_id',uid).order('awarded_at',{ascending:false});
  if(earnedError)throw earnedError;
  const already=new Set((earnedBefore||[]).map(x=>x.badge_id));
  const newAwards=badges.filter(b=>!already.has(b.id)).filter(b=>{
    const threshold=Number(Object.values(b.rule||{})[0])||0;
    return threshold>0&&Number(evidence[b.family]||0)>=threshold;
  }).map(b=>({user_id:uid,badge_id:b.id,metadata:{evidence:Number(evidence[b.family]||0),rule:b.rule||{},source:'learning_activity'}}));
  if(newAwards.length){
    const awardResult=await lucidSupabase.from('user_badges').upsert(newAwards,{onConflict:'user_id,badge_id',ignoreDuplicates:true});
    if(awardResult.error)throw awardResult.error;
  }
  const {data:earned,error}=await lucidSupabase.from('user_badges').select('badge_id,awarded_at,metadata').eq('user_id',uid).order('awarded_at',{ascending:false});
  if(error)throw error;
  const earnedMap=new Map((earned||[]).map(x=>[x.badge_id,x]));
  const earnedBadges=badges.filter(b=>earnedMap.has(b.id));
  const icon={completion:'📚',consistency:'🔥',deep_work:'⚡',practice:'🧠',reading:'📖'};
  const grid=document.getElementById('rewardGrid');
  if(grid){
    grid.innerHTML='';
    if(!earnedBadges.length){
      const empty=document.createElement('p');
      empty.className='muted small-text';
      empty.textContent='No milestones earned yet. Keep learning; badges unlock automatically from your recorded activity.';
      grid.appendChild(empty);
    }else{
      earnedBadges.forEach(badge=>{
        const record=earnedMap.get(badge.id),card=document.createElement('article');
        card.className='card card-padding';
        const emblem=document.createElement('div');emblem.className='reward-badge';emblem.textContent=icon[badge.family]||'✦';
        const title=document.createElement('h3');title.style.marginTop='13px';title.textContent=badge.name;
        const desc=document.createElement('p');desc.className='muted small-text';desc.textContent=badge.description;
        const tag=document.createElement('span');tag.className='tag';tag.style.marginTop='8px';tag.textContent='Earned '+new Date(record.awarded_at).toLocaleDateString();
        card.append(emblem,title,desc,tag);grid.appendChild(card);
      });
    }
  }
  const earnedCount=document.getElementById('earnedBadgeCount');
  if(earnedCount)earnedCount.textContent=earnedBadges.length+' earned';
  return {earned:earned||[],badges,evidence};
};
window.saveLucidQuiz = async function(input){
  if(!lucidSession?.user)throw new Error('Sign in to save quiz history.');
  const questions=(input.questions||[]).map(q=>({prompt:String(q.prompt||q.q||'').trim(),options:q.options||q.opts||[],answer_index:Number(q.answer_index??q.ans),explanation:String(q.explanation||''),type:q.type||input.format||'mcq',concept_key:String(q.concept_key||q.conceptKey||'').trim()}));
  if(!questions.length||questions.some(q=>!q.prompt||!Array.isArray(q.options)||q.options.length<2||q.options.length>6||!Number.isInteger(q.answer_index)||q.answer_index<0||q.answer_index>=q.options.length))throw new Error('Quiz validation failed before saving.');
  const resourceIds=Array.from(new Set(input.resourceIds||[input.resourceId].filter(Boolean)));
  const {data:quizId,error}=await lucidSupabase.rpc('save_lucid_quiz',{p_quiz:{title:input.title||'Practice quiz',resource_id:input.resourceId||null,resource_ids:resourceIds,catalogue_id:input.catalogueId||null,quiz_type:input.format||'mcq',difficulty:input.difficulty||'Balanced',source_context:{coverage:input.coverage||'whole',instructions:input.instructions||'',source_title:input.sourceTitle||'',source_resource_ids:resourceIds,question_count:questions.length},questions}});
  if(error)throw new Error('Atomic quiz save failed: '+error.message);if(!quizId)throw new Error('Supabase did not return a saved quiz ID.');
  const {data:saved,error:readError}=await lucidSupabase.from('questions').select('id,order_index,concept_id').eq('quiz_id',quizId).order('order_index',{ascending:true});
  if(readError)throw new Error('Quiz saved, but its question IDs could not be loaded: '+readError.message);if(!saved||saved.length!==questions.length)throw new Error('Quiz saved with an unexpected question count. Refresh the saved quiz library before retrying.');
  window.currentGeneratedQuestionIds=saved.map(x=>x.id);window.currentGeneratedConceptIds=saved.map(x=>x.concept_id||null);return quizId;
};

window.loadLucidLearningProfile = async function(){
  if(!lucidSession?.user)return null;
  const uid=lucidSession.user.id;
  const [mastery,attempts,sessions]=await Promise.all([
    lucidSupabase.from('concept_mastery').select('concept_id,mastery,recall,application,updated_at').eq('user_id',uid).order('mastery',{ascending:true}).limit(100),
    lucidSupabase.from('quiz_attempts').select('score,max_score,completed_at',{count:'exact'}).eq('user_id',uid).not('completed_at','is',null).order('completed_at',{ascending:false}).limit(20),
    lucidSupabase.from('reading_sessions').select('active_seconds,started_at,ended_at').eq('user_id',uid).order('started_at',{ascending:false}).limit(30)
  ]);
  for(const x of [mastery,attempts,sessions])if(x.error)throw x.error;
  const conceptIds=(mastery.data||[]).map(x=>x.concept_id);
  let concepts=[];
  if(conceptIds.length){const result=await lucidSupabase.from('concepts').select('id,title,normalized_key').in('id',conceptIds);if(!result.error)concepts=result.data||[];}
  const names=new Map(concepts.map(x=>[x.id,x.title||x.name||'Concept']));
  const toPct=value=>{const n=Number(value)||0;return Math.max(0,Math.min(100,n<=1?n*100:n));};
  const weak=(mastery.data||[]).map(x=>({name:names.get(x.concept_id)||'Concept',mastery:toPct(x.mastery),recall:toPct(x.recall),application:toPct(x.application),updated_at:x.updated_at}));
  const completedAttempts=attempts.data||[],avgAccuracy=completedAttempts.length?Math.round(completedAttempts.reduce((sum,x)=>sum+(Number(x.max_score)>0?Number(x.score)/Number(x.max_score)*100:0),0)/completedAttempts.length):null;
  const totalFocusSeconds=(sessions.data||[]).reduce((sum,x)=>sum+(Number(x.active_seconds)||0),0);
  const profile={weakConcepts:weak.filter(x=>x.mastery<70),strongConcepts:weak.filter(x=>x.mastery>=80),allConcepts:weak,averageQuizAccuracy:avgAccuracy,completedQuizzes:attempts.count??completedAttempts.length,recentSessions:(sessions.data||[]).length,totalFocusMinutes:Math.round(totalFocusSeconds/60)};
  window.currentLucidLearningProfile=profile;
  const masteryChart=document.getElementById('analyticsMasteryChart');
  if(masteryChart){
    masteryChart.innerHTML='';
    if(!weak.length){
      masteryChart.textContent='No concept-level evidence recorded yet. Complete source-based quizzes or recall checks to populate this chart.';
    }else{
      const metrics=[['Mastery','mastery'],['Recall','recall'],['Application','application']];
      weak.slice(0,10).forEach(item=>{
        const group=document.createElement('div');group.style.cssText='display:grid;grid-template-columns:minmax(110px,1fr) 3fr;gap:12px;align-items:center;margin:10px 0;';
        const name=document.createElement('strong');name.className='small-text';name.textContent=item.name;group.appendChild(name);
        const bars=document.createElement('div');bars.style.cssText='display:grid;gap:5px;';
        metrics.forEach(([label,key])=>{
          const line=document.createElement('div');line.style.cssText='display:grid;grid-template-columns:78px 1fr 38px;gap:8px;align-items:center;';
          const caption=document.createElement('span');caption.className='muted small-text';caption.textContent=label;
          const track=document.createElement('div');track.className='progress-track';track.style.height='7px';
          const fill=document.createElement('span');fill.className='progress-fill'+(key==='application'?' gold':'');const value=Math.max(0,Math.min(100,Number(item[key])||0));fill.style.width=value+'%';track.appendChild(fill);
          const pct=document.createElement('span');pct.className='muted small-text';pct.textContent=Math.round(value)+'%';
          line.append(caption,track,pct);bars.appendChild(line);
        });
        group.append(name,bars);masteryChart.appendChild(group);
      });
    }
  }
  const savedInsight=typeof state!=='undefined'?state.generatedInsights:null;
  const insightPanel=document.getElementById('analyticsAIInsight');
  const insightStatus=document.getElementById('analyticsAIInsightStatus');
  if(savedInsight?.text&&insightPanel&&insightPanel.textContent.startsWith('Generate an insight')){
    insightPanel.textContent=savedInsight.text;
    if(insightStatus)insightStatus.textContent='Saved insight · '+new Date(savedInsight.generatedAt).toLocaleString()+' · '+(savedInsight.provider==='ollama'?'Local Ollama':savedInsight.provider==='cloud-fallback'?'Cloud fallback':'AI');
  }
  const analyticsMastery=document.getElementById('analyticsMastery');
  if(analyticsMastery){
    analyticsMastery.innerHTML='';
    if(!weak.length)analyticsMastery.innerHTML='<p class="muted small-text">No concept mastery evidence has been recorded yet. Complete a source-based quiz or oral recall check.</p>';
    weak.forEach(item=>{
      const row=document.createElement('div');row.className='mastery-bar-row';
      const label=document.createElement('span');label.className='label';label.textContent=item.name;
      const track=document.createElement('div');track.className='progress-track';
      const fill=document.createElement('span');fill.className='progress-fill';fill.style.width=item.mastery+'%';track.appendChild(fill);
      const value=document.createElement('span');value.className='mastery-pct';value.textContent=Math.round(item.mastery)+'%';
      row.append(label,track,value);analyticsMastery.appendChild(row);
    });
  }
  const learningProfile=document.getElementById('analyticsLearningProfile');
  if(learningProfile){
    learningProfile.innerHTML='';
    const cards=[
      {label:'Quiz accuracy',value:avgAccuracy===null?'—':avgAccuracy+'%',detail:'From '+completedAttempts.length+' completed quiz attempts'},
      {label:'Completed quizzes',value:String(completedAttempts.length),detail:'Saved, completed attempts'},
      {label:'Recorded focus',value:Math.round(totalFocusSeconds/60)+'m',detail:'Across '+(sessions.data||[]).length+' recent reading sessions'}
    ];
    cards.forEach(item=>{const card=document.createElement('div');card.className='card card-padding';const kicker=document.createElement('div');kicker.className='kicker';kicker.textContent=item.label;const value=document.createElement('h3');value.style.cssText="font-family:'DM Serif Display',serif;font-size:22px;font-weight:400;margin-top:8px;";value.textContent=item.value;const detail=document.createElement('p');detail.className='muted small-text';detail.textContent=item.detail;card.append(kicker,value,detail);learningProfile.appendChild(card);});
  }
  const recommendation=document.getElementById('analyticsRecommendation');
  if(recommendation){
    recommendation.innerHTML='';
    const text=document.createElement('p');text.className='muted small-text';
    text.textContent=weak.length?'Your lowest measured concept is '+weak[0].name+' at '+Math.round(weak[0].mastery)+'%. Select a related PDF in Practice Centre to generate remedial questions.':'Lucid has not recorded enough concept mastery evidence to make a personalized recommendation yet.';
    recommendation.appendChild(text);
    if(weak.length){const button=document.createElement('button');button.className='primary-button btn-sm';button.textContent='Practise '+weak[0].name;button.onclick=()=>window.practiceWeak(weak[0].name);recommendation.appendChild(button);}
  }
  const focusSummary=document.getElementById('lbFocusSummary');if(focusSummary)focusSummary.textContent='You recorded '+Math.round(totalFocusSeconds/60)+' minutes across your last '+(sessions.data||[]).length+' reading sessions. This is your personal focus record, not a group ranking.';
  const resourceTag=document.getElementById('aiCurrentResource');if(resourceTag)resourceTag.textContent=state.currentVideoContext?.title||state.currentResourceTitle||'No resource selected';
  const pageTag=document.getElementById('aiCurrentPage');if(pageTag)pageTag.textContent=state.currentVideoContext?'Video transcript context':(state.currentResourceId?'PDF page '+(state.currentResourcePage||1):'No page context');
  const recallTag=document.getElementById('aiRecallEvidence');if(recallTag)recallTag.textContent=weak.length?'Avg recall: '+Math.round(weak.reduce((sum,x)=>sum+x.recall,0)/weak.length)+'%':'Recall: not measured';
  const weakTag=document.getElementById('aiWeakArea');if(weakTag)weakTag.textContent=weak[0]?'Weak: '+weak[0].name:'Weak area: not measured';
  const panel=document.getElementById('aiImprovementPanel');
  if(panel){
    panel.innerHTML='';
    const p=document.createElement('p');p.className='muted small-text';p.textContent=weak.length?'Lowest measured mastery areas from your saved concept evidence:':'No concept mastery evidence has been recorded yet. Complete a source-based quiz or recall check to build your learning profile.';
    panel.appendChild(p);
    weak.slice(0,4).forEach(x=>{const line=document.createElement('div');line.className='mastery-bar-row';const label=document.createElement('span');label.className='label';label.textContent=x.name;const track=document.createElement('div');track.className='progress-track';const fill=document.createElement('span');fill.className='progress-fill gold';fill.style.width=Math.max(0,Math.min(100,x.mastery))+'%';track.appendChild(fill);const value=document.createElement('span');value.className='mastery-pct';value.textContent=Math.round(x.mastery)+'%';line.append(label,track,value);panel.appendChild(line);});
  }
  if(window.renderLucidWeakAreas)window.renderLucidWeakAreas(profile);
  return profile;
};

window.generateLucidProgressInsight = async function(){
  const panel=document.getElementById('analyticsAIInsight');
  const status=document.getElementById('analyticsAIInsightStatus');
  const button=document.getElementById('analyticsAIInsightButton');
  if(!panel)return;
  if(status)status.textContent='Reading your recorded learning evidence…';
  if(button){button.disabled=true;button.textContent='Generating…';}
  panel.textContent='';
  try{
    const profile=await window.loadLucidLearningProfile();
    const request='Analyze my progress using only the learner progress context you have. Give: (1) a concise overall assessment, (2) measured strengths, (3) weak concepts with their actual mastery/recall/application values, (4) one practical next action. Mention sample size and missing evidence. Do not invent page counts, study hours, or trends.';
    const response=await window.invokeLucidAgentLocalFirst({
      action:'home_chat',
      request,
      preferred_name:typeof state!=='undefined'?String(state.preferences?.name||'').trim():null
    });
    const insight=String(response.text||response.result?.text||'').trim();
    if(!insight)throw new Error('The AI returned an empty insight.');
    panel.textContent=insight;
    if(typeof state!=='undefined'){
      state.generatedInsights={text:insight,generatedAt:new Date().toISOString(),provider:response.provider||'unknown',model:response.model||null};
      if(typeof saveState==='function')saveState();
    }
    if(status)status.textContent='Generated '+new Date().toLocaleString()+' · '+(response.provider==='ollama'?'Local Ollama':response.provider==='cloud-fallback'?'Cloud fallback':'AI');
  }catch(error){
    panel.textContent='Could not generate insights: '+(error?.message||'Unknown error');
    if(status)status.textContent='Generation failed. Check your sign-in and local AI bridge.';
  }finally{
    if(button){button.disabled=false;button.textContent='Generate AI insights';}
  }
};

window.generateLucidImprovementPlan = async function(){
  const status=document.getElementById('aiImprovementStatus');if(status)status.textContent='Analysing your saved learning evidence…';
  try{
    const profile=await window.loadLucidLearningProfile();
    const data=await window.callLearningEngine('analyze_pattern','Identify the highest-impact improvements for this learner. Give specific actions based only on the evidence.',profile||{});
    const patterns=data.result?.patterns||[];
    const panel=document.getElementById('aiImprovementPlan');if(panel){panel.innerHTML='';if(!patterns.length)throw new Error('The model did not return an improvement plan.');patterns.forEach(item=>{const card=document.createElement('div');card.className='note';const title=document.createElement('strong');title.textContent=item.pattern_key||item.dimension||'Suggested improvement';const desc=document.createElement('p');desc.className='muted small-text';desc.textContent=item.adaptive_response||item.reason||'Review the related learning evidence.';card.append(title,desc);panel.appendChild(card);});}
    if(status)status.textContent='Recommendations generated from your saved progress.';
    return patterns;
  }catch(error){if(status)status.textContent='Could not generate recommendations: '+error.message;throw error;}
};
window.loadLucidAnnotations = async function(resourceId){
  if(!lucidSession?.user||!resourceId)return [];
  const {data,error}=await lucidSupabase.from('annotations').select('id,text,note,color,page,created_at').eq('user_id',lucidSession.user.id).eq('book_id',String(resourceId)).order('created_at',{ascending:true});
  if(error)throw error;return data||[];
};
window.saveLucidAnnotation = async function(input){
  if(!lucidSession?.user)throw new Error('Sign in to save annotations.');
  if(!input?.resourceId)throw new Error('Open a PDF before saving a page annotation.');
  const row={id:crypto.randomUUID(),user_id:lucidSession.user.id,book_id:String(input.resourceId),text:String(input.text||''),note:String(input.text||''),color:String(input.color||'yellow'),page:Math.max(1,Number(input.page)||1)};
  const {data,error}=await lucidSupabase.from('annotations').insert(row).select('id,text,note,color,page,created_at').single();
  if(error)throw error;return data;
};
window.deleteLucidAnnotation = async function(id){
  if(!lucidSession?.user||!id)return;
  const {error}=await lucidSupabase.from('annotations').delete().eq('id',id).eq('user_id',lucidSession.user.id);
  if(error)throw error;
};
window.createLucidCatalogue = async function(input){
  if(!lucidSession?.user)throw new Error('Sign in first.');
  const {data,error}=await lucidSupabase.from('catalogues').insert({owner_id:lucidSession.user.id,title:input.title,description:input.description||null,icon:input.icon||'📁'}).select('id,title,description,icon').single();
  if(error)throw error;return data;
};
window.removeLucidResourceFromCatalogue = async function(resourceId,catalogueId){
  if(!lucidSession?.user)throw new Error('Sign in first.');
  if(!resourceId||!catalogueId)throw new Error('Missing resource or catalogue.');
  const owned=await lucidSupabase.from('lucid_resources').select('id').eq('id',resourceId).eq('owner_id',lucidSession.user.id).maybeSingle();
  if(owned.error)throw owned.error;
  if(!owned.data)throw new Error('Resource not found in your library.');
  const removed=await lucidSupabase.from('catalogue_resources').delete().eq('resource_id',resourceId).eq('catalogue_id',catalogueId);
  if(removed.error)throw removed.error;
  await window.loadLucidCatalogues();
  await window.openLucidCatalogue(catalogueId);
  return true;
};
window.removeSelectedLucidResourcesFromCatalogue = async function(catalogueId,resourceIds){
  if(!lucidSession?.user)throw new Error('Sign in first.');
  const ids=[...new Set((resourceIds||[]).filter(Boolean))];
  if(!catalogueId||!ids.length)throw new Error('Select at least one resource.');
  const owned=await lucidSupabase.from('lucid_resources').select('id').eq('owner_id',lucidSession.user.id).in('id',ids);
  if(owned.error)throw owned.error;
  const ownedIds=(owned.data||[]).map(row=>row.id);
  if(ownedIds.length!==ids.length)throw new Error('One or more selected resources are not in your library. Nothing was removed.');
  const removed=await lucidSupabase.from('catalogue_resources').delete().eq('catalogue_id',catalogueId).in('resource_id',ids);
  if(removed.error)throw removed.error;
  await window.loadLucidCatalogues();
  await window.openLucidCatalogue(catalogueId);
  return ids.length;
};
window.deleteLucidCatalogue = async function(catalogueId){
  if(!lucidSession?.user)throw new Error('Sign in first.');
  if(!catalogueId)throw new Error('Missing catalogue.');
  const owned=await lucidSupabase.from('catalogues').select('id,title').eq('id',catalogueId).eq('owner_id',lucidSession.user.id).maybeSingle();
  if(owned.error)throw owned.error;
  if(!owned.data)throw new Error('Catalogue not found or you do not own it.');
  const links=await lucidSupabase.from('catalogue_resources').delete().eq('catalogue_id',catalogueId);
  if(links.error)throw links.error;
  const deleted=await lucidSupabase.from('catalogues').delete().eq('id',catalogueId).eq('owner_id',lucidSession.user.id);
  if(deleted.error)throw deleted.error;
  if(state.selectedCatalogueId===catalogueId){state.selectedCatalogueId=null;saveState();}
  const panel=document.getElementById('catalogueResourcesPanel');
  if(panel)panel.style.display='none';
  await window.loadLucidCatalogues();
  return owned.data.title;
};
window.loadLucidCatalogues = async function(){
  if(!lucidSession?.user)return [];
  const {data:cats,error:catError}=await lucidSupabase.from('catalogues').select('id,title,description,icon,created_at').order('created_at',{ascending:false});
  if(catError)throw catError;
  const {data:resources,error:resourceError}=await lucidSupabase.from('lucid_resources').select('id,title,type,processing_status,metadata,created_at').eq('owner_id',lucidSession.user.id).order('created_at',{ascending:false});
  if(resourceError)throw resourceError;
  const {data:links,error:linkError}=await lucidSupabase.from('catalogue_resources').select('catalogue_id,resource_id,status').eq('status','active');
  if(linkError)throw linkError;
  const {data:progressRows,error:progressError}=await lucidSupabase.from('resource_item_progress').select('resource_id,item_key,position,completed,last_activity_at').eq('user_id',lucidSession.user.id).limit(5000);
  if(progressError)throw progressError;
  const progressByResource=new Map();
  (progressRows||[]).filter(row=>String(row.item_key||'').startsWith('page:')).forEach(row=>{const current=progressByResource.get(row.resource_id)||{completed:0,lastPosition:0,lastActivity:null};if(row.completed)current.completed+=1;current.lastPosition=Math.max(current.lastPosition,Number(row.position)||0);if(!current.lastActivity||new Date(row.last_activity_at)>new Date(current.lastActivity))current.lastActivity=row.last_activity_at;progressByResource.set(row.resource_id,current);});
  const catalogueIdsByResource=new Map();
  (links||[]).forEach(link=>{
    if(!catalogueIdsByResource.has(link.resource_id))catalogueIdsByResource.set(link.resource_id,[]);
    const ids=catalogueIdsByResource.get(link.resource_id);
    if(!ids.includes(link.catalogue_id))ids.push(link.catalogue_id);
  });
  const ownedResourceIds=new Set((resources||[]).map(resource=>resource.id));
  state.uploadedBooks=(resources||[]).map(r=>{
    const catalogueIds=catalogueIdsByResource.get(r.id)||[],progress=progressByResource.get(r.id)||{completed:0,lastPosition:0,lastActivity:null},pages=Number(r.metadata?.page_count||0);
    return {id:r.id,resourceId:r.id,name:r.title,type:r.type,pages,status:r.processing_status,catalogueId:catalogueIds[0]||null,catalogueIds,completedPages:progress.completed,progressPercent:pages?Math.min(100,Math.round(progress.completed/pages*100)):0,lastPosition:progress.lastPosition,lastActivity:progress.lastActivity};
  });
  state.pagesRead=state.uploadedBooks.reduce((sum,item)=>sum+(Number(item.completedPages)||0),0);
  if(typeof renderUploadedBooks==='function')renderUploadedBooks();
  const countByCatalogue=new Map();
  (links||[]).forEach(link=>{
    if(!ownedResourceIds.has(link.resource_id))return;
    if(!countByCatalogue.has(link.catalogue_id))countByCatalogue.set(link.catalogue_id,new Set());
    countByCatalogue.get(link.catalogue_id).add(link.resource_id);
  });
  const grid=document.getElementById('catalogueGrid');
  if(grid){
    grid.innerHTML='';
    if(!(cats||[]).length){grid.innerHTML='<div class="card card-padding muted">No catalogues yet. Create a folder to organize your resources.</div>';}
    (cats||[]).forEach(cat=>{
      const card=document.createElement('article');card.className='catalogue-card card';
      const icon=document.createElement('div');icon.className='cat-icon';icon.textContent=cat.icon||'📁';
      const title=document.createElement('h3');title.style.cssText="font-family:'DM Serif Display',serif;font-size:20px;font-weight:400;";title.textContent=cat.title;
      const desc=document.createElement('p');desc.className='muted small-text';desc.style.marginTop='6px';desc.textContent=cat.description||'A folder for your study resources.';
      const resourceCount=(countByCatalogue.get(cat.id)||new Set()).size;
      const count=document.createElement('p');count.className='cat-meta';count.textContent=resourceCount+' '+(resourceCount===1?'resource':'resources');
      const preview=document.createElement('div');preview.className='cat-resource-preview';
      const previewNames=(links||[]).filter(link=>link.catalogue_id===cat.id&&ownedResourceIds.has(link.resource_id)).map(link=>(resources||[]).find(resource=>resource.id===link.resource_id)?.title).filter(Boolean).slice(0,3);
      if(previewNames.length){preview.textContent=previewNames.join(' · ')+(resourceCount>previewNames.length?' · +'+(resourceCount-previewNames.length)+' more':'');}
      else{preview.textContent='No resources added yet.';}
      const actions=document.createElement('div');actions.style.cssText='display:flex;gap:7px;margin-top:14px;';
      const open=document.createElement('button');open.className='secondary-button btn-sm';open.textContent='View resources';open.onclick=()=>window.openLucidCatalogue(cat.id);
      const add=document.createElement('button');add.className='ghost-button btn-sm';add.textContent='＋ Add resource';add.onclick=()=>{const sel=document.getElementById('uploadCatalogue');if(sel)sel.value=cat.id;openModal('uploadModal');};
      const removeCat=document.createElement('button');removeCat.className='danger-button btn-sm';removeCat.textContent='Delete catalogue';removeCat.onclick=async()=>{if(!confirm('Delete "'+cat.title+'"? Its catalogue links will be removed, but the original resources will remain in My Library.'))return;removeCat.disabled=true;try{await window.deleteLucidCatalogue(cat.id);showToast('Catalogue deleted. Your library resources were kept.','✓');}catch(error){showToast('Could not delete catalogue: '+error.message,'⚠');removeCat.disabled=false;}};
      actions.append(open,add,removeCat);card.append(icon,title,desc,count,preview,actions);grid.appendChild(card);
    });
  }
  const select=document.getElementById('uploadCatalogue');
  if(select){
    const chosen=state.selectedCatalogueId||select.value;
    select.innerHTML='';
    if(!(cats||[]).length){select.add(new Option('Create a catalogue first',''));select.disabled=true;}
    else{select.disabled=false;(cats||[]).forEach(cat=>select.add(new Option(cat.title,cat.id)));if(cats.some(c=>c.id===chosen))select.value=chosen;else select.value=cats[0].id;}
  }
  const videoCatalogueSelects=['uploadYoutubeCatalogue','videoPageCatalogue'].map(id=>document.getElementById(id)).filter(Boolean);
  videoCatalogueSelects.forEach(videoCatalogueSelect=>{
    const chosenVideoCatalogue=state.selectedCatalogueId||videoCatalogueSelect.value;
    videoCatalogueSelect.innerHTML='';videoCatalogueSelect.add(new Option('No catalogue',''));
    (cats||[]).forEach(cat=>videoCatalogueSelect.add(new Option(cat.title,cat.id)));
    videoCatalogueSelect.value=(cats||[]).some(cat=>cat.id===chosenVideoCatalogue)?chosenVideoCatalogue:'';
    videoCatalogueSelect.onchange=()=>{
      state.selectedCatalogueId=videoCatalogueSelect.value||null;
      videoCatalogueSelects.forEach(other=>{if(other!==videoCatalogueSelect)other.value=videoCatalogueSelect.value;});
    };
  });
  state.catalogues=cats||[];
  state.catalogueResourceCounts=Object.fromEntries(Array.from(countByCatalogue.entries()).map(([id,set])=>[id,set.size]));
  if(window.renderLucidDashboardBooks)window.renderLucidDashboardBooks();
  if(window.renderLucidLibraryCatalogues)window.renderLucidLibraryCatalogues();
  return cats||[];
};
window.renderLucidDashboardBooks=function(){
  const grid=document.getElementById('dashboardBooks');if(!grid)return;
  const resources=(state.uploadedBooks||[]).filter(x=>['pdf','video','playlist'].includes(x.type)).slice(0,3);
  grid.innerHTML='';
  if(!resources.length){grid.innerHTML='<p class="muted small-text">No resources yet. Upload a PDF or import a YouTube lesson to start learning.</p>';return;}
  resources.forEach(resource=>{
    const card=document.createElement('article');card.className='book-card card';
    const main=document.createElement('div');main.className='book-main';
    const cover=document.createElement('div');cover.className='book-cover '+(resource.type==='video'?'cover-orange':resource.type==='playlist'?'cover-green':'cover-blue');cover.textContent=resource.type==='pdf'?'PDF':resource.type==='playlist'?'LIST':'▶';
    const info=document.createElement('div');const title=document.createElement('div');title.className='book-title';title.textContent=resource.name||'Untitled resource';
    const meta=document.createElement('div');meta.className='book-author';meta.textContent=resource.type==='pdf'?(resource.pages?resource.pages+' pages · '+(resource.completedPages||0)+' completed ('+(resource.progressPercent||0)+'%)':(resource.status||'saved')):resource.type==='playlist'?'YouTube playlist':'YouTube video';
    info.append(title,meta);main.append(cover,info);
    const footer=document.createElement('div');footer.className='book-footer';const tag=document.createElement('span');tag.className='tag';tag.textContent=resource.status||resource.type;
    const open=document.createElement('button');open.className='primary-button btn-sm';open.textContent='Open →';open.onclick=()=>window.openLucidResource(resource.resourceId||resource.id).catch(error=>showToast('Could not open resource: '+error.message,'⚠'));
    footer.append(tag,open);card.append(main,footer);grid.appendChild(card);
  });
};
window.continueLucidLearning=function(){
  if(state.currentVideoResourceId&&window.selectLucidVideo){openPage('video');window.selectLucidVideo(state.currentVideoResourceId).catch(error=>showToast(error.message,'⚠'));return;}
  if(state.currentResourceId&&window.openLucidResource){window.openLucidResource(state.currentResourceId).catch(error=>showToast(error.message,'⚠'));return;}
  const resource=(state.uploadedBooks||[]).find(x=>x.type==='pdf'||x.type==='video'||x.type==='playlist');
  if(resource){window.openLucidResource(resource.resourceId||resource.id).catch(error=>showToast(error.message,'⚠'));return;}
  openPage('library');
};
window.loadLucidDashboardMetrics=async function(){
  if(!lucidSession?.user)return null;
  const uid=lucidSession.user.id,now=new Date(),today=new Date(now);today.setHours(0,0,0,0);
  const weekStart=new Date(today);weekStart.setDate(today.getDate()-((today.getDay()+6)%7));
  const [profileResult,xpResult,readingResult,videoResult,attemptResult]=await Promise.all([
    lucidSupabase.from('profiles').select('weekly_goal,display_name').eq('id',uid).maybeSingle(),
    lucidSupabase.from('user_xp').select('streak_days').eq('user_id',uid).maybeSingle(),
    lucidSupabase.from('reading_sessions').select('active_seconds,pages_completed,started_at,resource_id').eq('user_id',uid).gte('started_at',weekStart.toISOString()).limit(1000),
    lucidSupabase.from('video_sessions').select('active_seconds,resource_id,completed,started_at').eq('user_id',uid).gte('started_at',weekStart.toISOString()).limit(1000),
    lucidSupabase.from('quiz_attempts').select('id,score,max_score,started_at,completed_at').eq('user_id',uid).gte('started_at',weekStart.toISOString()).not('completed_at','is',null).limit(1000)
  ]);
  for(const result of [profileResult,xpResult,readingResult,videoResult,attemptResult])if(result.error)throw result.error;
  const reading=readingResult.data||[],videos=videoResult.data||[],attempts=attemptResult.data||[];
  const attemptIds=attempts.map(x=>x.id);
  let answerCount=0;
  if(attemptIds.length){const answers=await lucidSupabase.from('quiz_answers').select('id',{count:'exact',head:true}).in('attempt_id',attemptIds);if(answers.error)throw answers.error;answerCount=Number(answers.count||0);}
  const focusSeconds=reading.reduce((sum,x)=>sum+(Number(x.active_seconds)||0),0)+videos.reduce((sum,x)=>sum+(Number(x.active_seconds)||0),0);
  const focusMinutes=Math.round(focusSeconds/60),pages=reading.reduce((sum,x)=>sum+(Number(x.pages_completed)||0),0);
  const watchedVideos=new Set(videos.filter(x=>(Number(x.active_seconds)||0)>0).map(x=>x.resource_id).filter(Boolean)).size;
  const recall=attempts.length?Math.round(attempts.reduce((sum,x)=>sum+(Number(x.max_score)>0?Number(x.score)/Number(x.max_score)*100:0),0)/attempts.length):null;
  const goalMinutes=Math.max(1,Number(profileResult.data?.weekly_goal)||200),percent=Math.max(0,Math.min(100,Math.round(focusMinutes/goalMinutes*100)));
  const streak=Math.max(0,Number(xpResult.data?.streak_days)||0);state.streak=streak;state.weeklyGoal=goalMinutes;
  const formatMinutes=value=>{const n=Math.max(0,Math.round(value)),h=Math.floor(n/60),m=n%60;return h?h+'h '+m+'m':n+'m';};
  const set=(id,value)=>{const el=document.getElementById(id);if(el)el.textContent=value;};
  const setWidth=(id,value)=>{const el=document.getElementById(id);if(el)el.style.width=Math.max(0,Math.min(100,Number(value)||0))+'%';};
  set('focusHours',formatMinutes(focusMinutes));set('weeklyPercent',percent+'%');setWidth('weeklyProgress',percent);set('focusGoalLabel',goalMinutes+' min');
  set('focusLeft',focusMinutes>=goalMinutes?'Weekly target reached':formatMinutes(goalMinutes-focusMinutes)+' left');
  set('streakValue',streak);set('streakSmall',streak);set('streakStatus',streak?'🔥 Active':'No streak');set('streakLabel',streak+' day'+(streak===1?'':'s'));setWidth('streakProgress',Math.min(100,streak/7*100));
  set('statPages',pages.toLocaleString());set('statVideos',watchedVideos.toLocaleString());set('statQuestions',answerCount.toLocaleString());set('statRecall',recall===null?'—':recall+'%');
  set('analyticsFocus',formatMinutes(focusMinutes));set('analyticsPages',pages.toLocaleString());set('analyticsQuestions',answerCount.toLocaleString());set('analyticsRecall',recall===null?'—':recall+'%');
  setWidth('analyticsFocusBar',percent);setWidth('analyticsRecallBar',recall||0);
  const chart=document.getElementById('weeklyFocusChart');
  if(chart){
    const dayNames=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],daily=Array(7).fill(0);
    const dayIndex=date=>{const d=new Date(date),weekday=(d.getDay()+6)%7;return weekday;};
    reading.concat(videos).forEach(row=>{const index=dayIndex(row.started_at);daily[index]+=(Number(row.active_seconds)||0)/60;});
    const max=Math.max(1,...daily);chart.innerHTML='';
    daily.forEach((minutes,index)=>{
      const col=document.createElement('div');col.className='chart-column';
      const bar=document.createElement('span');bar.className='chart-bar'+(index===((now.getDay()+6)%7)?' highlighted':'');bar.style.height=Math.max(minutes>0?2:0,minutes/max*100)+'%';bar.title=Math.round(minutes)+' minutes';
      const label=document.createElement('span');label.textContent=dayNames[index];col.append(bar,label);chart.appendChild(col);
    });
  }
  window.renderLucidDashboardBooks();
  const weak=window.currentLucidLearningProfile?.weakConcepts?.[0],first=(state.uploadedBooks||[]).find(x=>['pdf','video','playlist'].includes(x.type));
  const heroTitle=document.getElementById('heroTitle'),heroDesc=document.getElementById('heroDesc'),heroButton=document.querySelector('#dashboard .hero-card button');
  if(weak){
    if(heroTitle)heroTitle.textContent='Strengthen '+weak.name;
    if(heroDesc)heroDesc.textContent='Your lowest recorded mastery is '+Math.round(weak.mastery)+'%. Practise this concept using one of your saved learning sources.';
    if(heroButton){heroButton.textContent='Practise weak area →';heroButton.onclick=()=>window.practiceWeak(weak.name);}
  }else if(first){
    if(heroTitle)heroTitle.textContent='Continue with '+first.name;
    if(heroDesc)heroDesc.textContent='Your resources and learning history are ready. Open this source to continue.';
    if(heroButton){heroButton.textContent='Open resource →';heroButton.onclick=()=>window.openLucidResource(first.resourceId||first.id);}
  }else{
    if(heroTitle)heroTitle.textContent='Add your first learning resource';
    if(heroDesc)heroDesc.textContent='Upload a PDF or import a YouTube lesson. Lucid will build your learning context from your actual material.';
    if(heroButton){heroButton.textContent='Open library →';heroButton.onclick=()=>openPage('library');}
  }
  const date=document.getElementById('dashKicker');if(date)date.textContent=now.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric',year:'numeric'});
  return {focusMinutes,pages,watchedVideos,answerCount,recall,streak,weeklyGoalMinutes:goalMinutes};
};
window.renderLucidLibraryCatalogues=function(){
  const grid=document.getElementById('libraryCataloguePreview');if(!grid)return;
  grid.innerHTML='';
  const catalogues=state.catalogues||[];
  if(!catalogues.length){grid.innerHTML='<p class="muted small-text">No catalogues yet. Create one to organize your learning resources.</p>';return;}
  catalogues.forEach(cat=>{
    const card=document.createElement('article');card.className='card card-padding';
    const kicker=document.createElement('div');kicker.className='kicker';kicker.textContent='Catalogue';
    const title=document.createElement('h3');title.style.cssText="font-family:'DM Serif Display',serif;font-size:20px;font-weight:400;margin-top:8px;";title.textContent=cat.title;
    const desc=document.createElement('p');desc.className='muted small-text';desc.textContent=cat.description||'Learning resources';
    const count=document.createElement('p');count.className='muted small-text';count.textContent=String(state.catalogueResourceCounts?.[cat.id]||0)+' resources';
    const button=document.createElement('button');button.className='secondary-button btn-sm';button.textContent='View resources';button.style.marginTop='12px';button.onclick=()=>window.openLucidCatalogue(cat.id);
    card.append(kicker,title,desc,count,button);grid.appendChild(card);
  });
};
window.markLucidPdfPageComplete=async function(pageNumber){
  if(!lucidSession?.user||!state.currentResourceId)throw new Error('Open a PDF and sign in before marking a page complete.');
  const page=Math.max(1,Number(pageNumber)||1),itemKey='page:'+page;
  const existing=await lucidSupabase.from('resource_item_progress').select('id,completed').eq('user_id',lucidSession.user.id).eq('resource_id',state.currentResourceId).eq('item_key',itemKey).maybeSingle();
  if(existing.error)throw existing.error;
  const alreadyCompleted=!!existing.data?.completed;
  const row={resource_id:state.currentResourceId,user_id:lucidSession.user.id,item_key:itemKey,position:page,speed:1,completed:true,last_activity_at:new Date().toISOString(),metadata:{page_number:page,page_count:Number(state.currentResourcePageCount)||null,source:'reading_room'}};
  const saved=await lucidSupabase.from('resource_item_progress').upsert(row,{onConflict:'resource_id,user_id,item_key'});
  if(saved.error)throw saved.error;
  if(!alreadyCompleted){
    state.pagesRead=(Number(state.pagesRead)||0)+1;
    state.sessionPagesCompleted=(Number(state.sessionPagesCompleted)||0)+1;
    state.xp=(Number(state.xp)||0)+12;
    updateXP();
    try{await lucidSupabase.rpc('track_learning_event',{p_event_type:'resource_page_completed',p_catalogue_id:state.selectedCatalogueId||null,p_resource_id:state.currentResourceId,p_session_id:window.currentLucidReadingSessionId||null,p_payload:{page_number:page}});}catch(_){}
  }
  const resource=state.uploadedBooks.find(x=>(x.resourceId||x.id)===state.currentResourceId);
  if(resource){resource.completedPages=(Number(resource.completedPages)||0)+(alreadyCompleted?0:1);resource.progressPercent=resource.pages?Math.min(100,Math.round(resource.completedPages/resource.pages*100)):0;}
  saveState();if(typeof renderUploadedBooks==='function')renderUploadedBooks();window.renderLucidDashboardBooks();
  return {alreadyCompleted,pageNumber:page};
};
window.loadLucidResourceProgress=async function(resourceId){
  if(!lucidSession?.user||!resourceId)return {completedPages:0,lastPosition:0};
  const {data,error}=await lucidSupabase.from('resource_item_progress').select('item_key,position,completed').eq('user_id',lucidSession.user.id).eq('resource_id',resourceId).like('item_key','page:%').limit(2000);
  if(error)throw error;
  return {completedPages:(data||[]).filter(x=>x.completed).length,lastPosition:(data||[]).reduce((max,x)=>Math.max(max,Number(x.position)||0),0)};
};
window.moveLucidResourceToCatalogue = async function(resourceId,catalogueId){
  if(!lucidSession?.user)throw new Error('Sign in first.');
  if(!resourceId)throw new Error('Missing resource ID.');
  const {data:resource,error:resourceError}=await lucidSupabase.from('lucid_resources').select('id').eq('id',resourceId).eq('owner_id',lucidSession.user.id).single();
  if(resourceError)throw resourceError;
  const removed=await lucidSupabase.from('catalogue_resources').delete().eq('resource_id',resourceId);
  if(removed.error)throw removed.error;
  if(catalogueId){
    const inserted=await lucidSupabase.from('catalogue_resources').insert({catalogue_id:catalogueId,resource_id:resourceId,order_index:0,status:'active'});
    if(inserted.error)throw inserted.error;
  }
  await window.loadLucidCatalogues();
  return true;
};
window.openLucidCatalogue = async function(id){
  if(!lucidSession?.user)throw new Error('Sign in first.');
  const {data:cat,error:catError}=await lucidSupabase.from('catalogues').select('id,title,description').eq('id',id).single();
  if(catError)throw catError;
  state.selectedCatalogueId=id;saveState();
  const panel=document.getElementById('catalogueResourcesPanel'),heading=document.getElementById('catalogueResourcesTitle'),list=document.getElementById('catalogueResourcesList'),empty=document.getElementById('catalogueResourcesEmpty');
  if(panel)panel.style.display='block';if(heading)heading.textContent=cat.title;if(list)list.innerHTML='<div class="muted small-text">Loading resources…</div>';
  const {data:links,error:linkError}=await lucidSupabase.from('catalogue_resources').select('resource_id,order_index,status').eq('catalogue_id',id).eq('status','active').order('order_index',{ascending:true});
  if(linkError)throw linkError;
  const resourceIds=(links||[]).map(link=>link.resource_id);
  let resources=[];
  if(resourceIds.length){
    const fetched=await lucidSupabase.from('lucid_resources').select('id,title,type,processing_status,metadata').eq('owner_id',lucidSession.user.id).in('id',resourceIds);
    if(fetched.error)throw fetched.error;
    resources=fetched.data||[];
  }
  const resourceById=new Map(resources.map(resource=>[resource.id,resource]));
  const rows=(links||[]).map(link=>({...link,lucid_resources:resourceById.get(link.resource_id)})).filter(row=>row.lucid_resources);
  if(list)list.innerHTML='';
  if(empty)empty.style.display=rows.length?'none':'block';
  let selectionBar=document.getElementById('catalogueResourceSelectionBar');
  if(!selectionBar){
    selectionBar=document.createElement('div');selectionBar.id='catalogueResourceSelectionBar';
    selectionBar.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 14px;margin:12px 0 16px;border:1px solid var(--line);border-radius:14px;background:var(--paper-2);';
    if(panel&&list)panel.insertBefore(selectionBar,list);
  }
  selectionBar.style.display=rows.length?'flex':'none';
  selectionBar.innerHTML='';
  const selectionLeft=document.createElement('div');selectionLeft.style.cssText='display:flex;align-items:center;gap:12px;flex-wrap:wrap;';
  const selectAllLabel=document.createElement('label');selectAllLabel.style.cssText='display:flex;align-items:center;gap:7px;font-size:12px;font-weight:700;cursor:pointer;';
  const selectAll=document.createElement('input');selectAll.type='checkbox';selectAll.id='catalogueSelectAll';selectAll.style.accentColor='var(--forest)';
  const selectedCount=document.createElement('span');selectedCount.id='catalogueSelectedCount';selectedCount.className='muted small-text';selectedCount.textContent='0 selected';
  selectAllLabel.append(selectAll,document.createTextNode('Select all'));selectionLeft.append(selectAllLabel,selectedCount);
  const selectionActions=document.createElement('div');selectionActions.style.cssText='display:flex;gap:7px;align-items:center;';
  const clearSelection=document.createElement('button');clearSelection.className='ghost-button btn-sm';clearSelection.textContent='Clear';
  const bulkRemove=document.createElement('button');bulkRemove.className='danger-button btn-sm';bulkRemove.textContent='Remove selected';bulkRemove.disabled=true;
  selectionActions.append(clearSelection,bulkRemove);selectionBar.append(selectionLeft,selectionActions);
  const getChecks=()=>Array.from(list?.querySelectorAll('[data-catalogue-resource-select]')||[]);
  const updateSelection=()=>{const checks=getChecks(),selected=checks.filter(x=>x.checked).length;selectedCount.textContent=selected+' selected';bulkRemove.disabled=!selected;selectAll.checked=checks.length>0&&selected===checks.length;selectAll.indeterminate=selected>0&&selected<checks.length;};
  selectAll.onchange=()=>{getChecks().forEach(x=>x.checked=selectAll.checked);updateSelection();};
  clearSelection.onclick=()=>{getChecks().forEach(x=>x.checked=false);updateSelection();};
  bulkRemove.onclick=async()=>{const ids=getChecks().filter(x=>x.checked).map(x=>x.value);if(!ids.length)return;if(!confirm('Remove '+ids.length+' selected resource(s) from this catalogue? The originals will remain in My Library.'))return;bulkRemove.disabled=true;bulkRemove.textContent='Removing…';try{const count=await window.removeSelectedLucidResourcesFromCatalogue(id,ids);showToast(count+' resource(s) removed from this catalogue. Library files were kept.','✓');}catch(error){showToast('Bulk removal failed: '+error.message,'⚠');bulkRemove.disabled=false;bulkRemove.textContent='Remove selected';}};
  rows.forEach(row=>{
    const resource=row.lucid_resources;
    const card=document.createElement('article');card.className='book-card card';
    const main=document.createElement('div');main.className='book-main';
    const cover=document.createElement('div');cover.className='book-cover cover-purple';cover.textContent=resource.type==='pdf'?'PDF':String(resource.type||'FILE').toUpperCase();
    const info=document.createElement('div');const title=document.createElement('div');title.className='book-title';title.textContent=resource.title||'Untitled resource';
    const status=document.createElement('div');status.className='book-author';status.textContent=(resource.metadata?.page_count?resource.metadata.page_count+' pages · ':'')+(resource.processing_status||'saved');
    info.append(title,status);main.append(cover,info);
    const footer=document.createElement('div');footer.className='book-footer';footer.style.flexWrap='wrap';footer.style.gap='8px';const tag=document.createElement('span');tag.className='tag';tag.textContent=resource.type||'resource';
    const controls=document.createElement('div');controls.style.cssText='display:flex;align-items:center;gap:7px;flex-wrap:wrap;';
    const selectLabel=document.createElement('label');selectLabel.style.cssText='display:flex;align-items:center;gap:5px;font-size:10px;color:var(--muted);cursor:pointer;';
    const selectResource=document.createElement('input');selectResource.type='checkbox';selectResource.value=resource.id;selectResource.setAttribute('data-catalogue-resource-select','');selectResource.style.accentColor='var(--forest)';selectResource.onchange=updateSelection;
    selectLabel.append(selectResource,document.createTextNode('Select'));
    const open=document.createElement('button');open.className='primary-button btn-sm';open.textContent='Open →';open.onclick=()=>window.openLucidResource(resource.id);
    const remove=document.createElement('button');remove.className='danger-button btn-sm';remove.textContent='Remove';remove.title='Remove this resource from this catalogue; keep it in My Library';remove.onclick=async()=>{if(!confirm('Remove "'+(resource.title||'this resource')+'" from this catalogue? It will remain in My Library.'))return;remove.disabled=true;try{await window.removeLucidResourceFromCatalogue(resource.id,id);showToast('Resource removed from catalogue; kept in My Library.','✓');}catch(error){showToast('Could not remove resource: '+error.message,'⚠');remove.disabled=false;}};
    controls.append(selectLabel,open,remove);footer.append(tag,controls);card.append(main,footer);list?.appendChild(card);
  });
  if(panel)panel.scrollIntoView({behavior:'smooth',block:'start'});
  return rows.length;
};
window.renderLucidReaderPage = async function(){
  const title=state.currentResourceTitle||'Selected resource';
  const pageNumber=Math.max(1,Number(state.currentResourcePage)||1);
  const meta=document.getElementById('docMeta'),heading=document.getElementById('docTitle'),content=document.getElementById('readerPageContent'),empty=document.getElementById('readerEmptyState'),footer=document.getElementById('readerDocumentFooter'),tag=document.getElementById('pageTag'),kicker=document.getElementById('readerKicker'),status=document.getElementById('readerPageStatus'),panel=document.getElementById('pdfViewerPanel'),label=document.getElementById('pdfViewerTitle'),pageInput=document.getElementById('pdfPageInput'),pageTotal=document.getElementById('pdfPageTotal');
  const hasPdf=Boolean(window.currentPdfUrl);
  if(meta)meta.textContent=title+' · Original PDF';if(heading)heading.textContent=title;if(kicker)kicker.textContent=title;if(label)label.textContent=title;
  if(content){content.innerHTML='';content.style.display='none';}if(empty)empty.style.display=hasPdf?'none':'block';if(panel)panel.style.display=hasPdf?'block':'none';
  if(tag)tag.textContent=hasPdf?'Original PDF':'No page';
  if(status)status.textContent=hasPdf?'Loading PDF page '+pageNumber+'…':'No PDF selected';if(footer)footer.style.display=hasPdf?'flex':'none';
  if(pageInput)pageInput.value=String(pageNumber);
  const stage=document.getElementById('pdfCanvasStage'),canvas=document.getElementById('pdfPageCanvas'),textLayer=document.getElementById('pdfTextLayer'),viewport=document.getElementById('pdfCanvasViewport');
  if(!hasPdf||!stage||!canvas||!viewport)return;
  const renderId=(window.lucidPdfRenderId||0)+1;window.lucidPdfRenderId=renderId;
  try{
    if(!window.pdfjsLib)throw new Error('PDF.js failed to load. Reload the page and try again.');
    if(!window.currentPdfDocument||window.currentPdfDocumentUrl!==window.currentPdfUrl){
      if(window.currentPdfLoadingUrl!==window.currentPdfUrl){
        window.currentPdfLoadingUrl=window.currentPdfUrl;
        window.currentPdfLoading=window.pdfjsLib.getDocument({url:window.currentPdfUrl}).promise;
      }
      window.currentPdfDocument=await window.currentPdfLoading;
      window.currentPdfDocumentUrl=window.currentPdfUrl;window.currentPdfLoadingUrl=null;window.currentPdfLoading=null;
      state.currentResourcePageCount=window.currentPdfDocument.numPages;
      const resourceRecord=(state.uploadedBooks||[]).find(x=>(x.resourceId||x.id)===state.currentResourceId);
      if(resourceRecord&&Number(resourceRecord.pages)!==state.currentResourcePageCount){
        resourceRecord.pages=state.currentResourcePageCount;resourceRecord.progressPercent=state.currentResourcePageCount?Math.min(100,Math.round((Number(resourceRecord.completedPages)||0)/state.currentResourcePageCount*100)):0;
        if(typeof renderUploadedBooks==='function')renderUploadedBooks();if(window.renderLucidDashboardBooks)window.renderLucidDashboardBooks();
        (async()=>{const current=await lucidSupabase.from('lucid_resources').select('metadata').eq('id',state.currentResourceId).eq('owner_id',lucidSession.user.id).single();if(current.error)throw current.error;const metadata={...(current.data.metadata||{}),page_count:state.currentResourcePageCount};const saved=await lucidSupabase.from('lucid_resources').update({metadata}).eq('id',state.currentResourceId).eq('owner_id',lucidSession.user.id);if(saved.error)throw saved.error;})().catch(error=>console.warn('Could not persist original PDF page count:',error.message));
      }
    }
    const total=window.currentPdfDocument.numPages,page=Math.max(1,Math.min(total,pageNumber));
    state.currentResourcePage=page;
    if(pageInput)pageInput.value=String(page);if(pageTotal)pageTotal.textContent='/ '+total;
    if(tag)tag.textContent='PDF · '+total+' pages';
    const pdfPage=await window.currentPdfDocument.getPage(page);
    if(renderId!==window.lucidPdfRenderId)return;
    const base=pdfPage.getViewport({scale:1}),available=Math.max(240,viewport.clientWidth-24);
    const fitScale=Math.max(.15,Math.min(1.5,available/base.width));
    const scale=fitScale*(Number(state.pdfZoom)||1),pdfViewport=pdfPage.getViewport({scale});
    const dpr=Math.min(window.devicePixelRatio||1,2);
    canvas.width=Math.ceil(pdfViewport.width*dpr);canvas.height=Math.ceil(pdfViewport.height*dpr);
    canvas.style.width=pdfViewport.width+'px';canvas.style.height=pdfViewport.height+'px';
    stage.style.width=pdfViewport.width+'px';stage.style.height=pdfViewport.height+'px';
    textLayer.innerHTML='';textLayer.style.width=pdfViewport.width+'px';textLayer.style.height=pdfViewport.height+'px';
    const context=canvas.getContext('2d');context.setTransform(dpr,0,0,dpr,0,0);
    if(window.lucidPdfRenderTask){try{window.lucidPdfRenderTask.cancel();}catch(_){}}
    const task=pdfPage.render({canvasContext:context,viewport:pdfViewport});window.lucidPdfRenderTask=task;
    await task.promise;
    if(renderId!==window.lucidPdfRenderId)return;
    stage.querySelector('.pdf-render-error')?.remove();
    const textContent=await pdfPage.getTextContent();
    if(window.pdfjsLib.renderTextLayer){
      const textTask=window.pdfjsLib.renderTextLayer({textContent,container:textLayer,viewport:pdfViewport,textDivs:[]});
      if(textTask?.promise)await textTask.promise;
    }
    if(status)status.textContent='PDF page '+page+' of '+total;
    const zoomLabel=document.getElementById('pdfZoomLabel');if(zoomLabel)zoomLabel.textContent=Math.round((Number(state.pdfZoom)||1)*100)+'%';
    if(!window.lucidPdfResizeObserver&&window.ResizeObserver){
      window.lucidPdfResizeObserver=new ResizeObserver(entries=>{
        const width=entries[0]?.contentRect?.width||0;
        if(width>0&&Math.abs(width-(window.lucidPdfLastWidth||0))>8){
          window.lucidPdfLastWidth=width;
          if(window.currentPdfUrl&&document.getElementById('reader')?.classList.contains('active'))window.renderLucidReaderPage();
        }
      });
      window.lucidPdfResizeObserver.observe(viewport);
    }
  }catch(error){
    if(error?.name==='RenderingCancelledException')return;
    if(renderId!==window.lucidPdfRenderId)return;
    if(status)status.textContent='PDF could not be rendered';
    window.currentPdfLoading=null;window.currentPdfLoadingUrl=null;
    let errorNode=stage.querySelector('.pdf-render-error');
    if(!errorNode){errorNode=document.createElement('div');errorNode.className='pdf-render-error';errorNode.style.cssText='padding:22px;color:#9b3d38;background:#fff;border-radius:8px;';stage.appendChild(errorNode);}
    errorNode.textContent='Could not render this PDF page: '+String(error.message||error);
  }
};
window.goLucidPdfPage=function(value){
  const max=Number(state.currentResourcePageCount||state.resourcePages?.length||1);state.currentResourcePage=Math.max(1,Math.min(max,Number(value)||1));
  saveState();window.renderLucidReaderPage();if(typeof renderAnnotations==='function')renderAnnotations();
};
window.changeLucidPdfZoom=function(delta){state.pdfZoom=Math.max(.5,Math.min(2.5,(Number(state.pdfZoom)||1)+delta));window.renderLucidReaderPage();};
window.resetLucidPdfZoom=function(){state.pdfZoom=1;window.renderLucidReaderPage();};
window.openLucidResource = async function(id){
  if(!lucidSession?.user)throw new Error('Sign in first.');
  const {data:resource,error}=await lucidSupabase.from('lucid_resources').select('id,title,type,processing_status,metadata').eq('id',id).eq('owner_id',lucidSession.user.id).single();
  if(error)throw error;
  if(resource.type==='video'){
    try{window.lucidVideoPlayer?.pauseVideo?.();}catch(_){}await window.persistLucidVideoProgress(true);openPage('video');await window.loadLucidVideoLibrary('__standalone__');await window.selectLucidVideo(id);return resource;
  }
  if(resource.type==='playlist'){
    try{window.lucidVideoPlayer?.pauseVideo?.();}catch(_){}await window.persistLucidVideoProgress(true);openPage('video');const items=await window.loadLucidVideoLibrary(id);if(items.length)await window.selectLucidVideo(items[0].resource_id);return resource;
  }
  if(resource.type!=='pdf')throw new Error('This resource type cannot be opened in the PDF reader.');
  try{window.lucidVideoPlayer?.pauseVideo?.();}catch(_){}await window.persistLucidVideoProgress(true);state.currentVideoContext=null;state.currentVideoResourceId=null;window.currentLucidVideoResourceId=null;
  const {data:fileRow,error:fileError}=await lucidSupabase.from('resource_files').select('storage_bucket,storage_path,original_name').eq('resource_id',id).maybeSingle();
  if(fileError)throw fileError;
  if(!fileRow?.storage_path)throw new Error('The original PDF file link is missing. Re-upload this PDF to restore the document viewer.');
  const bucket=fileRow.storage_bucket||'learning-assets';
  const {data:signed,error:signedError}=await lucidSupabase.storage.from(bucket).createSignedUrl(fileRow.storage_path,3600);
  if(signedError)throw signedError;
  if(!signed?.signedUrl)throw new Error('Could not create a secure link for this PDF.');
  const {data:pages,error:pageError}=await lucidSupabase.from('resource_pages').select('page_number,text_content').eq('resource_id',id).order('page_number',{ascending:true});
  if(pageError)throw pageError;
  state.currentResourceId=id;
  state.selectedText='';
  state.currentResourceTitle=resource.title;
  state.currentResourcePageCount=Number(resource.metadata?.page_count||pages?.length||0);
  const progress=await window.loadLucidResourceProgress(id);
  state.currentResourceCompletedPages=progress.completedPages;
  state.currentResourcePage=progress.lastPosition?Math.min(state.currentResourcePageCount||progress.lastPosition,progress.lastPosition+1):1;
  const resourceProgress=state.uploadedBooks.find(x=>(x.resourceId||x.id)===id);
  if(resourceProgress){resourceProgress.completedPages=progress.completedPages;resourceProgress.progressPercent=resourceProgress.pages?Math.min(100,Math.round(progress.completedPages/resourceProgress.pages*100)):0;}
  window.currentPdfUrl=signed.signedUrl;
  state.resourcePages=pages||[];
  try{
    const saved=await window.loadLucidAnnotations(id);
    state.highlights=(state.highlights||[]).filter(row=>row.resourceId!==id);
    state.annotations=saved.map(row=>({id:row.id,text:row.note||row.text||'',page:row.page||1,color:row.color||'yellow',resourceId:id}));
    renderAnnotations();
  }catch(annotationError){console.warn('Could not load page annotations:',annotationError.message);}
  saveState();
  const openLink=document.getElementById('pdfOpenNewTab');if(openLink)openLink.href=signed.signedUrl;
  openPage('reader');requestAnimationFrame(()=>window.renderLucidReaderPage());
  if(resource.processing_status==='needs_ocr'||!pages?.some(page=>page.text_content))showToast('Original PDF opened. Text extraction is unavailable for some or all pages; AI may need OCR for those pages.','⚠');
  else showToast('Opened original PDF: '+resource.title,'📖');
};
window.changeLucidReaderPage = function(delta){
  const pageCount=Number(state.currentResourcePageCount||state.resourcePages?.length||0);
  if(!window.currentPdfUrl||!pageCount)return;
  state.currentResourcePage=Math.max(1,Math.min(pageCount,(state.currentResourcePage||1)+delta));
  saveState();window.renderLucidReaderPage();if(typeof renderAnnotations==='function')renderAnnotations();
};
window.selectLucidResource = async function(id){
  try{
    await window.openLucidResource(id);
    openPage('aiGuide');
    saveState();showToast('Selected resource loaded for AI context.','📄');
  }catch(error){showToast('Could not select resource: '+error.message,'⚠');}
};

window.initLucidAuth();


/* Reliable Quick Actions: route each control to the feature it advertises. */
window.quickAI = async function(prompt){
  const normalized=String(prompt||'').toLowerCase();
  if(/create a quiz|generate a quiz|quiz to test/.test(normalized)){
    if(state.currentVideoContext?.resource_id){
      await window.generateVideoQuiz();
    }else if(window.generateAIQuiz){
      await window.generateAIQuiz();
    }else{
      showToast('Open a source before generating a quiz.','⚠');
    }
    return;
  }
  if(typeof window.sendAIChatWithPrompt==='function'){
    openPage('aiGuide');
    if(/what should i study next|weak areas|study plan|learning progress|my goals/i.test(normalized)&&typeof window.callLucidAgent==='function'){
      const chat=document.getElementById('aiChat'),empty=document.getElementById('aiChatEmpty');
      if(empty)empty.style.display='none';
      state.chatMessages.push({role:'user',text:prompt});
      const userEl=document.createElement('div');userEl.className='ai-msg user';userEl.textContent=prompt;chat.appendChild(userEl);
      const wait=document.createElement('div');wait.className='ai-msg bot thinking';wait.textContent='✦ Reviewing your learning profile, goals and recorded evidence…';chat.appendChild(wait);
      chat.scrollTop=chat.scrollHeight;
      try{
        const answer=await window.callLucidAgent(prompt);
        wait.className='ai-msg bot';wait.textContent=answer||'Lucid did not return a recommendation.';
        state.chatMessages.push({role:'bot',text:answer||''});
      }catch(error){
        wait.className='ai-msg bot error';wait.textContent='Lucid Agent failed: '+error.message;
        state.chatMessages.push({role:'bot',text:'Lucid Agent failed: '+error.message});
      }
      document.getElementById('chatCount').textContent=state.chatMessages.length;
      chat.scrollTop=chat.scrollHeight;saveState();
    }else{
      await window.sendAIChatWithPrompt(prompt);
    }
  }else{
    showToast('AI conversation is not ready yet. Refresh and try again.','⚠');
  }
};

window.generateFlashcards = async function(){
  const button=document.querySelector('#aiGuide button[onclick="generateFlashcards()"]');
  if(button){button.disabled=true;button.dataset.oldText=button.textContent;button.textContent='Preparing…';}
  try{
    let context={};
    if(state.currentVideoContext?.transcript?.trim()){
      context={video_title:state.currentVideoContext.title,video_transcript:state.currentVideoContext.transcript,source_type:'video'};
    }else{
      if(!window.openLucidPracticeSourcePicker||!window.collectLucidPracticeContext)throw new Error('Source selection is not available.');
      const selection=await window.openLucidPracticeSourcePicker();
      if(!selection)return;
      context=await window.collectLucidPracticeContext(selection);
    }
    const result=await window.callLearningEngine('flashcards','Create concise active-recall flashcards grounded only in the selected source. Return clear questions on the front and accurate answers on the back.',context);
    const cards=result.result?.cards||[];
    if(!cards.length)throw new Error('No flashcards were returned from the selected source.');
    state.flashcards=cards.map(card=>({q:String(card.front||''),a:String(card.back||'')})).filter(card=>card.q&&card.a);
    if(!state.flashcards.length)throw new Error('The returned flashcards were incomplete.');
    state.flashcardIndex=0;
    const front=document.getElementById('flashFront'),back=document.getElementById('flashBack'),progress=document.getElementById('cardProgress');
    if(front)front.textContent=state.flashcards[0].q;if(back)back.textContent=state.flashcards[0].a;
    if(progress)progress.textContent='Card 1 of '+state.flashcards.length+' · Click to flip';
    openPage('practice');
    const practiceTab=document.querySelector('[onclick*="practiceTab"][onclick*="flashcards"]');
    if(practiceTab)practiceTab.click();
    showToast(state.flashcards.length+' source-grounded flashcards generated.','✦');
  }catch(error){showToast('Flashcard generation failed: '+error.message,'⚠');}
  finally{if(button){button.disabled=false;button.textContent=button.dataset.oldText||'Make flashcards';}}
};

/* Remove duplicated status chrome and give the tutor conversation priority. */
(function(){
  const style=document.createElement('style');
  style.textContent=`
    #aiGuide > .grid.two-col{grid-template-columns:minmax(0,1fr);align-items:start}
    #aiGuide > .grid.two-col > div:last-child{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;align-items:start}
    #aiGuide > .grid.two-col > div:last-child .card{margin-bottom:0!important}
    #aiGuide #aiChat{min-height:320px;max-height:58vh;overflow:auto}
    #aiGuide .ai-chat + .empty-state{max-width:560px;margin:0 auto}
    @media(max-width:700px){#aiGuide > .grid.two-col > div:last-child{grid-template-columns:1fr}}
  `;
  document.head.appendChild(style);
  document.querySelectorAll('#aiGuide .grid.two-col > div:last-child .card').forEach(card=>{
    const heading=card.querySelector('h3')?.textContent?.trim().toLowerCase();
    if(heading==='secure ai connection')card.remove();
  });
})();

/* Home: progress-aware LucId Agent query interface. */
window.askLucidAgentHome=async function(preset){
  const input=document.getElementById('lucidHomeQuery');
  const query=String(preset||input?.value||'').trim();
  const status=document.getElementById('lucidHomeAgentStatus');
  const answer=document.getElementById('lucidHomeAgentAnswer');
  const button=document.getElementById('lucidHomeAskButton');
  if(!query){if(status)status.textContent='Enter a question about your learning progress.';input?.focus();return;}
  if(!lucidSession?.user){if(status)status.textContent='Sign in to let Lucid Agent securely access your learning profile.';return;}
  if(input)input.value=query;
  if(button){button.disabled=true;button.textContent='Analysing…';}
  if(answer){answer.hidden=true;answer.textContent='';}
  if(status)status.textContent='Reviewing your saved resources, learning activity, quiz history and mastery evidence…';
  try{
    const data=await window.invokeLucidAgentLocalFirst({action:'home_chat',request:query,preferred_name:typeof state!=='undefined'?String(state.preferences?.name||'').trim():null});
    const result=data.text||data.result?.text||(typeof data.result==='string'?data.result:'');
    if(!result)throw new Error('Lucid Agent returned an empty answer.');
    if(answer){answer.textContent=result;answer.hidden=false;}
    if(status)status.textContent=data.provider==='ollama'?'Answered locally with your Supabase learning context.':'Local AI unavailable; answered using cloud fallback. Your learning data remains in Supabase.';
  }catch(error){
    const message=String(error.message||error);
    if(answer){
      answer.textContent=(/429|quota|rate.?limit/i.test(message)&&!/Mistral:|OpenRouter:|OpenAI:|Backup providers:|not configured|No secondary/i.test(message))
        ?'Lucid Agent is temporarily out of AI requests for the connected provider. Your learning data is safe. Check the provider quota and Supabase secret configuration. No progress data was changed.'
        :'Lucid Agent could not complete this request: '+message;
      answer.hidden=false;
    }
    if(status)status.textContent='Request could not be completed.';
  }finally{
    if(button){button.disabled=false;button.textContent='Ask Lucid →';}
  }
};

/* Video classroom refinements */
(function(){
const fmt=function(v){v=Math.max(0,Math.floor(Number(v)||0));return Math.floor(v/60)+':'+String(v%60).padStart(2,'0');};
window.videoSpeed=function(rate){const p=window.lucidVideoPlayer;if(!p||!p.setPlaybackRate){showToast('Select a video first.','⚠');return;}try{p.setPlaybackRate(Number(rate));showToast('Playback speed set to '+rate+'×','⚡');}catch(e){showToast('Could not change speed: '+e.message,'⚠');}};
function clock(){let host=document.getElementById('videoPlayerHost');if(!host)return;let bar=document.getElementById('videoLearningClock');if(!bar){bar=document.createElement('div');bar.id='videoLearningClock';bar.className='video-learning-clock';bar.innerHTML='<span>Video <strong id="videoClockPosition">0:00</strong> / <strong id="videoClockDuration">0:00</strong></span><span>Study time <strong id="videoClockStudy">0:00</strong></span>';host.insertAdjacentElement('afterend',bar);}let p=window.lucidVideoPlayer;if(!p)return;try{document.getElementById('videoClockPosition').textContent=fmt(p.getCurrentTime());document.getElementById('videoClockDuration').textContent=fmt(p.getDuration()||window.lucidVideoDuration);document.getElementById('videoClockStudy').textContent=fmt((Number(window.lucidVideoBaseActiveSeconds)||0)+(Number(window.lucidVideoActiveSeconds)||0));}catch(e){}}
if(!window.lucidVideoClockTimer)window.lucidVideoClockTimer=setInterval(clock,1000);
const aiPanel=document.querySelector('#video .card:has(#videoAiResponse)');if(aiPanel&&!document.getElementById('videoTopicInput')){const topicInput=document.createElement('input');topicInput.id='videoTopicInput';topicInput.className='video-topic-input';topicInput.maxLength=500;topicInput.placeholder='Optional: tell Lucid what this video is about';const actionRow=aiPanel.querySelector('.ai-actions');if(actionRow)actionRow.insertAdjacentElement('afterend',topicInput);}
const oldAsk=window.askAboutCurrentVideo;
window.askAboutCurrentVideo=async function(prompt){const out=document.getElementById('videoAiResponse');if(!state.currentVideoContext||!state.currentVideoContext.resource_id){if(out){out.style.display='block';out.textContent='Select a video first.';}return;}let input=document.getElementById('videoTopicInput');if(!input){let panel=document.querySelector('#video .card:has(#videoAiResponse)');if(panel){input=document.createElement('input');input.id='videoTopicInput';input.className='video-topic-input';input.maxLength=500;input.placeholder='Optional: tell Lucid what this video is about';let actions=panel.querySelector('.ai-actions');if(actions)actions.insertAdjacentElement('afterend',input);}}let topic=input?input.value.trim():'';let transcript=String(state.currentVideoContext.transcript||'').trim();if(!transcript&&!topic){if(out){out.style.display='block';out.textContent='No transcript is available. Enter the video topic above to continue.';}return;}let scoped=[String(prompt||'Help me learn this video.'),'Video: '+String(state.currentVideoContext.title||''),'Learner topic: '+(topic||'Not supplied'),'Transcript: '+(transcript?transcript.slice(0,18000):'Unavailable. Do not invent video details.')].join('\n\n');if(out){out.style.display='block';out.textContent='Preparing video-specific answer…';}try{let answer=await window.callAIGuide(scoped,state.coachMode||'Gentle');if(out)out.textContent=answer||'No answer returned.';}catch(e){if(out)out.textContent='Video AI failed: '+e.message;}};
document.addEventListener('visibilitychange',function(){if(document.hidden){if(window.lucidVideoPersistTimer){clearInterval(window.lucidVideoPersistTimer);window.lucidVideoPersistTimer=null;}if(window.lucidVideoLastTick)window.lucidVideoLastTick=Date.now();}else if(window.lucidVideoPlayer&&window.lucidVideoPlayer.getPlayerState&&window.lucidVideoPlayer.getPlayerState()===1&&!window.lucidVideoPersistTimer){window.lucidVideoLastTick=Date.now();window.lucidVideoLastPositionSeconds=Number(window.lucidVideoPlayer.getCurrentTime()||0);window.lucidVideoPersistTimer=setInterval(function(){window.persistLucidVideoProgress(false);},15000);}});
})();


window.deleteLucidResource = async function(resourceId){
  if(!lucidSession?.user)throw new Error('Sign in first.');
  if(!resourceId)throw new Error('Missing resource ID.');
  if(state.currentResourceId===resourceId||state.currentVideoResourceId===resourceId)throw new Error('Close this resource before removing it from your library.');
  const owned=await lucidSupabase.from('lucid_resources').select('id,title,owner_id').eq('id',resourceId).eq('owner_id',lucidSession.user.id).maybeSingle();
  if(owned.error)throw owned.error;if(!owned.data)throw new Error('Resource not found in your library.');
  const fileRows=await lucidSupabase.from('resource_files').select('storage_bucket,storage_path').eq('resource_id',resourceId);
  if(fileRows.error)throw fileRows.error;
  const unlinked=await lucidSupabase.from('catalogue_resources').delete().eq('resource_id',resourceId);
  if(unlinked.error)throw unlinked.error;
  const deleted=await lucidSupabase.from('lucid_resources').delete().eq('id',resourceId).eq('owner_id',lucidSession.user.id).select('id').maybeSingle();
  if(deleted.error)throw deleted.error;if(!deleted.data)throw new Error('Resource was not deleted. Check ownership and database permissions.');
  let storageWarning='';
  for(const file of (fileRows.data||[])){const result=await lucidSupabase.storage.from(file.storage_bucket||'learning-assets').remove([file.storage_path]);if(result.error)storageWarning=result.error.message;}
  await window.loadLucidCatalogues();
  if(window.loadLucidVideoLibrary)await window.loadLucidVideoLibrary();
  if(window.loadLucidDashboardMetrics)await window.loadLucidDashboardMetrics();
  return {title:owned.data.title,storageWarning};
};
