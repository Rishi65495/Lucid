/* Lucid AI answer formatting (2026-12-16, approved by RIKS).
 * Turns the plain text / markdown that the AI returns into clean, readable formatting
 * (headings, bold, lists, tables, code, quotes) wherever an AI answer is shown.
 * Display only: it never changes how AI is called, what is sent, quizzes, timeouts or the local bridge.
 * Safety: markdown is parsed by marked and ALWAYS sanitised by DOMPurify before it is inserted.
 * If either library is missing, a tiny built-in renderer is used that escapes all HTML first.
 */
(function(){
'use strict';
if(window.__lucidFormat)return;
window.__lucidFormat=true;

/* ---------- Load assets (same origin, no CDN dependency) ---------- */
var base=(function(){var s=document.currentScript&&document.currentScript.src;return s?s.replace(/[^\/]*$/,''):'';})();
function addCss(href){if(document.querySelector('link[data-lf]'))return;var l=document.createElement('link');l.rel='stylesheet';l.href=href;l.setAttribute('data-lf','1');document.head.appendChild(l);}
function addJs(src){return new Promise(function(res){var s=document.createElement('script');s.src=src;s.async=false;s.onload=function(){res(true);};s.onerror=function(){res(false);};document.head.appendChild(s);});}
addCss(base+'lucid-format.css?v=1');
var libsReady=Promise.all([
  window.marked?Promise.resolve(true):addJs(base+'vendor/marked.min.js'),
  window.DOMPurify?Promise.resolve(true):addJs(base+'vendor/purify.min.js')
]).then(function(){
  if(window.marked&&window.marked.setOptions)window.marked.setOptions({gfm:true,breaks:true});
  if(window.DOMPurify&&window.DOMPurify.addHook){
    window.DOMPurify.addHook('afterSanitizeAttributes',function(node){
      if(node.tagName==='A'){node.setAttribute('target','_blank');node.setAttribute('rel','noopener noreferrer');}
    });
  }
  rescanAll();
});

var PURIFY_CFG={
  ALLOWED_TAGS:['p','br','strong','b','em','i','u','s','del','code','pre','blockquote','ul','ol','li','h1','h2','h3','h4','h5','h6','hr','table','thead','tbody','tr','th','td','a','span','sup','sub'],
  ALLOWED_ATTR:['href','title','align','start','colspan','rowspan'],
  ALLOWED_URI_REGEXP:/^(?:https?:|mailto:)/i
};

/* ---------- Clean up common AI quirks before parsing ---------- */
function tidy(src){
  var t=String(src==null?'':src).replace(/\r\n?/g,'\n').trim();
  // Whole answer wrapped in ```markdown ... ``` → unwrap.
  var m=t.match(/^```(?:markdown|md|text)?\s*\n([\s\S]*?)\n```$/i);
  if(m)t=m[1].trim();
  // "• item" / "· item" bullets → markdown bullets.
  t=t.replace(/^([ \t]*)[•·▪●◦]\s+/gm,'$1- ');
  // A list or table that starts right after a text line needs a blank line before it.
  var LI=/^\s*(?:[-*+]|\d+[.)])\s/;
  t=t.split('\n').map(function(line,i,arr){var prev=i?arr[i-1]:'';return (LI.test(line)&&prev.trim()&&!LI.test(prev)&&!/^\s/.test(prev))?'\n'+line:line;}).join('\n');
  t=t.replace(/([^\n|])\n(\|[^\n]*\|\s*\n\|?\s*:?-{2,})/g,'$1\n\n$2');
  // Headings written without a space ("##Title").
  t=t.replace(/^(#{1,6})([^#\s])/gm,'$1 $2');
  return t;
}

/* ---------- Tiny fallback renderer (escapes everything first) ---------- */
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
function inlineMd(s){
  var codes=[];
  s=esc(s).replace(/`([^`\n]+)`/g,function(_,c){codes.push(c);return '\u0000'+(codes.length-1)+'\u0000';});
  s=s.replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>').replace(/__([^_\n]+)__/g,'<strong>$1</strong>')
     .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g,'$1<em>$2</em>').replace(/(^|[^\w])_([^_\n]+)_(?!\w)/g,'$1<em>$2</em>')
     .replace(/~~([^~\n]+)~~/g,'<del>$1</del>');
  return s.replace(/\u0000(\d+)\u0000/g,function(_,i){return '<code>'+codes[+i]+'</code>';});
}
function fallbackRender(src){
  var lines=src.split('\n'),out=[],i=0;
  function isTableSep(l){return /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);}
  function cells(l){return l.trim().replace(/^\||\|$/g,'').split('|').map(function(c){return c.trim();});}
  while(i<lines.length){
    var l=lines[i];
    if(/^\s*```/.test(l)){var code=[];i++;while(i<lines.length&&!/^\s*```/.test(lines[i])){code.push(lines[i]);i++;}i++;out.push('<pre><code>'+esc(code.join('\n'))+'</code></pre>');continue;}
    var h=l.match(/^(#{1,6})\s+(.*)$/);if(h){out.push('<h'+h[1].length+'>'+inlineMd(h[2])+'</h'+h[1].length+'>');i++;continue;}
    if(/^\s*([-*_])\s*\1\s*\1[\s\1]*$/.test(l)){out.push('<hr>');i++;continue;}
    if(/\|/.test(l)&&i+1<lines.length&&isTableSep(lines[i+1])){
      var head=cells(l),rows=[];i+=2;while(i<lines.length&&/\|/.test(lines[i])&&lines[i].trim()){rows.push(cells(lines[i]));i++;}
      out.push('<table><thead><tr>'+head.map(function(c){return '<th>'+inlineMd(c)+'</th>';}).join('')+'</tr></thead><tbody>'+rows.map(function(r){return '<tr>'+r.map(function(c){return '<td>'+inlineMd(c)+'</td>';}).join('')+'</tr>';}).join('')+'</tbody></table>');continue;}
    if(/^\s*>/.test(l)){var q=[];while(i<lines.length&&/^\s*>/.test(lines[i])){q.push(lines[i].replace(/^\s*>\s?/,''));i++;}out.push('<blockquote><p>'+q.map(inlineMd).join('<br>')+'</p></blockquote>');continue;}
    if(/^\s*([-*+]|\d+[.)])\s+/.test(l)){
      var ordered=/^\s*\d/.test(l),items=[];
      while(i<lines.length&&(/^\s*([-*+]|\d+[.)])\s+/.test(lines[i])||(/^\s{2,}\S/.test(lines[i])&&items.length))){
        if(/^\s*([-*+]|\d+[.)])\s+/.test(lines[i]))items.push(lines[i].replace(/^\s*([-*+]|\d+[.)])\s+/,''));else items[items.length-1]+='<br>'+lines[i].trim();i++;}
      out.push((ordered?'<ol>':'<ul>')+items.map(function(x){return '<li>'+inlineMd(x).replace(/&lt;br&gt;/g,'<br>')+'</li>';}).join('')+(ordered?'</ol>':'</ul>'));continue;}
    if(!l.trim()){i++;continue;}
    var para=[];while(i<lines.length&&lines[i].trim()&&!/^(#{1,6}\s|\s*```|\s*>|\s*([-*+]|\d+[.)])\s)/.test(lines[i])){para.push(inlineMd(lines[i]));i++;}
    out.push('<p>'+para.join('<br>')+'</p>');
  }
  return out.join('');
}

