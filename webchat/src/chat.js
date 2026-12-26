import {scopedKey} from './learner.js';
import {records,factKey,resolve} from './facts.js';
import {timetable} from './timetable.js';
const confirmed=new Set();
import './pip.js';
import {mountBackdrop,mountWelcome,mountHistory,mountPlanner,renderReply} from './workspace.tsx';
import {rank,passages} from './retrieval.js';
import rankModel from './rank-model.json';
import {packText,fitsMaterial,MAX_COMPRESSED,MAX_MESSAGES,utf8Length,clipBytes,compactContext} from './budget.js';
import {extract,htmlText,MAX_TEXT} from './material.js';
const $=id=>document.getElementById(id),el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n};
let retry=null,materials=[],links=[],messages=[],selected=null,epoch=0,pending=null,working=false,activeRequest=null;
let lastActivity=Date.now(),idleLimit=30,recall=null,attempts=0,known=0,recallQueue=[],recallCompleted=new Set();
import {mountCompanion} from './companion.js';
const layout=document.querySelector('.chat-layout'),mobile=matchMedia('(max-width:760px)');
const embedded=layout.classList.contains('embedded-chat');
const companion=embedded?{follow(){}}:mountCompanion();
function pane(next){layout.dataset.pane=next;for(const b of document.querySelectorAll('.mobile-nav button'))b.setAttribute('aria-pressed',String(b.dataset.pane===next));companion.follow(next)}
for(const b of document.querySelectorAll('.mobile-nav button'))b.onclick=()=>pane(b.dataset.pane);mobile.addEventListener('change',()=>pane('chat'));pane('chat');
function progress(){ $('study-progress').textContent=attempts+(attempts===1?' recall attempt · ':' recall attempts · ')+known+' understood (self-rated)' }
function resetPractice(){recall=null;attempts=0;known=0;recallQueue=[];recallCompleted.clear();for(const id of ['practice-source','practice-prompt','practice-reference'])$(id).textContent='';$('practice-answer').value='';if($('practice-dialog').open)$('practice-dialog').close();progress()}
function practice(){if(!materials.length){status('Import study notes before starting recall practice.');pane('materials');return}
 if(!recallQueue.length){recallQueue=passages(materials).filter(p=>p.text.length>=45).slice(0,100).filter(p=>!recallCompleted.has(p.label));if(!recallQueue.length){recallCompleted.clear();recallQueue=passages(materials).filter(p=>p.text.length>=45).slice(0,100)}}
 if(!recallQueue.length){status('Add a longer note to make a recall exercise.');return}
 recall=recallQueue.shift();const words=recall.text.split(/\s+/),clue=words.slice(0,Math.min(5,Math.max(1,words.length-2))).join(' ');$('practice-source').textContent=recall.label;$('practice-prompt').textContent='Recall the main idea from this clue: “'+clue+'…”';$('practice-reference').textContent=recall.text;$('practice-reference').hidden=true;$('practice-grade').hidden=true;$('practice-answer').value='';$('practice-reveal').hidden=false;if(!$('practice-dialog').open)$('practice-dialog').showModal();emotion('reading','Try to recall it first.')}
