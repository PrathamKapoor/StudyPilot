(()=>{
'use strict';
const $=id=>document.getElementById(id);
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
const pilot=window.pilot;
let files=[],selected=null,activeSkill='explain',catalog=null,attachments=[],answerText='',workspaceEpoch=0,loading=false;
const state=t=>{$('message').textContent=t};
let emotionTimer;
let appearance={hat:'none',glasses:'round',language:'en'};
try{const saved=JSON.parse(localStorage.getItem('pip.wardrobe.v1')||'{}');if(['none','cap','grad','beanie'].includes(saved.hat))appearance.hat=saved.hat;if(['round','square','sun','none'].includes(saved.glasses))appearance.glasses=saved.glasses;if(['en','hi','mr'].includes(saved.language))appearance.language=saved.language}catch{}
let speechEvent='welcome';
function speakEvent(event){
 speechEvent=event;const line=window.PipDialogue?.get(appearance.language,event);if(line)$('pip-speech').textContent=line;
}
function setAppearance(){
 $('pip-scene').dataset.hat=appearance.hat;$('pip-scene').dataset.glasses=appearance.glasses;
 $('pip-hat').value=appearance.hat;$('pip-glasses').value=appearance.glasses;$('pip-language').value=appearance.language;
 try{localStorage.setItem('pip.wardrobe.v1',JSON.stringify(appearance))}catch{}
}
setAppearance();speakEvent('welcome');
for(const [id,key] of [['pip-hat','hat'],['pip-glasses','glasses'],['pip-language','language']])$(id).onchange=()=>{appearance[key]=$(id).value;setAppearance();if(key==='language')speakEvent(speechEvent)};
$('pip-speak').onclick=()=>{
 if(!window.speechSynthesis){state('Local speech is unavailable.');return}
 const code={en:'en',hi:'hi',mr:'mr'}[appearance.language];
 const voice=speechSynthesis.getVoices().find(v=>v.localService&&v.lang.toLowerCase().startsWith(code));
 if(!voice){state('No installed local voice for this language. The text stays visible.');return}
 const utterance=new SpeechSynthesisUtterance($('pip-speech').textContent);utterance.voice=voice;utterance.lang=voice.lang;utterance.rate=.93;speechSynthesis.cancel();speechSynthesis.speak(utterance)
};
let lastProgress=null;
async function checkProgress(quiet=false){
 const stats=await pilot.learningProgress(),fingerprint=JSON.stringify(stats),changed=lastProgress!==fingerprint;
 lastProgress=fingerprint;if(quiet&&!changed)return;
 const event=window.PipDialogue?.progress(stats)||'progress_empty';
 emotion(event==='progress_good'?'happy':event==='progress_struggle'?'concerned':'listening','Learning progress checked',4000);
 speakEvent(event);state(stats.attempts+' saved attempts · '+stats.correct+' correct distinct unaided responses · '+stats.due+' topics due for review.')
}
$('check-progress').onclick=()=>run(()=>checkProgress());
$('progress-watch').onchange=()=>{if($('progress-watch').checked)run(()=>checkProgress())};
setInterval(()=>{if($('progress-watch').checked&&!document.hidden&&!loading)run(()=>checkProgress(true))},30000);
function emotion(mode,label,hold=0){
 clearTimeout(emotionTimer);document.body.dataset.pip=mode;$('pip-state').replaceChildren(node('i'),document.createTextNode(label||'Ready to help'));
 const event={listening:'listening',reading:'reading',thinking:'thinking',concerned:'error',happy:label?.includes('Source')?'source':label?.includes('saved')?'saved':label?.includes('Welcome')?'return':'answer'}[mode];
 if(event)speakEvent(event);
 if(hold)emotionTimer=setTimeout(()=>emotion('idle','Ready to help'),hold)
}
function thinking(label){emotion(label?(label.includes('Reading')||label.includes('Searching')||label.includes('Finding')?'reading':'thinking'):'idle',label)}
function button(label,fn,cls='secondary'){const b=node('button',label,cls);b.onclick=()=>run(fn);return b}
async function run(fn){try{await fn()}catch(e){state(e.message.replace(/^Error invoking remote method '[^']+': Error: /,''));emotion('concerned','Let’s try another way',3500)}}
function displayCatalog(result){
 catalog=result.catalog;$('skills').replaceChildren();$('catalog-status').textContent=result.source+' · v'+catalog.version;
 if(!catalog.skills.some(s=>s.id===activeSkill))activeSkill=catalog.skills[0].id;
 for(const skill of catalog.skills){
  const b=button(skill.label,()=>chooseSkill(skill.id),'skill'+(skill.id===activeSkill?' active':''));
  b.title=skill.description;b.dataset.skill=skill.id;$('skills').append(b)
 }
 chooseSkill(activeSkill)
}
function chooseSkill(id){
 const skill=catalog?.skills.find(x=>x.id===id);if(!skill)return;
 activeSkill=id;$('active-skill').textContent=skill.label;$('skill-description').textContent=skill.description;
 for(const b of $('skills').children)b.classList.toggle('active',b.dataset.skill===id)
}
function resetInspector(){
 selected=null;$('file-title').textContent='Course material';$('file-meta').textContent='Select a file from your workspace to read it.';$('source-kind').textContent='—';$('file-text').textContent='Your selected file appears here.';
 for(const id of ['attach-file','open-file','reveal-file','edit-file'])$(id).disabled=true;
 $('note-path').value='';$('note-body').value='';$('note-path').dataset.expected='';$('note-status').textContent='Saving requires native confirmation.'
}
function renderFiles(){
 $('files').replaceChildren();
 for(const f of files){
  const b=button(f.path,()=>readFile(f.path),'file'+(selected?.path===f.path?' active':''));
  b.disabled=!f.readable;b.append(node('small',f.kind.toUpperCase()));b.title=f.path;$('files').append(b)
 }
 if(!files.length)$('files').append(node('p','No supported course files found.','hint'))
}
async function refreshFiles(){
 const epoch=workspaceEpoch;const result=await pilot.listFiles();
 if(epoch!==workspaceEpoch)return;
 files=result.files;renderFiles();state(files.length+' supported files'+(result.truncated?' · listing capped':'')+'.')
}
async function readFile(relative){
 const epoch=workspaceEpoch;thinking('Reading locally');try{
  const result=await pilot.readFile(relative);if(epoch!==workspaceEpoch)return;
  selected=result;$('file-title').textContent=result.path;$('source-kind').textContent=result.kind.toUpperCase();$('file-meta').textContent=result.text.length.toLocaleString()+' characters · local'+(result.truncated?' · partial extract':'');
  $('file-text').textContent=result.text||'No extractable text.';
  $('attach-file').disabled=!result.text;
  $('open-file').disabled=$('reveal-file').disabled=!['txt','md','csv','pdf','docx'].includes(result.kind);
  $('edit-file').disabled=!result.editable;renderFiles();state('Read '+result.path+' locally.')
 }finally{emotion('happy','Source ready',2200)}
}
function addAttachment(label,text){
 const clipped=text.trim().slice(0,650);if(!clipped)return;
 if(attachments.length>=3)attachments.shift();
 attachments.push({label:label.slice(0,200),text:clipped});prepare();state('Passage added to the editable model request. Review before sending.')
}
function prepare(){
 const task=$('task').value.trim(),skill=catalog?.skills.find(s=>s.id===activeSkill);
 const rules=skill?skill.prompt:'Explain the study topic plainly and admit uncertainty.';
 const instruction=catalog?.instructions||'Help the student learn.';
 const blocks=attachments.map(a=>'Source: '+a.label+'\n'+a.text);
 $('prompt').value=[instruction,rules,'Task: '+task,...blocks].join('\n\n').slice(0,2200);
}
function getTask(){const q=$('task').value.trim();if(!q)throw Error('Enter a study task or search topic.');return q}
function showResults(title){const root=$('results');root.replaceChildren(node('p',title,'hint'));return root}
async function findNotes(query=getTask()){
 thinking('Searching local files');
 try{
  const epoch=workspaceEpoch;const r=await pilot.searchFiles(query.slice(0,200));if(epoch!==workspaceEpoch)return;
  const root=showResults(r.hits.length+' relevant passages · '+r.scanned+' files searched'+(r.limited?' · bounded search':''));
  for(const hit of r.hits){
   const article=node('article',undefined,'result'),location=hit.path+' · line '+hit.line;
   article.append(node('strong',location),node('p',hit.excerpt),button('Read file',()=>readFile(hit.path)),button('Add passage',()=>addAttachment(location,hit.excerpt)));root.append(article)
  }
  if(!r.hits.length)root.append(node('p','Try a shorter topic keyword, or open a PDF and select a passage.','hint'));
 }finally{thinking('')}
}
async function findWeb(query=getTask()){
 thinking('Finding web sources');try{
  const epoch=workspaceEpoch,provider=$('web-provider').value;
  const r=await pilot.webSearch({query:query.slice(0,300),provider,confirm:true});if(epoch!==workspaceEpoch)return;const root=showResults(r.provider+' · '+r.results.length+' links');
  for(const result of r.results){const article=node('article',undefined,'result');article.append(node('strong',result.title),node('p',result.snippet),button('Open source ↗',()=>pilot.openUrl(result.url)),button('Add excerpt',()=>addAttachment(result.title+' · '+result.url,result.snippet)));root.append(article)}
  if(!r.results.length)root.append(node('p','No sources returned. Try a more specific query.','hint'));
 }finally{thinking('')}
}
async function model(mode,message){
 if(loading)throw Error('A model request is already running.');
 loading=true;thinking(mode==='plan'?'Planning next action':'Thinking');$('ask').disabled=true;$('propose-tool').disabled=true;
 try{return await pilot.askModel({message,mode,source:$('source').value,tier:$('tier').value,confirm:true})}
 finally{loading=false;thinking('');$('ask').disabled=false;$('propose-tool').disabled=false}
}
function modelDisclosure(){
 const source=$('source').value;
 $('model-disclosure').textContent=source==='demo'?'The reviewed text will be sent to the shared, temporary Fly worker. Avoid personal data.':source==='cloud'?'The reviewed text goes to the configured hosted worker. Avoid personal data.':'The reviewed text goes to the local PocketAI worker on this computer.';
}
function showAnswer(text,truncated=false){
 answerText=text;$('answer').textContent=text+(truncated?'\n\n[Response reached length limit.]':'');$('save-answer').hidden=!text;$('save-session').hidden=!text
}
async function suggest(){
 const epoch=workspaceEpoch;const q=getTask();const result=await model('plan',q);if(epoch!==workspaceEpoch)return;const out=$('tool-proposal');out.hidden=false;out.replaceChildren();
 if(!result.action){out.append(node('p','The model did not return a valid tool request. Use the search or preparation controls directly.'));return}
 const {tool,query}=result.action;out.append(node('p','Suggested: '+tool+' · '+query));
 const actions={search_files:()=>findNotes(query),list_files:refreshFiles,read_file:()=>readFile(query),web_search:()=>findWeb(query),answer:()=>{prepare();$('prompt').focus()}};
 if(Object.hasOwn(actions,tool))out.append(button('Run suggested action',actions[tool]));
}
function sessionList(list){
 $('sessions').replaceChildren();for(const r of list.slice(0,8)){
  const b=button(r.task||'Untitled session',()=>{$('task').value=r.task;$('prompt').value=r.prompt;showAnswer(r.answer);state('Opened a locally saved session.');emotion('happy','Welcome back',2600)},'session-item');b.append(node('small',new Date(r.date).toLocaleDateString()));$('sessions').append(b)
 }
}
async function init(){
 if(!pilot){state('Desktop bridge unavailable. Start the Electron application.');return}
 displayCatalog(await pilot.catalog());sessionList(await pilot.sessions());
 const current=await pilot.workspaceState();if(current){$('folder-label').textContent=current.name;$('folder-label').title=current.path;$('forget-folder').hidden=false;await refreshFiles()}
 try{const c=await pilot.modelConfig();$('source').querySelector('[value=cloud]').disabled=!c.cloud;$('source').querySelector('[value=demo]').disabled=!c.demo;$('source').value=c.cloud?'cloud':'demo';$('backend-status').textContent='Local service ready';if(!c.cloud&&!c.demo){$('ask').disabled=true;$('propose-tool').disabled=true;$('model-disclosure').textContent='No configured cloud worker. Configure STUDYPILOT_MODEL_URL to resume inference.'}else modelDisclosure()}catch(e){$('backend-status').textContent='Local service unavailable';state(e.message)}
}
$('choose-folder').onclick=()=>run(async()=>{
 const result=await pilot.chooseFolder();if(!result)return;
 workspaceEpoch++;attachments=[];$('prompt').value='';$('task').value='';$('results').replaceChildren();$('tool-proposal').hidden=true;showAnswer('');resetInspector();$('folder-label').textContent=result.name;$('folder-label').title=result.path;$('forget-folder').hidden=false;await refreshFiles()
});
$('forget-folder').onclick=()=>run(async()=>{await pilot.forgetFolder();workspaceEpoch++;files=[];attachments=[];resetInspector();renderFiles();$('folder-label').textContent='No folder selected';$('forget-folder').hidden=true;$('results').replaceChildren();$('prompt').value='';$('task').value='';$('tool-proposal').hidden=true;showAnswer('');state('Workspace closed.')});
$('refresh-files').onclick=()=>run(refreshFiles);
$('learning').onclick=()=>run(()=>pilot.openLearning());
$('catalog-update').onclick=()=>run(async()=>displayCatalog(await pilot.updateCatalog()));
$('instructions').onclick=()=>run(async()=>{
 const root=showResults('Agent instructions');root.append(node('p',catalog.instructions));
 try{const r=await pilot.readFile('AGENTS.md');const a=node('article',undefined,'result');a.append(node('strong','Local AGENTS.md'),node('p',r.text.slice(0,1200)),button('Review in inspector',()=>readFile('AGENTS.md')),button('Add to reviewed context',()=>addAttachment('Local AGENTS.md',r.text)));root.append(a)}catch{root.append(node('p','No readable root AGENTS.md in this workspace.','hint'))}
});
for(const [id,skill,prompt] of [['quick-explain','explain','Explain the concept I am struggling with: '],['quick-research','research','Find notes about '],['quick-recall','recall','Create recall questions about '],['quick-plan','plan','Help me plan a 25-minute study session on ']]){
 $(id).onclick=()=>{chooseSkill(skill);if(skill==='plan')$('plan-panel').open=true;$('task').value=prompt;$('task').focus();emotion('listening','I’m listening',4000)}
}
$('find-notes').onclick=()=>run(()=>findNotes());$('find-web').onclick=()=>run(()=>findWeb());
$('propose-tool').onclick=()=>run(suggest);
$('allocate-plan').onclick=()=>run(async()=>{
 const rows=$('plan-topics').value.split(/\r?\n/).filter(x=>x.trim()).map(x=>{
  const m=x.match(/^(.*),\s*([123])\s*$/);if(!m||!m[1].trim())throw Error('Use one topic, difficulty rating (1–3) per line.');return {topic:m[1].trim(),rating:Number(m[2])}
 });
 const result=await pilot.allocatePlan({minutes:Number($('plan-minutes').value),ratings:rows.map(r=>r.rating),confirm:true});
 const out=$('plan-result');out.replaceChildren(node('p',result.source+' · '+result.total+' minutes','hint'));
 rows.forEach((r,i)=>out.append(node('p',r.topic+' · '+result.minutes[i]+' min')));emotion('happy','Plan ready',3500);speakEvent('plan');
});
$('prepare').onclick=()=>{prepare();$('prompt').focus()};
$('source').onchange=modelDisclosure;
$('task').addEventListener('input',()=>{if(!loading)emotion('listening','I’m listening',3000)});
$('ask').onclick=()=>run(async()=>{
 const message=$('prompt').value.trim();if(!message)throw Error('Prepare and review a request first.');
 const epoch=workspaceEpoch;showAnswer('');const result=await model('answer',message);if(epoch!==workspaceEpoch)return;showAnswer(result.reply,result.truncated);state('Model reply received. Verify it against sources.');emotion('happy','Here’s what I found',3500)
});
$('attach-file').onclick=()=>run(()=>{
 if(!selected)return;
 const selection=window.getSelection(),pre=$('file-text');let excerpt=selection&&pre.contains(selection.anchorNode)&&pre.contains(selection.focusNode)?selection.toString():'';
 addAttachment(selected.path+(excerpt?' · selected passage':' · start of file'),excerpt||selected.text)
});
$('open-file').onclick=()=>run(()=>pilot.openFile(selected.path));$('reveal-file').onclick=()=>run(()=>pilot.revealFile(selected.path));
$('edit-file').onclick=()=>{if(selected?.editable){$('note-path').value=selected.path;$('note-path').dataset.expected=selected.hash;$('note-body').value=selected.text;$('note-status').textContent='Editing '+selected.path+' · changes require confirmation.'}};
$('note-path').oninput=()=>{$('note-path').dataset.expected='';$('note-status').textContent='New note path. Existing files cannot be overwritten without loading them.'};
$('save-answer').onclick=()=>{$('note-path').value='study-summary.md';$('note-path').dataset.expected='';$('note-body').value=answerText;$('note-body').focus()};
$('save-note').onclick=()=>run(async()=>{
 const path=$('note-path').value.trim(),text=$('note-body').value,expectedHash=$('note-path').dataset.expected||null;
 if(!path)throw Error('Enter a relative note path.');
 const epoch=workspaceEpoch;const result=await pilot.saveNote({path,text,expectedHash});if(epoch!==workspaceEpoch)return;if(result.cancelled){$('note-status').textContent='Save cancelled.';return}
 $('note-path').dataset.expected=result.hash;$('note-status').textContent='Saved locally: '+result.path;await refreshFiles();emotion('happy','Note saved',3000)
});
$('save-session').onclick=()=>run(async()=>{sessionList(await pilot.saveSession({task:$('task').value,prompt:$('prompt').value,answer:answerText}));state('Session saved locally.')});
$('clear-sessions').onclick=()=>run(async()=>sessionList(await pilot.clearSessions()));
init().catch(e=>state(e.message));

})();