/* ---------- Public renderer ---------- */
function renderMarkdown(src){
  var t=tidy(src);
  if(!t)return '';
  if(window.marked&&window.DOMPurify&&window.DOMPurify.isSupported!==false){
    try{
      var html=(window.marked.parse||window.marked)(t);
      return window.DOMPurify.sanitize(html,PURIFY_CFG);
    }catch(e){console.warn('Lucid format: markdown parser failed, using safe fallback',e);}
  }
  return fallbackRender(t);
}
function wrapTables(root){
  root.querySelectorAll('table').forEach(function(tb){
    if(tb.parentNode&&tb.parentNode.classList&&tb.parentNode.classList.contains('lf-table-wrap'))return;
    var w=document.createElement('div');w.className='lf-table-wrap';tb.parentNode.insertBefore(w,tb);w.appendChild(tb);
  });
}
window.lucidRenderMarkdown=renderMarkdown;

/* ---------- Which elements hold AI answers ---------- */
// Whole-answer containers (full markdown).
var BLOCK_SEL=['#aiAnswer','#aiChat .ai-msg.bot','#videoAiResponse','#oralResult','#lucidHomeAgentAnswer'];
// Short AI-written strings inside structured cards (inline formatting only).
var INLINE_SEL=['.lx-findings li > strong','.lx-findings li > span','.lx-action-text > strong','.lx-action-text > small','#aiImprovementPlan .note > strong','#aiImprovementPlan .note > p'];
var SKIP_CLASSES=['thinking','error','user'];