function evidence(){const query=$('chat-question').value.trim()||$('chat-search').value.trim();if(!query){status('Type a question or search term first.');return}
 const facts=resolve(query,materials,confirmed),root=$('evidence-box');root.replaceChildren();root.hidden=false;
 if(facts.some(f=>f.hits.length)){
  root.append(button('Close',()=>{root.hidden=true},'quiet'));
  for(const {type,hits,choice,conflict} of facts){
   const heading=choice?[choice.subject,type,choice.value,choice.time,choice.zone,choice.confirmed?'· confirmed':'· quoted'].filter(Boolean).join(' '):type+' · '+(hits.length?'Confirm the subject and notice':'Missing evidence');
   root.append(el('strong',heading));
   if(conflict)root.append(el('p','Conflicting or unverified information. Check your timetable before making changes.'));
   for(const r of hits){
    const row=el('div',undefined,'chat-link-card');
    const state=r.uncertain?'Unverified':r.confirmed?'Confirmed':r.correction?'Correction':hits.some(other=>other.supersedes&&other.supersedes===r.notice)?'Earlier notice':'Source';
    row.append(el('strong',state+' · '+r.value),el('p',r.location+(r.issued?' · issued '+r.issued:'')),el('blockquote',r.text));
    if(!r.uncertain)row.append(button(r.confirmed?'Unconfirm':'Confirm',()=>{
     if(r.confirmed)confirmed.delete(r.key);
     else{for(const old of hits)if(old.subject===r.subject)confirmed.delete(old.key);confirmed.add(r.key)}
     notifyDecision();evidence();
    },'quiet'));
    row.append(button('Link passage',()=>addLink(r.location,r.text),'quiet'));root.append(row);
   }
  }
  status(embedded?'Local evidence only. Saved courses retain confirmed evidence until removal.':'Local evidence only. These choices last for this session.');return;
 }
 const hits=rank(query,materials,rankModel,3);
 root.append(el('strong',hits.length?'Suggested passages · local ranking':'No strong passage found. Add a relevant source or ask a general question.'),button('Close',()=>{root.hidden=true},'quiet'));
 for(const hit of hits){const row=el('div',undefined,'chat-link-card');row.append(el('strong',hit.label),el('p',hit.text.slice(0,220)),button('Link passage',()=>addLink(hit.label,hit.text),'quiet'));root.append(row)}
 status('Suggestions are not sent until you link and review them.');}
