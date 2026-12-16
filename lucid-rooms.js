/* Lucid Study Rooms (2026-12-16) — simple, minimalist.
 * Create a room (name + goal/exam tag) and share its 6-letter code; friends join by code.
 * Inside: members with a green dot when studying now, "N studying now", a goal tag beside
 * each name, a personal focus timer (start/stop drives your green dot) and a simple chat.
 * All data goes through membership-checked database functions. No AI here.
 */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const toast=(m,i)=>{try{(window.showToast||console.log)(m,i);}catch(_){}};
const db=()=>lucidSupabase;
const uid=()=>(typeof lucidSession!=='undefined'&&lucidSession&&lucidSession.user&&lucidSession.user.id)||null;
const ic=(n,s)=>window.lucidIcon?window.lucidIcon(n,s||16):'';
const POLL_MS=10000;
let current=null;          // room id open now
let roomState=null;        // last study_room_state
let studying=false, startedAt=0, tickTimer=null, pollTimer=null, myTag='';

function goalTagOptions(){
  const out=[];
  try{const ex=window.getLucidActiveExam&&window.getLucidActiveExam();if(ex&&ex.name)out.push(ex.name);}catch(_){}
  try{(window.lucidGoalsCache||[]).forEach(g=>{if(g&&g.description)out.push(String(g.description).slice(0,60));});}catch(_){}
  ['SSC CGL','GATE','NEET UG','JEE Main','UPSC CSE Prelims','MCA semester exam','DBMS','Data Structures'].forEach(x=>out.push(x));
  return Array.from(new Set(out)).slice(0,14);
}
function fmtClock(sec){sec=Math.max(0,Math.floor(sec));const h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),s=sec%60;return (h?h+':'+String(m).padStart(2,'0'):String(m).padStart(2,'0'))+':'+String(s).padStart(2,'0');}
function rel(at){if(!at)return '';const d=(Date.now()-new Date(at).getTime())/1000;if(d<60)return 'just now';if(d<3600)return Math.round(d/60)+' min ago';if(d<86400)return Math.round(d/3600)+' h ago';return new Date(at).toLocaleDateString(undefined,{day:'numeric',month:'short'});}
function hhmm(at){try{return new Date(at).toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'});}catch(_){return '';}}
async function rpc(name,args){const {data,error}=await db().rpc(name,args||{});if(error)throw new Error(error.message);return data;}

/* ---------- page shell ---------- */
function ensurePage(){
  if($('rooms'))return;
  const anchor=$('practice');if(!anchor)return;
  const sec=document.createElement('section');sec.className='page';sec.id='rooms';
  sec.innerHTML='<div class="page-heading"><div><h1>Study Rooms.</h1><p class="muted small-text">Study together with friends. See who is studying now and what for.</p></div></div>'+
    '<div id="lxRoomsHome"></div><div id="lxRoomView" hidden></div>';
  anchor.parentNode.insertBefore(sec,anchor.nextSibling);
  try{if(typeof pageNames!=='undefined')pageNames.rooms='Study Rooms';}catch(_){}
}
function ensureNav(){
  document.querySelectorAll('.nav-section').forEach(sec=>{
    const lab=sec.querySelector('.nav-label');if(!lab||lab.textContent.trim()!=='Learn')return;
    if(sec.querySelector('[data-page="rooms"]'))return;
    const practice=sec.querySelector('[data-page="practice"]');if(!practice)return;
    const b=practice.cloneNode(true);b.dataset.page='rooms';b.classList.remove('active');
    const icon=b.querySelector('[data-icon]');if(icon){icon.setAttribute('data-icon','users');icon.innerHTML='';icon.removeAttribute('data-decorated');}
    const t=b.querySelectorAll('span');t[t.length-1].textContent='Study Rooms';
    const mobile=(practice.getAttribute('onclick')||'').includes('toggleMobileDrawer');
    b.setAttribute('onclick',mobile?"openPage('rooms');toggleMobileDrawer()":"openPage('rooms')");
    practice.insertAdjacentElement('afterend',b);
  });
  if(window.decorateLucidIcons)try{window.decorateLucidIcons();}catch(_){}
}

/* ---------- rooms home ---------- */
async function renderHome(){
  const host=$('lxRoomsHome'),view=$('lxRoomView');if(!host)return;
  host.hidden=false;if(view)view.hidden=true;current=null;stopPoll();
  if(!uid()){host.innerHTML='<div class="card card-padding"><p class="muted">Sign in to use Study Rooms.</p></div>';return;}
  const tags=goalTagOptions();
  host.innerHTML='<div class="lx-rooms-grid">'+
    '<div class="card lx-room-form"><h3>Create a room</h3><p class="muted small-text">Name it, tag the goal or exam, and share the code.</p>'+
      '<input id="lxRoomName" maxlength="80" placeholder="e.g. SSC CGL morning group" aria-label="Room name">'+
      '<input id="lxRoomTag" maxlength="60" list="lxRoomTagList" placeholder="Goal or exam (e.g. SSC CGL)" aria-label="Goal or exam tag">'+
      '<datalist id="lxRoomTagList">'+tags.map(t=>'<option value="'+esc(t)+'"></option>').join('')+'</datalist>'+
      '<button class="primary-button" type="button" id="lxRoomCreate">Create room</button></div>'+
    '<div class="card lx-room-form"><h3>Join with a code</h3><p class="muted small-text">Ask a friend for their 6-letter room code.</p>'+
      '<input id="lxRoomCode" class="lx-code-input" maxlength="6" placeholder="ABC123" aria-label="Room code" autocomplete="off">'+
      '<input id="lxJoinTag" maxlength="60" list="lxRoomTagList" placeholder="What are you studying for? (optional)" aria-label="Your goal tag">'+
      '<button class="secondary-button" type="button" id="lxRoomJoin">Join room</button></div>'+
  '</div><div class="card lx-room-list"><div class="panel-heading"><h3>Your rooms</h3></div><div id="lxRoomList"><p class="muted small-text">Loading…</p></div></div>';
  $('lxRoomCreate').onclick=async()=>{
    const b=$('lxRoomCreate');const name=$('lxRoomName').value.trim(),tag=$('lxRoomTag').value.trim();
    if(!name){toast('Give the room a name.','⚠');$('lxRoomName').focus();return;}
    b.disabled=true;b.textContent='Creating…';
    try{const r=await rpc('create_study_room',{p_name:name,p_tag:tag});myTag=tag;toast('Room created. Code: '+r.code,'✓');openRoom(r.id);}
    catch(e){toast('Could not create room: '+e.message,'⚠');}
    finally{b.disabled=false;b.textContent='Create room';}
  };
  $('lxRoomJoin').onclick=async()=>{
    const b=$('lxRoomJoin');const code=$('lxRoomCode').value.trim().toUpperCase(),tag=$('lxJoinTag').value.trim();
    if(code.length!==6){toast('Enter the 6-letter room code.','⚠');$('lxRoomCode').focus();return;}
    b.disabled=true;b.textContent='Joining…';
    try{const r=await rpc('join_study_room',{p_code:code,p_tag:tag});myTag=tag||r.tag||'';toast('Joined '+r.name+'.','✓');openRoom(r.id);}
    catch(e){toast(e.message,'⚠');}
    finally{b.disabled=false;b.textContent='Join room';}
  };
  $('lxRoomCode').addEventListener('keydown',e=>{if(e.key==='Enter')$('lxRoomJoin').click();});
  try{
    const rooms=await rpc('my_study_rooms');const list=$('lxRoomList');if(!list)return;
    if(!rooms||!rooms.length){list.innerHTML='<p class="muted small-text">No rooms yet. Create one or join with a code.</p>';return;}
    list.innerHTML=rooms.map(r=>'<button type="button" class="lx-room-row" data-id="'+esc(r.id)+'"><span class="lx-room-name"><strong>'+esc(r.name)+'</strong>'+(r.tag?'<span><span class="lx-goal-tag">'+esc(r.tag)+'</span></span>':'')+'</span>'+
      '<span class="lx-room-live"><span class="lx-dot'+(r.studying>0?' on':'')+'"></span>'+r.studying+' studying · '+r.members+' member'+(r.members==1?'':'s')+'</span></button>').join('');
    list.querySelectorAll('.lx-room-row').forEach(b=>b.onclick=()=>openRoom(b.dataset.id));
  }catch(e){const list=$('lxRoomList');if(list)list.innerHTML='<p class="muted small-text">Could not load rooms: '+esc(e.message)+'</p>';}
}

/* ---------- inside a room ---------- */
async function openRoom(id){
  ensurePage();if(typeof openPage==='function'&&!document.querySelector('#rooms.page.active'))openPage('rooms');
  if(current&&current!==id&&studying)await setStudying(false,true);
  current=id;roomState=null;
  const host=$('lxRoomsHome'),view=$('lxRoomView');if(host)host.hidden=true;if(view){view.hidden=false;view.innerHTML='<div class="card card-padding"><p class="muted small-text">Opening room…</p></div>';}
  await refresh(true);startPoll();
}
function renderRoom(){
  const view=$('lxRoomView');const st=roomState;if(!view||!st)return;
  const me=(st.members||[]).find(m=>m.me)||{};
  if(!myTag&&me.tag)myTag=me.tag;
  const live=(st.members||[]).filter(m=>m.studying).length;
  if(!$('lxRoomClock')){
    view.innerHTML='<div class="lx-room-head"><div><button type="button" class="lx-link" id="lxRoomBack">← All rooms</button><h2 id="lxRoomTitle"></h2><div class="lx-room-code">Room code <code id="lxRoomCodeShow"></code><button type="button" class="lx-link" id="lxRoomCopy">Copy</button></div></div>'+
      '<button type="button" class="ghost-button btn-sm" id="lxRoomLeave">Leave room</button></div>'+
      '<div class="lx-room-body"><div class="card lx-room-timer"><div class="kicker">Your focus session</div><div class="lx-room-clock" id="lxRoomClock" aria-live="off">00:00</div>'+
      '<div class="lx-room-status" id="lxRoomStatus"></div>'+
      '<label class="lx-inline-select">Studying for<input id="lxMyTag" maxlength="60" list="lxMyTagList" style="padding:5px 8px;border:1px solid var(--line);border-radius:8px;background:var(--surface);color:var(--ink);font:inherit;font-size:12px;width:170px"></label><datalist id="lxMyTagList">'+goalTagOptions().map(t=>'<option value="'+esc(t)+'"></option>').join('')+'</datalist>'+
      '<button type="button" class="primary-button" id="lxRoomToggle">Start studying</button></div>'+
      '<div class="card lx-room-members"><div class="lx-room-count"><span class="lx-dot" id="lxRoomCountDot"></span><span id="lxRoomCount"></span></div><div id="lxRoomMembers"></div></div></div>'+
      '<div class="card lx-room-chat"><div class="panel-heading"><h3>Room chat</h3></div><div class="lx-chat-list" id="lxChatList"></div>'+
      '<div class="lx-chat-form"><input id="lxChatInput" maxlength="500" placeholder="Say something to the room…" aria-label="Message"><button type="button" class="secondary-button btn-sm" id="lxChatSend">Send</button></div></div>';
    $('lxRoomBack').onclick=async()=>{if(studying)await setStudying(false,true);renderHome();};
    $('lxRoomCopy').onclick=()=>{try{navigator.clipboard.writeText(st.code);toast('Code copied.','✓');}catch(_){}};
    $('lxRoomLeave').onclick=async()=>{if(!confirm('Leave this room?'))return;try{if(studying)await setStudying(false,true);await rpc('leave_study_room',{p_room:current});toast('You left the room.','✓');renderHome();}catch(e){toast(e.message,'⚠');}};
    $('lxRoomToggle').onclick=()=>setStudying(!studying);
    $('lxMyTag').value=myTag||'';
    $('lxMyTag').addEventListener('change',async()=>{myTag=$('lxMyTag').value.trim();try{await rpc('study_room_heartbeat',{p_room:current,p_studying:studying,p_tag:myTag});refresh();}catch(e){toast(e.message,'⚠');}});
    const send=async()=>{const i=$('lxChatInput');const v=i.value.trim();if(!v)return;i.value='';try{await rpc('study_room_send',{p_room:current,p_body:v});refresh();}catch(e){toast(e.message,'⚠');i.value=v;}};
    $('lxChatSend').onclick=send;$('lxChatInput').addEventListener('keydown',e=>{if(e.key==='Enter')send();});
  }
  $('lxRoomTitle').innerHTML=esc(st.name)+(st.tag?' <span class="lx-goal-tag">'+esc(st.tag)+'</span>':'');
  $('lxRoomCodeShow').textContent=st.code;
  $('lxRoomCount').textContent=live+' studying now · '+(st.members||[]).length+' member'+((st.members||[]).length===1?'':'s');
  $('lxRoomCountDot').className='lx-dot'+(live?' on':'');
  $('lxRoomMembers').innerHTML=(st.members||[]).map(m=>'<div class="lx-member" data-user="'+esc(m.user_id)+'" data-studying="'+(m.studying?'1':'0')+'"><span class="lx-dot'+(m.studying?' on':'')+'" title="'+(m.studying?'Studying now':'Not studying')+'"></span>'+
    '<span class="lx-member-name"><strong>'+esc(m.name)+(m.me?' (you)':'')+'</strong>'+(m.tag?'<span class="lx-goal-tag">'+esc(m.tag)+'</span>':'')+'</span>'+
    '<span class="lx-member-state">'+(m.studying?(m.since?'studying · '+Math.max(0,Math.round((new Date(st.now)-new Date(m.since))/60000))+' min':'studying now'):(m.online?'online':m.last_seen?'seen '+rel(m.last_seen):'not yet'))+'</span></div>').join('');
  const chat=$('lxChatList');const atBottom=chat.scrollTop+chat.clientHeight>=chat.scrollHeight-20;
  chat.innerHTML=(st.chat||[]).length?(st.chat||[]).map(c=>'<div class="lx-chat-msg"><strong>'+esc(c.me?'You':c.name)+'</strong>'+esc(c.body)+'<time>'+esc(hhmm(c.at))+'</time></div>').join(''):'<p class="muted small-text">No messages yet. Say hi.</p>';
  if(atBottom)chat.scrollTop=chat.scrollHeight;
  paintTimer();
}
function paintTimer(){
  const c=$('lxRoomClock'),s=$('lxRoomStatus'),b=$('lxRoomToggle');if(!c)return;
  c.textContent=studying?fmtClock((Date.now()-startedAt)/1000):'00:00';
  if(s)s.innerHTML=studying?'<span class="lx-dot on"></span> Your green dot is on. Friends can see you studying.':'Start a session to turn on your green dot.';
  if(b){b.textContent=studying?'Stop studying':'Start studying';b.className=studying?'secondary-button':'primary-button';}
}
async function setStudying(on,quiet){
  if(!current)return;
  const b=$('lxRoomToggle');if(b)b.disabled=true;
  try{
    const t=$('lxMyTag');if(t)myTag=t.value.trim();
    await rpc('study_room_heartbeat',{p_room:current,p_studying:!!on,p_tag:myTag});
    studying=!!on;startedAt=on?Date.now():0;
    clearInterval(tickTimer);if(on)tickTimer=setInterval(paintTimer,1000);
    paintTimer();if(!quiet)await refresh();
  }catch(e){toast('Could not update: '+e.message,'⚠');}
  finally{if(b)b.disabled=false;}
}
async function refresh(first){
  if(!current||!uid())return;
  try{
    // heartbeat keeps "online"/green dot fresh while the page is open
    await rpc('study_room_heartbeat',{p_room:current,p_studying:studying,p_tag:null});
    roomState=await rpc('study_room_state',{p_room:current});
    renderRoom();
  }catch(e){
    if(first){const v=$('lxRoomView');if(v)v.innerHTML='<div class="card card-padding"><p class="muted">'+esc(e.message)+'</p><button type="button" class="lx-link" onclick="openLucidStudyRooms()">← All rooms</button></div>';}
    else console.warn('Room refresh failed:',e.message);
  }
}
function startPoll(){stopPoll();pollTimer=setInterval(()=>{if(document.hidden)return;if(!document.querySelector('#rooms.page.active')&&!studying)return;refresh();},POLL_MS);}
function stopPoll(){clearInterval(pollTimer);pollTimer=null;}

window.openLucidStudyRooms=function(){ensurePage();if(typeof openPage==='function')openPage('rooms');renderHome();};
window.openLucidStudyRoom=openRoom;

function boot(){
  ensurePage();ensureNav();
  const baseOpen=window.openPage;
  if(typeof baseOpen==='function'&&!baseOpen.__lxRooms){
    window.openPage=function(id){
      const r=baseOpen.apply(this,arguments);
      try{if(id==='rooms'){if(current&&roomState){renderRoom();startPoll();}else renderHome();}}catch(e){console.warn(e);}
      return r;
    };
    window.openPage.__lxRooms=true;
  }
  const baseAuth=window.updateLucidAuthUI;
  if(typeof baseAuth==='function'&&!baseAuth.__lxRooms){
    window.updateLucidAuthUI=async function(session){
      const r=await baseAuth.apply(this,arguments);
      if(!(session&&session.user)){stopPoll();clearInterval(tickTimer);studying=false;current=null;roomState=null;myTag='';}
      return r;
    };
    window.updateLucidAuthUI.__lxRooms=true;
  }
  // Turn the green dot off when the tab closes.
  window.addEventListener('pagehide',()=>{if(studying&&current){try{db().rpc('study_room_heartbeat',{p_room:current,p_studying:false,p_tag:null});}catch(_){}}});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