function sourceText(el){
  // Plain text the app put in, keeping line breaks (handles both textContent and "<br>"-joined HTML).
  var c=el.cloneNode(true);
  c.querySelectorAll('br').forEach(function(b){b.replaceWith('\n');});
  return c.textContent;
}
function renderBlock(el){
  if(SKIP_CLASSES.some(function(k){return el.classList.contains(k);}))return;
  if(el.__lfOut!=null&&el.innerHTML===el.__lfOut)return;
  // Keep a leading "<strong>Guide:</strong>" label that the reader's Ask AI adds.
  var label='',first=el.firstChild;
  if(first&&first.nodeType===1&&first.tagName==='STRONG'&&!el.querySelector('.lf-md')){
    label=first.textContent.trim();
    var c=el.cloneNode(true);c.removeChild(c.firstChild);if(c.firstChild&&c.firstChild.nodeName==='BR')c.removeChild(c.firstChild);
    var src=sourceText(c);
  }else{
    var src=sourceText(el);
  }
  if(!src.trim())return;
  var html=renderMarkdown(src);
  el.innerHTML=(label?'<div class="lf-label">'+esc(label.replace(/:\s*$/,''))+'</div>':'')+'<div class="lf-md">'+html+'</div>';
  wrapTables(el);
  el.classList.add('lf-rendered');
  el.__lfOut=el.innerHTML;
  var chat=el.closest&&el.closest('#aiChat');
  if(chat&&chat.scrollHeight-chat.scrollTop-chat.clientHeight<400)chat.scrollTop=chat.scrollHeight;
}
function renderInline(el){
  if(el.__lfOut!=null&&el.innerHTML===el.__lfOut)return;
  if(el.children.length)return; // only plain-text nodes
  var t=el.textContent;
  if(!/[*_`~]/.test(t)){el.__lfOut=el.innerHTML;return;}
  el.innerHTML=window.DOMPurify?window.DOMPurify.sanitize(inlineMd(t),PURIFY_CFG):inlineMd(t);
  el.__lfOut=el.innerHTML;
}

var pending=false;
function rescanAll(){
  pending=false;
  try{
    document.querySelectorAll(BLOCK_SEL.join(',')).forEach(renderBlock);
    document.querySelectorAll(INLINE_SEL.join(',')).forEach(renderInline);
  }catch(e){console.warn('Lucid format:',e);}
}
function schedule(){if(pending)return;pending=true;(window.queueMicrotask||setTimeout)(rescanAll);}

// Oral-recall ("Explain it back") feedback: present the same fields as a tidy list.
function patchLearningResult(){
  var orig=window.formatLearningResult;
  if(typeof orig!=='function'||orig.__lf)return;
  var f=function(result){
    if(result&&result.feedback){
      var rows=[['Score',result.score],['Coverage',result.coverage],['Accuracy',result.accuracy],['Clarity',result.clarity]];
      var md=rows.map(function(r){return '- **'+r[0]+':** '+(r[1]==null?'—':String(r[1]));}).join('\n');
      md+='\n\n**Feedback**\n\n'+String(result.feedback);
      if(result.missing&&result.missing.length)md+='\n\n**Review**\n\n'+result.missing.map(function(x){return '- '+String(x);}).join('\n');
      return md;
    }
    return orig.apply(this,arguments);
  };
  f.__lf=true;window.formatLearningResult=f;
}

function start(){
  patchLearningResult();
  new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true,characterData:true});
  rescanAll();
}
if(document.body)start();else document.addEventListener('DOMContentLoaded',start);
window.lucidFormatRescan=rescanAll;
window.__lucidFormatReady=libsReady;
})();