$('study-evidence').onclick=()=>run(evidence);$('study-practice').onclick=()=>run(practice);
$('practice-reveal').onclick=()=>{$('practice-reference').hidden=false;$('practice-grade').hidden=false;$('practice-reveal').hidden=true};
function rateRecall(good){if(!recall)return;attempts++;if(good){known++;recallCompleted.add(recall.label)}else recallQueue.push(recall);progress();emotion(good?'happy':'concerned',good?'Nice work!':'We can revisit that.');recall=null;$('practice-dialog').close();status(good?'Recall marked understood.':'Passage moved to the end of the practice queue.')}
$('practice-again').onclick=()=>rateRecall(false);$('practice-known').onclick=()=>rateRecall(true);$('practice-close').onclick=()=>{if(recall)recallQueue.unshift(recall);recall=null;$('practice-dialog').close()};$('practice-dialog').addEventListener('cancel',()=>{if(recall)recallQueue.unshift(recall);recall=null});
let emotionTimer;
const emotion=(state,line)=>{clearTimeout(emotionTimer);document.body.dataset.pip=state;$('pip-state').textContent=line;if(['happy','concerned'].includes(state))emotionTimer=setTimeout(()=>{document.body.dataset.pip='idle'},2200)};
function preference(key,fallback){try{return localStorage.getItem(scopedKey(key))||fallback}catch{return fallback}}
function savePreference(key,value){try{localStorage.setItem(scopedKey(key),value)}catch{}}
function clearSession(reason){confirmed.clear();$('import-results').textContent='';resetThread();const cleared=clearArchived();closePlanner();resetPractice();materials=[];$('evidence-box').replaceChildren();$('evidence-box').hidden=true;selected=null;for(const id of ['chat-outbound','syllabus-url','paste-text','chat-search','chat-token','chat-upload'])$(id).value='';$('chat-file-title').textContent='Material preview';$('chat-file-text').textContent='No file selected.';$('chat-file-meta').textContent='Open a local file or import a public syllabus.';$('chat-link').disabled=true;renderMaterials();emotion('idle','Ready for a fresh start.');if(cleared)status(reason);lastActivity=Date.now()}
function checkIdle(){if(Date.now()-lastActivity>=idleLimit*60000){clearSession('Session erased after '+idleLimit+' minutes of inactivity. Original files are untouched.');return true}return false}
function touch(){checkIdle();lastActivity=Date.now()}
idleLimit=Number(preference('pip-idle-minutes','30'));if(![5,15,30,60].includes(idleLimit))idleLimit=30;$('idle-limit').value=String(idleLimit);
function describeIdle(){$('idle-status').textContent='Clears chat and materials after '+idleLimit+' minutes idle.'}
describeIdle();$('idle-limit').onchange=()=>{idleLimit=Number($('idle-limit').value);savePreference('pip-idle-minutes',String(idleLimit));describeIdle();touch()};
for(const event of ['pointerdown','keydown','input','change'])document.addEventListener(event,touch,{capture:true,passive:true});
window.addEventListener('focus',checkIdle);window.addEventListener('pageshow',checkIdle);document.addEventListener('visibilitychange',checkIdle);const idleTimer=setInterval(checkIdle,1000);
window.addEventListener('studypilot:leave',()=>clearInterval(idleTimer));
for(const [id,key,def] of [['pip-hat','hat','none'],['pip-glasses','glasses','round']]){const select=$(id),value=preference('pip-'+key,def);if([...select.options].some(o=>o.value===value))select.value=value;$('pip-scene').dataset[key]=select.value;select.onchange=()=>{$('pip-scene').dataset[key]=select.value;savePreference('pip-'+key,select.value)}}
const status=txt=>{$('chat-status').textContent=txt};
const run=async fn=>{try{await fn()}catch(e){status(String(e.message||e))}finally{controls()}};
function button(txt,fn,cls='secondary'){const b=el('button',txt,cls);b.onclick=()=>run(fn);return b}
function controls(){$('chat-review').disabled=working;$('chat-send').disabled=working;$('chat-save').disabled=!messages.length;$('chat-stop').hidden=!working;}
function renderLinks(){if(retry)retry.text='';pending=null;const root=$('chat-links');root.replaceChildren();$('chat-count').textContent=links.length;for(const [i,x] of links.entries()){const card=el('div',undefined,'chat-link-card');card.append(el('strong',(x.label.startsWith('Lesson · ')?'Current lesson · ':'Pinned · ')+x.label),el('p',x.text.slice(0,120)+(x.text.length>120?'…':'')),button('Remove',()=>{links.splice(i,1);renderLinks()},'quiet'));root.append(card)}}
function addLink(label,text){const original=text.trim().length;text=text.trim().slice(0,750).replace(/[\uD800-\uDBFF]$/,'');if(!text)throw Error('No readable text in this passage.');if(links.length>=3)throw Error('Maximum three linked passages. Remove one to continue.');if(links.some(x=>x.label===label&&x.text===text))return;links.push({original,label:label.slice(0,200),text});renderLinks();status('Passage linked locally. Review before sending.')}
function notifyDecision(){
 const sources=materials.map(({label,kind,text})=>({label,kind,text}));
 const available=new Set(records(sources).map(factKey));
 for(const key of confirmed)if(!available.has(key))confirmed.delete(key);
 document.dispatchEvent(new CustomEvent('studypilot:decision',{detail:{sources,keys:[...confirmed]}}));
}
document.addEventListener('studypilot:restore-facts',e=>{for(const key of e.detail)confirmed.add(key)});
function removeSource(index){
 if(working||!confirm('Remove this source and invalidate dependent plans?'))return;
 epoch++;retry=null;materials.splice(index,1);links=[];selected=null;pending=null;
 resetPractice();renderLinks();renderMaterials();
 $('chat-outbound').value='';
 for(const id of ['chat-file-title','chat-file-text','chat-file-meta','evidence-box','import-results','source-report'])$(id).replaceChildren();
 $('chat-link').disabled=true;notifyDecision();
}
function renderMaterials(){const list=$('chat-files');list.replaceChildren();for(const [i,m] of materials.entries()){const b=button(m.label,()=>{preview(i);pane('preview')},'chat-file'+(selected===i?' active':''));b.append(el('small',m.kind.toUpperCase()+' · '+m.characters+' characters'));list.append(b,button("Remove "+m.label,()=>removeSource(i),"quiet"))}$('chat-folder-label').textContent=materials.length+(materials.length===1?' material':' materials')+' · local browser';$('chat-forget').hidden=!materials.length;const original=materials.reduce((a,m)=>a+m.originalBytes,0),stored=materials.reduce((a,m)=>a+m.data.length,0);$('storage-budget').textContent=stored?Math.ceil(stored/1024)+' KB / '+MAX_COMPRESSED/1024+' KB local budget · '+Math.round(100*(1-stored/original))+'% saved':'0 KB / '+MAX_COMPRESSED/1024+' KB local budget'}
function preview(index){const m=materials[index];if(!m)return;selected=index;$('chat-file-title').textContent=m.label;$('chat-file-meta').textContent=m.kind.toUpperCase()+' · '+m.characters+' characters';$('chat-file-text').textContent=m.text;$('chat-link').disabled=!m.text;renderMaterials()}
function addMaterial(label,kind,text){if(materials.length>=20)throw Error('Maximum 20 local materials. Clear or start with a smaller set.');if(!text.trim())throw Error('No extractable text. Scanned PDFs need OCR before import.');const packed=packText(text.slice(0,MAX_TEXT));if(!fitsMaterial(materials,packed))throw Error('Local material budget reached. Clear existing material or import a smaller passage.');materials.push(Object.assign(packed,{label:label.slice(0,300),kind}));recallQueue=[];preview(materials.length-1);emotion('reading','Let’s read this together.');status('Material loaded locally. Select a passage to link.')}
async function upload(){
 const generation=epoch,files=Array.from($('chat-upload').files),results=[];
 $('chat-upload').value='';
 for(const [i,f] of files.entries()){
  const result={name:f.name};
  results.push(result);
  try{
   if(i>=10)throw Error('10 files per batch. Import separately.');
   if(f.size>2*1024*1024)throw Error('Larger than 2 MB. Paste an excerpt.');
   const kind=f.name.split('.').pop().toLowerCase();
   if(!['pdf','docx','txt','md','csv','json'].includes(kind))throw Error('Unsupported file type.');
   const text=await extract(kind,await f.arrayBuffer(),result);
   if(generation!==epoch)return;
   addMaterial(f.name,kind,text);result.warnings=timetable(text)?.errors.join('. ');
  }catch(e){result.error=e.message}
  if(generation!==epoch)return;
  $('import-results').textContent=results.filter(r=>!r.error).length+' of '+files.length+' imported\n'+results.map(r=>
   r.name+' · '+(r.error||r.warnings||((r.pages?'pages 1–'+r.pages+' of '+r.totalPages:'loaded')+(r.truncated?' · truncated, paste remaining text':'')))).join('\n');
 }
 return results;
}
async function syllabus(){const value=$('syllabus-url').value.trim();if(!value)throw Error('Paste a public HTTPS syllabus link.');const generation=epoch;$('syllabus-fetch').disabled=true;status('Retrieving public syllabus. Only the link is sent.');try{const response=await fetch('/api/syllabus',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:value,confirm:true})});const data=await response.json();if(!response.ok)throw Error(data.error||'Could not retrieve syllabus.');let text=data.kind==='html'?htmlText(data.text):data.kind==='text'?data.text:await extract(data.kind,Uint8Array.from(atob(data.base64),x=>x.charCodeAt(0)));if(generation!==epoch)return;addMaterial(data.url,data.kind,text);pane('preview')}finally{$('syllabus-fetch').disabled=false}}
function search(){const q=$('chat-search').value.trim();if(!q){renderMaterials();return}const hits=rank(q,materials,rankModel,12),root=$('chat-files');root.replaceChildren();for(const h of hits){const card=el('article',undefined,'chat-link-card');card.append(el('strong',h.label),el('p',h.text.slice(0,240)),button('Read',()=>{preview(h.index);pane('preview')},'quiet'),button('Link',()=>addLink(h.label,h.text),'quiet'));root.append(card)}if(!hits.length)root.append(el('p','No strong matching passages. Try another term.','hint'));status(hits.length+(hits.length===1?' matching passage.':' matching passages.'))}
function prune(){while(messages.length>MAX_MESSAGES)messages.shift();const nodes=$('chat-thread').querySelectorAll('.chat-message');for(let i=0;i<nodes.length-MAX_MESSAGES;i++)nodes[i].remove()}
function append(role,text,labels=[]){const article=el('article',undefined,'chat-message '+(role==='You'?'you':'pip')),body=el('div',text,'body');article.append(el('h3',role),body);if(labels.length)article.append(el('p',labels.join(' · '),'sources'));$('chat-thread').append(article);$('chat-empty').hidden=true;showBackdrop();$('chat-thread').scrollTop=$('chat-thread').scrollHeight;return body}
function resetThread(){retry=null;$('evidence-box').replaceChildren();$('evidence-box').hidden=true;epoch++;activeRequest?.abort();activeRequest=null;working=false;pending=null;messages=[];links=[];$('chat-question').value='';$('chat-outbound').value='';if($('chat-consent').open)$('chat-consent').close('cancel');$('chat-thread').querySelectorAll('.chat-message').forEach(n=>n.remove());$('chat-empty').hidden=false;renderLinks();controls()}
function clearMaterials(){
 if(working||!confirm('Remove '+materials.length+' materials and '+links.length+' links? Approved dialogue remains.'+(embedded?' The attached timetable and its proposed changes will be removed.':'')))return;
 confirmed.clear();retry=null;epoch++;selected=null;materials=[];links=[];resetPractice();renderLinks();renderMaterials();
 for(const id of ['chat-file-title','chat-file-text','chat-file-meta','evidence-box','import-results','source-report'])$(id).replaceChildren();
 for(const id of ['paste-text','chat-search','chat-outbound','syllabus-url'])$(id).value='';
 $('chat-link').disabled=true;
 document.querySelectorAll('#chat-thread .sources').forEach(n=>n.remove());
 document.dispatchEvent(new Event('studypilot:cleared'));status('Materials and links cleared.');
}
function promptFor(q,source){
 const max=source==='demo'?1600:2200,bytes=source==='demo'?2700:5500;
 let text='Question: '+q;
 const add=(label,body)=>{
  const space=max-text.length-label.length;
  if(space<=0)return '';
  const excerpt=clipBytes(body.slice(0,space).replace(/[\uD800-\uDBFF]$/,''),bytes-utf8Length(text+label));
  if(excerpt)text+=label+excerpt;
  return excerpt;
 };
 for(const a of links)a.included=add('\n\nSource: '+a.label+'\n',compactContext(a.text));
 if($('chat-history').checked&&messages.length)add('\n\nRecent discussion:\n',messages.slice(-2).map(x=>x.role+': '+x.text).join('\n'));
 return text;
}
async function review(){if(working)throw Error('A request is running.');const q=$('chat-question').value.trim();if(!q)throw Error('Enter a question.');if(retry&&q!==retry.text.trim()&&!retry.edited)retry=null;const plan=/^(?:please\s+)?(?:(?:i (?:want|would like|need) to|help me)\s+(?:learn|study)|(?:plan|create|build)\s+(?:me\s+)?(?:a\s+)?course\s+(?:on|about|for)|learn)\s+(.+)/i.exec(q);if(!embedded&&plan){openPlanner(plan[1].slice(0,100));$('chat-question').value='';return}const source=$('chat-source').value;if(source==='cloud'&&!$('chat-token').value.trim())throw Error('Enter the dedicated worker access token, or use the shared demo.');if(source==='demo'){
 const before=epoch;
 try{
  const response=await fetch('/api/chat',{cache:'no-store',signal:AbortSignal.timeout(3500)});
  if(response.ok&&!(await response.json()).demo)throw Error('expired');
 }catch(e){if(e.message==='expired')throw Error('Shared demo closed. Use local search, recall, lessons or planning.');status('Availability unknown. Local search and recall still work.')}
 if(before!==epoch||q!==$('chat-question').value.trim()||working||$('chat-consent').open)return;
 }
 const repeat=retry?.epoch===epoch&&retry.source===source&&retry.tier===$('chat-tier').value&&q===retry.text.trim();
 pending={q,source,tier:$('chat-tier').value,epoch,omit:!!retry?.edited};
 $('chat-outbound').value=pending.preview=repeat?retry.text:promptFor(q,source);$('chat-consent').returnValue='cancel';updateCount();$('chat-consent').showModal()}
