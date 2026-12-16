/* Lucid Videos (2026-12-16): a clean "paste a link" view plus a separate History.
 * Pasting a YouTube video or playlist link opens exactly that; earlier videos
 * stay in History (nothing is deleted). "Quiz me" uses the existing quiz flow.
 * Loaded after lucid-integration.js and lucid-learner.js; wraps, never removes.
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
 * 4. VIDEOS: clean paste view + History
 * ===================================================================== */
let videoTab='watch',historyCache=null,historyFilter='';
function setVideoTab(t){
  videoTab=t;
  document.querySelectorAll('#video [data-vtab]').forEach(b=>{const on=b.dataset.vtab===t;b.classList.toggle('active',on);b.setAttribute('aria-selected',on?'true':'false');});
  const w=$('lxVideoWatch'),h=$('lxVideoHistory');if(w)w.hidden=t!=='watch';if(h)h.hidden=t!=='history';
  if(t==='history')renderHistory(true);
}
window.setLucidVideoTab=setVideoTab;
function renderVideoView(){
  const has=!!(S().currentVideoContext&&S().currentVideoContext.resource_id)||!!window.currentLucidVideoResourceId;
  const empty=$('lxVideoEmpty'),stage=$('lxVideoStage');
  if(empty)empty.hidden=has;if(stage)stage.hidden=!has;
}
async function renderHistory(refresh){
  const host=$('lxVideoHistoryList');if(!host||!uid())return;
  if(refresh||!historyCache){
    host.innerHTML='<p class="muted small-text">Loading your videos…</p>';
    const {data,error}=await db().from('lucid_resources').select('id,title,type,metadata,created_at').eq('owner_id',uid()).in('type',['video','playlist']).order('created_at',{ascending:false});
    if(error){host.innerHTML='<p class="muted small-text">Could not load history: '+esc(error.message)+'</p>';return;}
    const vids=(data||[]).filter(x=>x.type==='video'),ids=vids.map(x=>x.id);
    let sess=[];
    if(ids.length){const r=await db().from('video_sessions').select('resource_id,started_at,ended_at,completed').eq('user_id',uid()).in('resource_id',ids);sess=r.data||[];}
    const last=new Map(),done=new Set();
    sess.forEach(s=>{const at=s.ended_at||s.started_at;if(!last.has(s.resource_id)||at>last.get(s.resource_id))last.set(s.resource_id,at);if(s.completed)done.add(s.resource_id);});
    const inPlaylist=new Set();
    (data||[]).filter(x=>x.type==='playlist').forEach(p=>((p.metadata&&p.metadata.items)||[]).forEach(it=>inPlaylist.add(it.resource_id)));
    historyCache={playlists:(data||[]).filter(x=>x.type==='playlist'),videos:vids.filter(v=>!inPlaylist.has(v.id)),last,done};
  }
  const f=historyFilter.toLowerCase();
  const match=x=>!f||String(x.title||'').toLowerCase().includes(f);
  const items=[].concat(historyCache.playlists.map(p=>({kind:'playlist',r:p,at:p.created_at})),historyCache.videos.map(v=>({kind:'video',r:v,at:historyCache.last.get(v.id)||v.created_at}))).filter(x=>match(x.r)).sort((a,b)=>String(b.at).localeCompare(String(a.at)));
  if(!items.length){host.innerHTML='<div class="lx-empty-inline">'+ic('video',18)+'<span>'+(f?'No videos match "'+esc(historyFilter)+'".':'No videos yet. Paste a YouTube link in Watch to add one.')+'</span></div>';return;}
  host.innerHTML=items.map(x=>{
    const thumb=(x.r.metadata&&(x.r.metadata.thumbnail||x.r.metadata.thumbnail_url))||'';
    const count=x.kind==='playlist'?((x.r.metadata&&x.r.metadata.items)||[]).length:0;
    const sub=x.kind==='playlist'?'Playlist · '+count+' video'+(count===1?'':'s'):(historyCache.done.has(x.r.id)?'Watched':historyCache.last.has(x.r.id)?'Last watched '+relDay(x.at):'Added '+relDay(x.r.created_at));
    return '<button type="button" class="lx-hist-item" data-id="'+esc(x.r.id)+'" data-kind="'+x.kind+'">'+(thumb&&/^https:\/\/i\.ytimg\.com\//.test(thumb)?'<img src="'+esc(thumb)+'" alt="" loading="lazy">':'<span class="lx-hist-ph">'+ic(x.kind==='playlist'?'layers':'video',18)+'</span>')+'<span class="lx-hist-text"><strong>'+esc(x.r.title||'Untitled video')+'</strong><small>'+esc(sub)+'</small></span><span class="lx-hist-open">Open</span></button>';
  }).join('');
  host.querySelectorAll('.lx-hist-item').forEach(b=>b.onclick=async()=>{
    b.disabled=true;
    try{setVideoTab('watch');await window.openLucidResource(b.dataset.id);}catch(e){toast('Could not open: '+(e.message||e),'⚠');}
    finally{b.disabled=false;}
  });
}
function relDay(at){if(!at)return '';const d=Math.round((Date.now()-new Date(at).getTime())/DAY);return d<=0?'today':d===1?'yesterday':d<30?d+' days ago':new Date(at).toLocaleDateString(undefined,{day:'numeric',month:'short'});}
function videoOverrides(){
  // The playlist panel shows only what is open now: the chosen playlist, or the single video.
  let standaloneAll=[];
  function drawSingle(id){
    const list=$('videoPlaylistList');const it=standaloneAll.find(x=>x.resource_id===id);
    window.lucidVideoPlaylistItems=it?[it]:[];
    if(list){
      list.innerHTML='';
      if(!it)list.innerHTML='<p class="muted small-text">Paste a link above to start. Earlier videos are in History.</p>';
      else{
        const b=document.createElement('button');b.type='button';b.className='secondary-button btn-sm';b.style.cssText='text-align:left;display:flex;justify-content:space-between;gap:8px;align-items:center;';
        const t=document.createElement('span');t.textContent=it.title||(it.resource&&it.resource.title)||'Video';
        const m=document.createElement('span');m.className='muted';m.textContent=it.progress&&it.progress.completed?'✓':(window.formatLucidDuration?window.formatLucidDuration(it.progress&&it.progress.watchedContent||0):'')+' watched';
        b.append(t,m);b.onclick=()=>window.selectLucidVideo(it.resource_id);list.appendChild(b);
      }
    }
    const title=$('videoPlaylistTitle');if(title)title.textContent=it?'Single video':'Nothing open';
    const count=$('videoPlaylistCount');if(count)count.textContent=it?1:0;
    const h=$('lxPlaylistHeading');if(h)h.textContent='Now open';
    const label=$('videoProgressLabel');if(label)label.textContent=(it&&it.progress&&it.progress.completed?1:0)+' of '+(it?1:0)+' completed';
    const pct=$('videoProgressPercent'),bar=$('videoProgressBar');
    if(!it){if(pct)pct.textContent='0%';if(bar)bar.style.width='0%';}
    else if(window.updateLucidVideoProgressUI)try{window.updateLucidVideoProgressUI();}catch(_){}
  }
  const baseLoad=window.loadLucidVideoLibrary;
  if(typeof baseLoad==='function'&&!baseLoad.__lx){
    window.loadLucidVideoLibrary=async function(pref){
      if(!uid())return [];
      if(typeof pref==='string'&&pref.startsWith('__video__:')){window.lxVideoFocusId=pref.slice(10);pref='__standalone__';}
      if(!pref)pref=window.lxVideoPlaylistId||'__standalone__';
      window.lxVideoPlaylistId=pref==='__standalone__'?null:pref;
      const items=await baseLoad.call(this,pref);
      historyCache=null;
      if(pref==='__standalone__'){
        standaloneAll=items||[];
        const keep=window.lxVideoPendingFocus||window.lxVideoFocusId||null;
        drawSingle(keep);renderVideoView();
        return window.lucidVideoPlaylistItems;
      }
      const h=$('lxPlaylistHeading');if(h)h.textContent='Playlist';
      renderVideoView();
      return items;
    };
    window.loadLucidVideoLibrary.__lx=true;
  }
  const baseSelect=window.selectLucidVideo;
  if(typeof baseSelect==='function'&&!baseSelect.__lx){
    window.selectLucidVideo=async function(id){
      const inPlaylist=window.lxVideoPlaylistId&&(window.lucidVideoPlaylistItems||[]).some(x=>x.resource_id===id);
      if(!inPlaylist){
        window.lxVideoFocusId=id;window.lxVideoPlaylistId=null;
        if(!standaloneAll.some(x=>x.resource_id===id)){window.lxVideoPendingFocus=id;try{await window.loadLucidVideoLibrary('__standalone__');}finally{window.lxVideoPendingFocus=null;}}
        else drawSingle(id);
      }
      {const st=$('lxVideoStage'),em=$('lxVideoEmpty');if(st)st.hidden=false;if(em)em.hidden=true;}
      const r=await baseSelect.apply(this,arguments);
      renderVideoView();
      return r;
    };
    window.selectLucidVideo.__lx=true;
  }
  const baseOpenRes=window.openLucidResource;
  if(typeof baseOpenRes==='function'&&!baseOpenRes.__lx){
    window.openLucidResource=async function(id){
      window.lxVideoPendingFocus=id;
      try{return await baseOpenRes.apply(this,arguments);}finally{window.lxVideoPendingFocus=null;}
    };
    window.openLucidResource.__lx=true;
  }
  // Pasting a link opens exactly that video or playlist.
  window.loadYoutubeURL=async function(url){
    const input=String(url||'').trim();if(!input){toast('Paste a YouTube video or playlist link first.','⚠');return;}
    if(!/^(https?:\/\/)?((www|m|music)\.)?(youtube\.com|youtu\.be)\//i.test(input)){toast('That does not look like a YouTube link.','⚠');return;}
    const status=$('videoImportStatus');const btn=$('lxPasteBtn');
    if(status)status.textContent='Opening…';if(btn){btn.disabled=true;btn.textContent='Opening…';}
    try{
      const imported=await window.invokeLucidFunction('youtube-import',{url:input});
      const saved=await window.persistLucidYouTubeImport(imported,input);
      openPage('video');setVideoTab('watch');
      const first=saved.items&&saved.items[0]&&saved.items[0].resource_id;
      const items=await window.loadLucidVideoLibrary(saved.playlistResourceId||('__video__:'+first));
      const pick=first||(items[0]&&items[0].resource_id);
      if(pick){const sel=Promise.resolve(window.selectLucidVideo(pick));sel.catch(e=>toast('Could not open the video: '+(e.message||e),'⚠'));await Promise.race([sel,new Promise(r=>setTimeout(r,6000))]);}
      ['videoUrlInput','ytURL','lxPasteInput'].forEach(id=>{const el=$(id);if(el)el.value='';});
      if(status)status.textContent=saved.playlistResourceId?'Playlist opened. It is also saved in History.':'Video opened. It is also saved in History.';
      try{closeModal('videoImportModal');}catch(_){}
    }catch(e){if(status)status.textContent='Could not open this link: '+(e.message||e);toast('YouTube link failed: '+(e.message||e),'⚠');}
    finally{if(btn){btn.disabled=false;btn.textContent='Open';}}
  };
  window.loadYoutubeVideo=function(){const el=$('ytURL');window.loadYoutubeURL(el&&el.value);};
  const hi=$('lxHistorySearch');if(hi)hi.addEventListener('input',()=>{historyFilter=hi.value;renderHistory(false);});
  const pf=$('lxPasteForm');if(pf)pf.addEventListener('submit',e=>{e.preventDefault();const sel=$('lxPasteCatalogue'),pc=$('videoPageCatalogue');if(sel&&pc){pc.value=sel.value;}window.loadYoutubeURL($('lxPasteInput').value);});
  const cs=$('lxPasteCatalogue'),pc=$('videoPageCatalogue');
  if(cs&&pc){const sync=()=>{const v=cs.value;cs.innerHTML=pc.innerHTML;cs.value=v||pc.value;};sync();new MutationObserver(sync).observe(pc,{childList:true});}
}

function boot(){
  videoOverrides();renderVideoView();
  const baseAuth=window.updateLucidAuthUI;
  if(typeof baseAuth==='function'&&!baseAuth.__lxv){
    window.updateLucidAuthUI=async function(session){
      const r=await baseAuth.apply(this,arguments);
      if(!(session&&session.user)){historyCache=null;window.lxVideoFocusId=null;renderVideoView();}
      return r;
    };
    window.updateLucidAuthUI.__lxv=true;
  }
  if(window.decorateLucidIcons)window.decorateLucidIcons();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