function updateCount(){
 const text=$('chat-outbound').value,demo=pending?.source==='demo';
 $('source-report').textContent=links.map(a=>a.label+' · '+a.original+' selected / '+(a.included&&text.includes(a.included)?a.included.length+' included':'omitted or edited')).join('\n')+
 (pending?.omit||pending?.preview!==text?'\nEdited request. Original question omitted from history.':'')+'\nLimit: '+(demo?'1600 characters / 2700':'2200 characters / 5500')+' UTF-8 bytes.';
 $('chat-send').disabled=!text.trim()||text.length>(demo?1600:2200)||utf8Length(text)>(demo?2700:5500);
 $('chat-outbound-count').textContent=$('chat-outbound').value.length+' characters · '+utf8Length($('chat-outbound').value)+' bytes · '+$('chat-source').selectedOptions[0].textContent}
async function send(){const req=pending;pending=null;if(!req||req.epoch!==epoch||working)return;const reviewed=$('chat-outbound').value;if(!reviewed.trim())throw Error('The reviewed request is empty.');if(reviewed.length>(req.source==='demo'?1600:2200)||utf8Length(reviewed)>(req.source==='demo'?2700:5500))throw Error('This review is over the request byte budget. Shorten the text.');working=true;const controller=new AbortController();activeRequest=controller;emotion('thinking','Thinking it through…');controls();const edited=req.omit||reviewed!==req.preview;retry=null;
 const question=edited?'[Edited question omitted]':req.q;
 if(edited){links=[];renderLinks()}
 const shown=append('You',question);
 $('chat-outbound').value='';$('source-report').textContent='';
 $('chat-question').value='';const output=append('Pip','Thinking…');let answer='',done=false;status('Waiting for the selected model.');
 try{const token=$('chat-token').value.trim();const response=await fetch('/api/chat',{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(115000)]),method:'POST',headers:{'Content-Type':'application/json',...(req.source==='cloud'?{'X-Study-Token':token}:{})},body:JSON.stringify({message:reviewed,tier:req.tier,source:req.source,confirm:true})});if(!response.ok){const data=await response.json();throw Error(data.error||'Inference failed.')}
  if(!response.body)throw Error('No response stream.');
  const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';
  try{while(true){const part=await reader.read();if(part.done)break;if(req.epoch!==epoch){await reader.cancel();return}buffer+=decoder.decode(part.value,{stream:true});let newline;while((newline=buffer.indexOf('\n'))!==-1){const line=buffer.slice(0,newline).trim();buffer=buffer.slice(newline+1);if(!line.startsWith('data:'))continue;const e=JSON.parse(line.slice(5));if(e.event==='text'&&typeof e.text==='string'){answer+=e.text;if(answer.length>4096)throw Error('Response exceeded the configured size.');output.textContent=answer;$('chat-thread').scrollTop=$('chat-thread').scrollHeight}if(e.event==='error')throw Error(e.message||'Inference failed.');if(e.event==='done'){done=true;if(e.finish==='length')throw Error('Generation limit reached.')}}}}finally{await reader.cancel().catch(()=>{})}
  if(req.epoch!==epoch||controller.signal.aborted)return;if(!done||!answer.trim())throw Error('Model response was incomplete.');renderReply(output,output.textContent);messages.push({role:'You',text:question},{role:'Pip',text:answer});prune();emotion('happy','Let’s check our understanding.');status('Reply received. Check it against your course sources.');storeThread()
 }catch(e){if(req.epoch===epoch){output.textContent=answer?answer+'\n\n[Incomplete response]':'I couldn’t reach the model. Try again.';shown.parentElement.remove();
 retry={epoch,source:req.source,tier:req.tier,text:reviewed,edited};
 $('chat-question').value=edited?reviewed:req.q;emotion('concerned','We can try that again.');status(e.message)}}finally{if(activeRequest===controller){activeRequest=null;working=false;controls()}}}
$('chat-upload').onchange=()=>run(upload);$('syllabus-fetch').onclick=()=>run(syllabus);$('paste-add').onclick=()=>run(()=>{const text=$('paste-text').value.trim();if(!text)throw Error('Paste some syllabus or notes first.');addMaterial('Pasted material '+(materials.length+1),'text',text);$('paste-text').value=''});
$('chat-forget').onclick=clearMaterials;$('chat-new').onclick=()=>{if(working)return;if(remember||!messages.length||confirm('Clear this conversation and linked passages?')){resetThread();threadId=crypto.randomUUID();closePlanner();drawHistory();status('New conversation. Materials remain available.');pane('chat');$('chat-question').focus()}};
$('chat-search-btn').onclick=()=>run(search);$('chat-link').onclick=()=>run(()=>{if(selected===null)return;const m=materials[selected],selection=window.getSelection(),pre=$('chat-file-text'),txt=selection&&pre.contains(selection.anchorNode)&&pre.contains(selection.focusNode)?selection.toString():'';addLink(m.label+(txt?' · selection':' · first passage'),txt||m.text)});
$('chat-save').onclick=()=>{const blob=new Blob([messages.map(m=>m.role+':\n'+m.text).join('\n\n')],{type:'text/plain'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='StudyPilot-conversation.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),500)};
$('chat-question').addEventListener('input',()=>{if(!working)emotion('listening','I’m listening.')});$('chat-review').onclick=()=>run(review);$('chat-stop').onclick=()=>activeRequest?.abort();$('chat-consent').onclose=()=>{if($('chat-consent').returnValue==='send')run(send);else pending=null};$('chat-outbound').oninput=updateCount;$('chat-question').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();run(review)}};
$('chat-source').onchange=()=>{$('chat-disclosure').textContent=$('chat-source').value==='cloud'?'Only reviewed text is sent to the protected Fly worker. The service token is held in this tab.':'Only reviewed text is sent to the shared temporary model. Avoid personal data.';if($('chat-source').value==='cloud')$('access-settings').open=true};
const archiveKey=scopedKey('studypilot-chat-history-v1');
function latestArchive(){return JSON.parse(localStorage.getItem(archiveKey)||'[]').filter(e=>Date.now()-e.updated<idleLimit*60000)}
function syncArchive(){
 try{archive=latestArchive();remember=preference('studypilot-save-chats','off')==='on';$('remember-chats').checked=remember;drawHistory()}catch{}
}
window.addEventListener('storage',event=>{if(!event.key||[archiveKey,scopedKey('studypilot-save-chats')].includes(event.key))syncArchive()});
document.addEventListener('studypilot:archive',syncArchive);
const persisted=new Set();
let remember=preference('studypilot-save-chats','off')==='on',threadId=crypto.randomUUID(),archive=[];
const backdrop=mountBackdrop($('chat-backdrop'));
const planner=mountPlanner($('plan-conversation'),()=>{closePlanner();$('chat-question').focus()});
const history=mountHistory($('thread-shelf'),id=>openThread(id));
const background=$('background-style');
background.value=preference('studypilot-background','grain');
if(!background.value)background.value='grain';
function showBackdrop(){backdrop(background.value,!embedded&&!$('chat-empty').hidden&&!document.hidden)}
function openPlanner(topic=''){if(working)return;$('chat-empty').hidden=true;$('plan-conversation').hidden=false;layout.classList.add('planning');planner(topic);pane('chat');showBackdrop()}
function closePlanner(){$('plan-conversation').hidden=true;layout.classList.remove('planning');planner();$('chat-empty').hidden=Boolean(messages.length);showBackdrop()}
function scopedArchive(){
 const scope=document.body.dataset.chatScope;
 return archive.filter(entry=>entry.scope===scope);
}
function drawHistory(){history(scopedArchive(),threadId,remember)}
function clearArchived(){
 try{localStorage.removeItem(archiveKey)}catch{status('Storage blocked. Saved chats may remain on this device.');return false}
 archive=[];drawHistory();return true;
}
function storeThread(){if(!remember||!messages.length)return;const updated=Date.now();if(embedded&&document.body.dataset.allowArchive!=='true')return status('Unsaved course. This chat stays in memory.');const saved={scope:document.body.dataset.chatScope,id:threadId,title:messages[0].text.slice(0,80),updated,messages:messages.map(({role,text})=>({role,text}))};try{
 const latest=latestArchive();
 if(preference('studypilot-save-chats','off')!=='on'||persisted.has(threadId)&&!latest.some(e=>e.id===threadId))return status('Chat deleted or saving disabled in another tab.');
 const next=[saved,...latest.filter(entry=>entry.id!==threadId)].slice(0,12);
 localStorage.setItem(archiveKey,JSON.stringify(next));persisted.add(threadId);archive=next;drawHistory()}catch{status('Chat was not saved. Export it before leaving.')}}
function openThread(id,fromShelf=true){const entry=scopedArchive().find(item=>item.id===id);if(!entry||working)return;resetThread();threadId=id;persisted.add(id);messages=entry.messages.map(turn=>({...turn}));closePlanner();for(const turn of messages){const node=append(turn.role,turn.text);if(turn.role==='Pip')renderReply(node,turn.text)}drawHistory();controls();if(fromShelf){pane('chat');$('chat-question').focus()}}
try{const entries=remember?JSON.parse(localStorage.getItem(archiveKey)||'[]'):[];archive=Array.isArray(entries)?entries.slice(0,12).filter(entry=>typeof entry.id==='string'&&typeof entry.title==='string'&&Date.now()-entry.updated<idleLimit*60000&&Array.isArray(entry.messages)&&entry.messages.length<=MAX_MESSAGES&&entry.messages.every(turn=>['You','Pip'].includes(turn.role)&&typeof turn.text==='string'&&turn.text.length<=4096)):[];if(remember&&!archive.length)localStorage.removeItem(archiveKey)}catch{archive=[]}
mountWelcome($('chat-empty'),()=>openPlanner(),prompt=>{$('chat-question').value=prompt;$('chat-question').focus()},embedded);
$('plan-new').onclick=()=>embedded?location.assign('/study.html?plan=1'):openPlanner();
$('show-materials').onclick=()=>{pane('materials');document.querySelector('.chat-sidebar').focus()};
$('show-chat-history').onclick=()=>{pane(layout.dataset.pane==='history'?'chat':'history');requestAnimationFrame(()=>$('thread-search')?.focus())};
for(const button of document.querySelectorAll('[data-close-drawer]'))button.onclick=()=>{pane('chat');$('show-materials').focus()};
$('workspace-settings').onclick=()=>$('study-settings').showModal();
for(const [id,key,apply] of [['show-pip','study-show-pip',value=>{$('pip-companion').hidden=!value}],['animate-pip','study-animate-pip',value=>{document.body.dataset.pipMotion=value?'on':'off'}]]){
  const checkbox=$(id);checkbox.checked=preference(key,'on')==='on';apply(checkbox.checked);
  checkbox.onchange=()=>{savePreference(key,checkbox.checked?'on':'off');apply(checkbox.checked)};
}
$('remember-chats').checked=remember;
$('remember-chats').onchange=()=>{remember=$('remember-chats').checked;savePreference('studypilot-save-chats',remember?'on':'off');if(remember)storeThread();else clearArchived();drawHistory()};
$('delete-current').onclick=()=>{
 if(working||!confirm('Delete this chat ('+messages.length+' messages) and its saved copy? Other chats and materials remain.'))return;
 let next;
 try{next=latestArchive().filter(e=>e.id!==threadId);localStorage.setItem(archiveKey,JSON.stringify(next))}catch{return status('Storage blocked. Chat retained.')}
 archive=next;resetThread();threadId=crypto.randomUUID();drawHistory();
};
$('erase-chats').onclick=()=>{if(!confirm('Delete all '+archive.length+' saved chats? The open conversation stays in this tab.'))return;if(clearArchived())status('Saved conversations cleared.');};
background.onchange=()=>{savePreference('studypilot-background',background.value);showBackdrop()};
document.addEventListener('visibilitychange',showBackdrop);
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!document.querySelector('dialog[open]'))pane('chat');if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'&&!document.querySelector('dialog[open]')){event.preventDefault();pane('history');requestAnimationFrame(()=>$('thread-search')?.focus())}});
document.addEventListener('studypilot:scope',()=>{resetThread();threadId=crypto.randomUUID();drawHistory();resumeThread()});
document.addEventListener('studypilot:lesson-context',event=>{run(()=>{const {title,body}=event.detail;links=links.filter(link=>!link.label.startsWith('Lesson · '));addLink('Lesson · '+title,body);$('chat-question').value='Help me understand '+title+'.';pane('chat');$('chat-question').focus()})});
controls();renderMaterials();renderLinks();drawHistory();
function resumeThread(){
 const [recent]=scopedArchive();
 if(recent&&(!embedded||document.body.dataset.allowArchive==='true'))openThread(recent.id,false);else showBackdrop();
}
resumeThread();
if(!embedded&&new URLSearchParams(location.search).has('plan'))openPlanner();

// A lesson link sets a draft only; nothing is sent without review.
const lessonTopic=new URLSearchParams(location.search).get('topic');if(lessonTopic)$('chat-question').value=('Help me understand '+lessonTopic.slice(0,100)+'.').slice(0,1200);

document.addEventListener('studypilot:sources',e=>{
 for(const {label,kind,text} of materials)e.detail.push({label,kind,text});
});
document.addEventListener('studypilot:materials',e=>{
 confirmed.clear();materials=[];selected=null;resetPractice();renderMaterials();
 $('chat-file-text').textContent='';$('chat-file-title').textContent='';$('chat-file-meta').textContent='';
 $('import-results').textContent='';
 for(const {label,kind,text} of e.detail)addMaterial(label,kind,text);
});
