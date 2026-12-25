const $=s=>document.querySelector(s), el=(t,txt,cls)=>{let n=document.createElement(t);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n};
let token=location.hash.slice(1)||sessionStorage.getItem('carryleaf-token');if(location.hash){sessionStorage.setItem('carryleaf-token',token);history.replaceState(null,'',location.pathname)}
let state, transient='', proposals=[], activeGrant=null, mutation=null, stateGeneration=0;
async function api(path,data={}){let r=await fetch('/api/'+path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(data)});let j=await r.json();if(!r.ok)throw Error(j.error||'Request failed');return j}
function report(msg){$('#message').textContent=msg}
function button(label,fn,cls='secondary'){let b=el('button',label,cls);b.onclick=async()=>{try{await fn()}catch(e){report(e.message);if(state)await reload().catch(()=>{})}};return b}
async function reload(){if(mutation)await mutation.catch(()=>{});const id=++stateGeneration,next=await api('state');if(id===stateGeneration&&!mutation){state=next;render()}}
async function change(op,field,value,role,rev=state.versions[field]||0){
 if(mutation)throw Error('Wait for the current change to finish.');
 ++stateGeneration;
 const controls=[...document.querySelectorAll('#facts button, #proposals button, #save')];
 controls.forEach(b=>b.disabled=true);
 mutation=api('change',{op,field,value,role,rev});
 try{state=await mutation;render();report(op==='forget'?'Forgotten. Previous external copies may still exist.':'Saved. Future requests use the new state.')}
 finally{mutation=null;controls.forEach(b=>b.disabled=false)}
}
function render(){
 const root=$('#facts');root.replaceChildren();let fs=Object.values(state.facts);
 if(!fs.length)root.append(el('div','No saved facts yet. Review a note to get started.','empty'));
 fs.forEach(f=>{const row=el('div',undefined,'fact'),name=el('div');name.append(el('strong',f.field),el('div',f.shared.length?'Shared with '+f.shared.join(', '):'Private','sub'));let v=el('div',f.value,'value');v.append(el('small',' · '),button('Edit',()=>edit(f.field),'delete'));const perms=el('div',undefined,'permissions');
 for(let role of ['tutor','planner'])if(state.roles[role].includes(f.field)){let b=button(role,()=>change(f.shared.includes(role)?'revoke':'share',f.field,null,role,f.rev),'permission');b.setAttribute('aria-pressed',String(f.shared.includes(role)));b.setAttribute('aria-label',(f.shared.includes(role)?'Revoke ':'Share ')+f.field+' '+role);perms.append(b)}
 perms.append(button('Forget',()=>{if(confirm('Forget '+f.field+' and remove its grants?'))return change('forget',f.field,null,null,f.rev)},'delete'));row.append(name,v,perms);root.append(row)});
 const chosen=$('#practice-topic').value;$('#practice-topic').replaceChildren(...state.topics.map(t=>el('option',t)));if(state.topics.includes(chosen))$('#practice-topic').value=chosen;
 const held=$('#withhold').value;$('#withhold').replaceChildren(new Option('Use current permissions',''),...Object.keys(state.facts).map(f=>new Option(f,f)));if(Object.keys(state.facts).includes(held))$('#withhold').value=held;
 $('#events').replaceChildren(...state.events.map(x=>{let r=el('div',undefined,'event');r.append(el('strong',x.action+' · '+x.role),el('small',new Date(x.stamp*1000).toLocaleString()));return r}));
}
function edit(field){let cur=$('#field');cur.replaceChildren(...Object.keys(state.options).map(f=>el('option',f)));cur.value=field||'Language';cur.disabled=!!field;fillValues();$('#edit').showModal()}
function fillValues(){let f=$('#field').value;$('#val').replaceChildren(...state.options[f].map(v=>el('option',v)));if(state.facts[f])$('#val').value=state.facts[f].value;$('#save').textContent=state.facts[f]?.shared.length?'Update for '+state.facts[f].shared.join(' and '):'Save privately'}
$('#field').onchange=fillValues;$('#add').onclick=()=>edit();
$('#save').onclick=async()=>{try{await change('save',$('#field').value,$('#val').value);$('#edit').close()}catch(e){report(e.message);$('#edit').close();await reload()}};
$('#sample').onclick=()=>{$('#statement').value='I struggle with AVL rotations. I prefer Hindi explanations. I am preparing for GATE CS.'};
function showProposals(){let root=$('#proposals');root.replaceChildren();if(!proposals.length)return;for(let p of proposals){let row=el('div',undefined,'proposal'),label=el('div');label.append(el('strong',p.field+' · '+p.value),el('small',p.once?'One request only':state.facts[p.field]?'Current: '+state.facts[p.field].value+(state.facts[p.field].shared.length?' · existing grants remain: '+state.facts[p.field].shared.join(', '):' · private'):'New private fact'));row.append(label,button(p.once?'Use once':'Approve',async()=>{if(p.once){transient=p.value;$('#once').value=transient;report('One-use preference queued');}else await change('save',p.field,p.value,null,p.rev);proposals=proposals.filter(x=>x!==p);showProposals()}),button('Dismiss',()=>{proposals=proposals.filter(x=>x!==p);showProposals()}));root.append(row)}}
$('#review').onclick=async()=>{try{const result=await api('extract',{text:$('#statement').value});proposals=result.map(p=>({...p,rev:state.versions[p.field]||0}));showProposals();report(proposals.length?proposals.length+' candidates to review':'No supported facts found. Add a fact manually.')}catch(e){report(e.message)}};
let compareGeneration=0;
async function compare(){const requestId=++compareGeneration,staging=document.createDocumentFragment();let args={task:$('#task').value,budget:Number($('#budget').value)},root=$('#apps');root.replaceChildren();for(let role of ['tutor','planner']){let params={...args,role,once:role==='tutor'?($('#once').value||null):null,grant:activeGrant?.role===role?activeGrant.grant:null};const withheld=$('#withhold').value||null;let p=await api('preview',{...params,withheld}),article=el('article',undefined,'app');article.append(el('h2',role==='tutor'?'Tutor':'Revision planner'));const summary=el('p',describe(p.packet));article.append(summary);const tech=el('details');tech.append(el('summary','Technical details'),el('small',p.size+' bytes'),el('pre',JSON.stringify(p.packet,null,2)));article.append(tech);let dl=el('dl');for(let [k,v] of Object.entries(p.reasons))dl.append(el('dt',k),el('dd',v));article.append(el('small','Why each detail was included or left out'),dl);let outcome=el('div','','action');article.append(button('Run fresh request',async()=>{let run=await api('agent-run',params), current=run.packet;summary.textContent=describe(current);article.querySelector('pre').textContent=JSON.stringify(current,null,2);article.querySelector('small').textContent=new TextEncoder().encode(JSON.stringify(current)).length+' bytes · fresh recipient packet';dl.hidden=true;dl.previousElementSibling.textContent='Refresh comparison to see current decisions.';outcome.textContent=current.activity?'Next activity: '+current.activity:'No topic action available. Ask for more context.';let old=article.querySelector('.agent-output');if(old)old.remove();const output=el('div',undefined,'agent-output'), result=run.output;
output.append(el('h3',result.title),el('small',result.personalized?'Personalized action':'General action · no topic memory used'));
if(result.prompt){output.append(el('p',result.prompt));const list=el('ol');result.options.forEach(x=>list.append(el('li',x)));output.append(list);if(result.hint)output.append(el('p','Hint: '+result.hint,'notice'));output.append(el('small',result.language_note));}
else if(result.steps){const list=el('ol');result.steps.forEach(x=>list.append(el('li',x)));output.append(list,el('small','Next review in '+result.review_in_days+' day(s) · suggested interval'));if(result.goal)output.append(el('p','Goal: '+result.goal,'notice'))}
else if(result.text)output.append(el('p',result.text));article.append(output);
if(role==='tutor'){transient='';$('#once').value='';params.once=null}await reload()},'primary'),outcome);staging.append(article)}if(requestId===compareGeneration)root.replaceChildren(staging)}
$('#compare').onclick=()=>compare().catch(e=>report(e.message));document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-tab]').forEach(x=>x.setAttribute('aria-current',x===b?'page':'false'));document.querySelectorAll('.screen').forEach(x=>x.hidden=x.id!==b.dataset.tab);if(b.dataset.tab==='today'){if(mode==='tutor')showIntro();else drawPlan()}if(b.dataset.tab==='handoff')compare().catch(e=>report(e.message));if(b.dataset.tab==='log')reload().catch(e=>report(e.message));if(b.dataset.tab==='practice')refreshEvidence().catch(e=>report(e.message))});
reload().then(()=>{$('#subject').replaceChildren(...state.topics.map(t=>new Option(t,t)));drawPlan()}).catch(e=>report(e.message+' — open the owner URL printed by server.py.'));

let activeQuestion=null, selection=null, assisted=false, currentReceipt=null, privateMode=false;
async function openQuestion(index=0){
  const topic=$('#practice-topic').value;privateMode=$('#private-practice').checked;
  activeQuestion=await api('practice/question',{topic,index});selection=null;assisted=false;currentReceipt=null;
  $('#question-card').hidden=false;$('#question-meta').textContent='Question '+(index+1)+' of '+activeQuestion.count+(privateMode?' · Private':'');
  $('#question-prompt').textContent=activeQuestion.prompt;$('#hint-text').hidden=true;$('#feedback').hidden=true;$('#save-evidence').hidden=true;
  $('#check-answer').disabled=true;$('#show-hint').disabled=false;
  $('#answer-options').replaceChildren(...activeQuestion.options.map((answer,i)=>{
    const b=button(String.fromCharCode(65+i)+'. '+answer,()=>{selection=i;$('#check-answer').disabled=false;$('#answer-options').querySelectorAll('button').forEach((other,j)=>other.setAttribute('aria-pressed',String(i===j)))},'answer-option');b.setAttribute('aria-pressed','false');return b;
  }));
}
$('#start-practice').onclick=()=>openQuestion().catch(e=>report(e.message));
$('#practice-topic').onchange=()=>{$('#question-card').hidden=true;activeQuestion=null;currentReceipt=null};
$('#private-practice').onchange=()=>{$('#question-card').hidden=true;activeQuestion=null;currentReceipt=null};
$('#show-hint').onclick=()=>{if(activeQuestion){assisted=true;$('#hint-text').textContent=activeQuestion.hint;$('#hint-text').hidden=false}};
$('#check-answer').onclick=async()=>{try{
  if(!activeQuestion||selection===null)return;const item=activeQuestion;$('#check-answer').disabled=true;$('#show-hint').disabled=true;
  $('#answer-options').querySelectorAll('button').forEach(b=>b.disabled=true);
  const r=await api('practice/grade',{id:item.id,selection,assisted,private:privateMode});
  if(activeQuestion!==item)return;
  currentReceipt=r.receipt;if(!privateMode)recordFocusAnswer(item,r.correct,assisted);$('#feedback').hidden=false;$('#feedback-title').textContent=r.correct?'Correct.':'Not quite.';
  $('#feedback-explanation').textContent=r.explanation+(privateMode?' Nothing has been recorded.':r.receipt?' Save this result only if you want it included in your evidence.':' Save a topic memory first if you want to record results.');
  $('#save-evidence').hidden=!r.receipt;$('#save-evidence').disabled=false;
  $('#answer-options').children[r.answer].classList.add('correct-answer');
}catch(e){report(e.message)}};
$('#save-evidence').onclick=async()=>{try{
  if(!currentReceipt)return;$('#save-evidence').disabled=true;await api('practice/save',{receipt:currentReceipt});currentReceipt=null;$('#save-evidence').hidden=true;report('Result saved privately. Review the proposed status before sharing.');await refreshEvidence();
}catch(e){report(e.message);$('#save-evidence').disabled=false}};
$('#next-question').onclick=()=>{if(activeQuestion)openQuestion((activeQuestion.index+1)%activeQuestion.count).catch(e=>report(e.message))};
async function refreshEvidence(){
 const data=await api('practice/evidence'), root=$('#evidence-list');root.replaceChildren();
 for(const [topic,e] of Object.entries(data)){const item=el('article',undefined,'review-item'), heading=el('div',undefined,'line');
  heading.append(el('strong',topic),el('span',e.review_due?'Review due':e.attempts?'Review scheduled':'No evidence','tag'));item.append(heading);
  if(e.attempts){item.append(el('p',e.correct+' / '+e.independent+' distinct unaided questions correct · '+e.attempts+' saved attempts','notice'));
   const progress=el('progress');progress.max=4;progress.value=e.correct;progress.setAttribute('aria-label','Distinct correct questions out of four');item.append(progress);
   if(e.due)item.append(el('small','Next review: '+new Date(e.due*1000).toLocaleDateString()));
   if(e.recommendation){item.append(el('p','Suggested memory: '+e.recommendation,'suggestion'));
    const f=state.facts[topic];if(f){item.append(button('Approve recommendation',async()=>{state=await api('practice/approve',{field:topic,rev:f.rev,expected:e.recommendation});render();report('Approved. Future authorized handoffs reflect this progress.');await refreshEvidence()},'secondary'))}
   }
  }else{item.append(el('p','Try a practice question to collect evidence.','notice'))}
  root.append(item);
 }
}
$('#refresh-evidence').onclick=()=>refreshEvidence().catch(e=>report(e.message));

function fillGrant(){
 const field=$('#grant-field').value, fact=state.facts[field];
 $('#grant-role').replaceChildren(...Object.keys(state.roles).filter(r=>state.roles[r].includes(field)&&!fact.shared.includes(r)).map(r=>el('option',r)));
 $('#grant-topic').replaceChildren(...state.topics.filter(t=>!state.topics.includes(field)||t===field).map(t=>el('option',t)));
 $('#create-grant').disabled=!$('#grant-role').options.length;
}
$('#open-grant').onclick=()=>{const fields=Object.keys(state.facts).filter(f=>Object.keys(state.roles).some(r=>state.roles[r].includes(f)&&!state.facts[f].shared.includes(r)));
 if(!fields.length){report('No private fields available for one-use sharing.');return}
 $('#grant-field').replaceChildren(...fields.map(f=>el('option',f)));fillGrant();$('#grant-result').hidden=!activeGrant;if(activeGrant)$('#grant-token').textContent=activeGrant.grant;$('#grant-dialog').showModal();
};
$('#grant-field').onchange=fillGrant;
$('#create-grant').onclick=async()=>{try{
 const field=$('#grant-field').value;
 activeGrant=await api('grant-once',{field,role:$('#grant-role').value,topic:$('#grant-topic').value,rev:state.facts[field].rev});
 $('#grant-token').textContent=activeGrant.grant;$('#grant-result').hidden=false;$('#grant-active').hidden=false;
 $('#grant-active').textContent='One-use authorization (may have expired, been cancelled or spent): '+activeGrant.field+' → '+activeGrant.role+' for '+activeGrant.topic+'. A repeat request cannot spend it again.';
}catch(e){report(e.message)}};
$('#try-grant').onclick=()=>{if(!activeGrant)return;$('#task').value='Practice '+activeGrant.topic;$('#grant-dialog').close();document.querySelector('[data-tab="handoff"]').click()};
$('#cancel-grant').onclick=async()=>{try{
 if(!activeGrant)return;await api('cancel-once',{grant:activeGrant.grant});activeGrant=null;$('#grant-active').hidden=true;$('#grant-result').hidden=true;$('#grant-dialog').close();
}catch(e){report(e.message)}};

$('#export-memory').onclick=async()=>{try{
 const data=await api('export'),url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
 const a=el('a');a.href=url;a.download='studyrelay-memory.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);report('Exported current facts. Keep the file private; previously exported copies cannot be recalled.');
}catch(e){report(e.message)}};
$('#import-memory').onclick=()=>$('#import-file').click();
$('#import-file').onchange=async()=>{try{
 const f=$('#import-file').files[0];if(!f)return;if(f.size>6000)throw Error('Choose a StudyPilot JSON export under 6 KB.');
 await reload();proposals=await api('import',{data:JSON.parse(await f.text())});showProposals();report(proposals.length?proposals.length+' imported facts to review; nothing has been saved.':'No differing facts to review.');$('#proposals').scrollIntoView({block:'nearest'});
}catch(e){report(e.message)}finally{$('#import-file').value=''}};

function describe(packet){
 return [packet.topic,packet.activity,packet.language,packet.goal].filter(Boolean).join(' · ')||'No saved details will be shared.';
}
const dayKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
function dayAfter(n){const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+n);return dayKey(d)}
const dayLabel=s=>new Date(s+'T12:00:00').toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short'});
let mode='exam', plans={}, saved=false;
const key='studyrelay.plans.v1';
try{const raw=localStorage.getItem(key);if(raw){plans=JSON.parse(raw);saved=true}}catch{}
$('#deadline').min=dayAfter(0);$('#deadline').max=dayAfter(365);$('#deadline').value=dayAfter(3);
const agenda=$('#agenda'), say=t=>$('#plan-status').textContent=t;
function persist(){
 try{if(saved)localStorage.setItem(key,JSON.stringify(plans));else localStorage.removeItem(key)}
 catch{saved=false;say('Browser storage is unavailable. Keep this tab open or copy your plan.')}
}
function shareText(parent,body){
 const draft=el('textarea');draft.value=body;draft.setAttribute('aria-label','Editable message');draft.rows=5;
 parent.append(draft,button('Copy text',async()=>{try{await navigator.clipboard.writeText(draft.value);say('Copied. You choose where to paste it.')}catch{draft.focus();draft.select();say('Select Copy in your browser to copy the text.')}}));
}
function showIntro(){
 agenda.replaceChildren(el('h2',mode==='tutor'?'Review before you share':'Your next session'));
 const tips={exam:'Enter the topics on your exam. Put the hardest ones first. We’ll divide the available time and make a checklist for each day.',miss:'List the lectures you missed. You’ll get a catch-up plan and an editable message asking a classmate for the notes.',tutor:'Choose a topic and describe where you got stuck. Your draft will include only the preferences and progress you’ve allowed the tutor to see.'};
 agenda.append(el('p',tips[mode]));
 if(mode!=='tutor')agenda.append(el('small','Plans stay in this tab unless you choose to save them. No messages are sent automatically.'));
}
function restoreForm(){
 const p=plans[mode];$('#course').value=p?.course||'';$('#syllabus').value=p?.topics.join('\n')||'';$('#deadline').value=p?.end||dayAfter(3);$('#minutes').value=p?.minutes||30;$('#adaptive-plan').checked=!!p?.adaptive;
}
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{
 mode=b.dataset.mode;say('');document.querySelectorAll('[data-mode]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
 $('#plan').hidden=mode==='tutor';$('#brief').hidden=mode!=='tutor';
 $('#plan-title').textContent=mode==='exam'?'Fit revision into your week':'Catch up at your own pace';
 $('#topic-label').textContent=mode==='exam'?'Topics, hardest first · one per line':'Missed lectures · one per line';
 if(mode==='tutor')showIntro();else{restoreForm();drawPlan()}
});
$('#example').onclick=()=>{$('#course').value='Data structures';$('#syllabus').value='AVL rotations\nB-trees\nHashing';$('#minutes').value=25;$('#deadline').value=dayAfter(2);$('#plan').requestSubmit()};
function schedule(p){
 const available=1+Math.round((Date.parse(p.end)-Date.parse(dayAfter(0)))/86400000);
 const remaining=p.topics.filter(t=>!p.done.includes(t));
 const total=available*p.minutes;
 if(remaining.length===0)return [];
 if(available<1||available>366||remaining.length*5>total)return null;
 const rows=[];
 // Weighted allocation reserves at least five minutes per topic, then shares the rest.
 const weights=remaining.map(t=>{
  if(!p.adaptive)return 1;
  const match=focusHistory.find(r=>r.topic.toLowerCase()===t.toLowerCase());
  return match?.difficulty==='hard'?2:match?.difficulty==='okay'?1.4:1;
 });
 const extra=total-remaining.length*5,weightSum=weights.reduce((a,b)=>a+b,0);
 const raw=weights.map(w=>extra*w/weightSum), allocations=raw.map(n=>5+Math.floor(n));
 let unallocated=total-allocations.reduce((a,b)=>a+b,0);
 const order=raw.map((n,i)=>({i,remainder:n-Math.floor(n)})).sort((a,b)=>b.remainder-a.remainder);
 for(let i=0;i<unallocated;i++)allocations[order[i].i]++;
 // Split the allocated minutes at calendar boundaries.
 let offset=0;
 remaining.forEach((topic,i)=>{
  let left=allocations[i];
  while(left>0){
   const n=Math.min(left,p.minutes-offset%p.minutes),date=dayAfter(Math.floor(offset/p.minutes));
   rows.push({date,topic,n,last:n===left});offset+=n;left-=n;
  }
 });
 return rows;
}
$('#plan').onsubmit=e=>{
 e.preventDefault();const course=$('#course').value.trim(),topics=[...new Set($('#syllabus').value.split('\n').map(t=>t.trim()).filter(Boolean))];
 if(!course||!topics.length||topics.length>50)return say('Add a subject and 1–50 topics, one per line.');
 const p={course,topics,end:$('#deadline').value,minutes:Number($('#minutes').value),adaptive:$('#adaptive-plan').checked,done:[],blocks:[]};
 const previous=plans[mode];if(previous?.course===course)p.done=previous.done.filter(t=>topics.includes(t));
 p.blocks=schedule(p);if(!p.blocks)return say('Allow at least five minutes per topic. Add time, extend the deadline or narrow your list.');
 plans[mode]=p;persist();say('Plan updated. Tick a session when you finish it.');drawPlan();
};
function drawPlan(){
 const p=plans[mode];if(!p)return showIntro();
 const rows=p.blocks, left=rows.filter(x=>!x.checked);
 const h=el('h2',p.course);agenda.replaceChildren(h,el('p',p.done.length+' of '+p.topics.length+' topics finished · '+p.minutes+' min/day'+(p.adaptive?' · difficulty-aware':''),'notice'));
 const progress=el('progress');progress.max=p.topics.length;progress.value=p.done.length;progress.setAttribute('aria-label','Topics completed');agenda.append(progress);
 if(!left.length)agenda.append(el('p','You finished this plan. Try recalling the main ideas without notes.'));
 if(left.some(r=>r.date<dayAfter(0)))agenda.append(el('p','You have unfinished sessions from earlier days. Update the plan to redistribute the remaining topics.'));
 let date='';
 for(const r of rows){
  if(date!==r.date){date=r.date;agenda.append(el('h3',dayLabel(date)))}
  const label=el('label',undefined,'session'),box=el('input');box.type='checkbox';box.checked=!!r.checked;
  const title=el('span',r.topic);title.append(el('small',mode==='miss'?'Read notes, then list one open question':r.last?'Recall it without notes, then check your answer':'Review an example and explain each step'));
  label.append(box,title,el('strong',r.n+' min'));agenda.append(label);
  box.onchange=()=>{r.checked=box.checked;p.done=p.topics.filter(t=>rows.some(x=>x.topic===t)?rows.filter(x=>x.topic===t).every(x=>x.checked):p.done.includes(t));persist();drawPlan()};
 }
 const next=left.find(r=>state?.topics.includes(r.topic));
 if(next)agenda.append(button('Practice '+next.topic,async()=>{document.querySelector('[data-tab=practice]').click();$('#practice-topic').value=next.topic;await openQuestion()},'primary'));
 const controls=el('div',undefined,'line controls');
 controls.append(button(saved?'Stop saving plans':'Save plans on this browser',()=>{saved=!saved;persist();drawPlan();say(saved?'Both plans are saved in this browser. Anyone with this browser profile can see them.':'Saved browser copies removed. Current plans remain open in this tab.')}),button('Clear plan',()=>{if(confirm('Remove this plan and its progress?')){delete plans[mode];persist();restoreForm();drawPlan();say('Plan removed.')}},'delete'));
 agenda.append(controls);
 const details=el('details');details.append(el('summary',mode==='miss'?'Ask a classmate for notes':'Copy remaining sessions'));
 shareText(details,mode==='miss'?'Hey, I missed part of '+p.course+'. Could you share the notes or assignment details for '+p.topics.join(', ')+'? Thanks!':p.course+'\n'+left.map(r=>dayLabel(r.date)+' · '+r.topic+' · '+r.n+' min').join('\n'));agenda.append(details);
}
$('#brief').onsubmit=async e=>{
 e.preventDefault();const topic=$('#subject').value,ask=$('#stuck').value.trim();if(!ask||!topic)return say('Choose a topic and add your question.');
 try{const {packet}=await api('preview',{task:topic,role:'tutor'});if(mode!=='tutor')return;
 agenda.replaceChildren(el('h2','Your tutor message'),el('p','Review and edit before copying. A copied message stays outside StudyPilot.','notice'));
 shareText(agenda,['I’m studying '+topic+'.',ask,packet.activity?'Please start with a '+packet.activity+'.':'',packet.language?'Please explain in '+packet.language+'.':''].filter(Boolean).join('\n'));
 }catch(e){say(e.message)}
};
restoreForm();drawPlan();
const canvas=$('#motif'),ctx=canvas.getContext('2d');
function paint(t){
 ctx.clearRect(0,0,540,360);
 for(let j=0;j<3;j++){
  ctx.save();ctx.translate(235+j*45,185-j*13);ctx.rotate(-.34+j*.27+.04*Math.sin(t/1500+j));
  ctx.fillStyle=['#164938','#f2a453','#fffcf0'][j];ctx.strokeStyle='#153b2e';ctx.lineWidth=3;
  ctx.beginPath();ctx.roundRect(-113,-119,226,238,12);ctx.fill();ctx.stroke();
  if(j===2){ctx.fillStyle='#174b36';ctx.fillRect(-80,-78,94,13);for(let k=0;k<4;k++){ctx.fillStyle='#b7c5b0';ctx.fillRect(-79,-30+k*27,k===3?91:155,4)}
  ctx.fillStyle='#e67f32';ctx.beginPath();ctx.arc(78,81,41,0,2*Math.PI);ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(57,80);ctx.lineTo(73,96);ctx.lineTo(100,65);ctx.stroke()}
  ctx.restore();
 }
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)requestAnimationFrame(paint)
}
paint(0);

// Pip observes a few explicit workspace events. Only an approved question can leave this tab.
const panel=$('#pip-panel'), toggleGuide=$('#pip-toggle'), msg=$('#pip-message');
let modelConfig={cloud:false,demo:Date.now()<Date.parse('2026-12-31T05:00:00Z')};
const defaultModel=()=>modelConfig.cloud?'cloud':modelConfig.demo?'demo':'local';
$('#pip-source').value=defaultModel();
api('guide/config').then(config=>{
 modelConfig=config;
 const select=$('#pip-source');
 select.querySelector('[value=cloud]').hidden=!config.cloud;
 select.querySelector('[value=cloud]').disabled=!config.cloud;
 select.querySelector('[value=demo]').disabled=!config.demo;
 if(panel.hidden||!select.value||select.querySelector('[value="'+select.value+'"]').disabled)select.value=defaultModel();
 disclose();
}).catch(()=>{});
const guidePage=()=>document.querySelector('[data-tab][aria-current=page]').dataset.tab;
const privatePractice=()=>guidePage()==='practice' && $('#private-practice').checked;
function guideTip(){
 const tab=guidePage();
 if(tab==='practice'){
  if(privatePractice())return 'Private practice is on. You can use hints here without contacting a model.';
  if(!$('#feedback').hidden)return $('#feedback-title').textContent==='Correct.'?'Try the next question without a hint.':'Read the explanation, then try explaining the rule in your own words.';
  return 'Start with one question. If you need a clue, use the hint before checking your answer.';
 }
 if(tab==='focus')return focusAdvice();
 if(tab==='files')return 'Search your notes for the part you find confusing. Choose a passage and I can explain it.';
 if(focusSession&&focusSession.elapsed>=focusSession.target*60)return 'You reached your focus goal. Rate the difficulty and finish the session.';
 if(tab==='desk')return 'Save only what you want future tutors to know. New details start private.';
 if(tab==='handoff')return 'Preview what each tool can see. Try leaving one detail out and compare.';
 if(tab==='log')return 'Check which tools used your study details. You can change access in Memory.';
 if(mode==='tutor')return 'Describe exactly where you got stuck. Review the message before copying it.';
 const next=plans[mode]?.blocks.find(r=>!r.checked);
 if(next)return next.date<dayAfter(0)?'Behind schedule? Update your deadline and rebuild to spread out unfinished topics.':'Your next block is '+next.n+' minutes. Start by writing down what you can recall.';
 return plans[mode]?'You finished the plan. Try a short recall check.':'Choose an exam deadline, catch up on missed classes or prepare a message for a new tutor.';
}
function renderPip(){
 const tab=guidePage(),actions=$('#pip-actions');actions.replaceChildren();
 $('#pip-tip').textContent=guideTip();
 const go=(label,target,sub)=>actions.append(button(label,()=>{
  closePip();document.querySelector('[data-tab="'+target+'"]').click();
  if(sub)document.querySelector('[data-mode="'+sub+'"]').click();
  $('.work').scrollIntoView({block:'start'});
 }));
 if(tab!=='today')go('My plan','today');
 if(tab!=='practice')go('Practice','practice');
 if(tab!=='focus')go('Focus timer','focus');
 if(tab!=='files')go('My files','files');
 if(tab==='today'){go('Missed class','today','miss');go('New tutor','today','tutor')}
 if(tab==='practice'&&activeQuestion&&!$('#question-card').hidden){
  if($('#feedback').hidden)actions.append(button('Show hint',()=>{closePip();$('#show-hint').click();$('#hint-text').scrollIntoView({block:'center'})}));
  else actions.append(button('Next question',()=>{closePip();$('#next-question').click()}));
 }
 if(tab!=='desk')go('Memory','desk');
 $('#pip-form').hidden=privatePractice();$('#pip-research').hidden=privatePractice();
 $('#pip-context').disabled=!(tab==='focus'&&(focusSession||focusHistory.length)||tab==='practice'&&activeQuestion||tab==='today'&&plans[mode]?.blocks.some(r=>!r.checked));
 disclose();
}
function disclose(){
 const source=$('#pip-source').value,remote=source!=='local';
 $('#pip-disclose').textContent=source==='cloud'?'Send the reviewed text and a short instruction and course note to the configured hosted model. Avoid sensitive details.':remote?'Send only the text above and a study instruction and any matching course note to the shared Fly worker. Avoid personal details. Demo ends 31 Dec, 10:30 am IST.':'Uses the PocketAI V3 server on this computer, port 8080. Only your message and a study instruction and any matching course note are sent.';
 $('#pip-submit').textContent=source==='cloud'?'Ask hosted model':remote?'Send to Fly demo':'Ask locally';
}
function closePip(){
 generation++;panel.hidden=true;toggleGuide.setAttribute('aria-expanded','false');msg.value='';$('#pip-answer').textContent='';$('#pip-query').value='';$('#pip-search-results').replaceChildren();$('#pip-research').open=false;$('#pip-source').value=defaultModel();toggleGuide.focus();
}
toggleGuide.onclick=()=>{
 if(!panel.hidden)return closePip();
 $('#pip-note').hidden=true;panel.hidden=false;toggleGuide.setAttribute('aria-expanded','true');renderPip();$('#pip-close').focus();
};
$('#pip-close').onclick=closePip;
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden)closePip()});
$('#pip-source').onchange=disclose;
$('#pip-context').onclick=()=>{
 if(privatePractice())return;
 const next=plans[mode]?.blocks.find(r=>!r.checked);
 const task=guidePage()==='focus'&&(focusSession||focusHistory.length)?focusContext():guidePage()==='practice'&&activeQuestion?'Practice: '+activeQuestion.prompt:next?'Help me study '+next.topic+' in '+next.n+' minutes.':'';
 msg.value=(task+'\n'+msg.value).slice(0,700);msg.focus();
};
let generation=0;
$('#pip-form').onsubmit=async e=>{
 e.preventDefault();if(privatePractice()||!msg.value.trim())return;
 const source=$('#pip-source').value, id=++generation, item=activeQuestion;
 const out=$('#pip-answer'),submit=$('#pip-submit');
 submit.disabled=true;$('#pip').classList.add('busy');out.textContent='Asking PocketAI…';out.scrollIntoView({block:'nearest'});
 try{
  const r=await api('guide',{message:msg.value.trim(),source,confirm:true});
  if(id===generation&&!panel.hidden&&guidePage()==='practice'&&item&&activeQuestion===item&&$('#feedback').hidden)assisted=true;
  if(id===generation&&!panel.hidden)out.textContent=(r.reference?'Course note\n'+r.reference+'\n\n':'')+'PocketAI · 1.7B · '+(source==='demo'?'Fly':source==='cloud'?'Hosted':'Local')+' · Check the explanation\n'+r.reply+(r.truncated?'\nResponse reached the length limit.':'');
 }catch(error){if(id===generation&&!panel.hidden)out.textContent=error.message+' '+guideTip()}
 finally{submit.disabled=false;$('#pip').classList.remove('busy');if(!panel.hidden)out.scrollIntoView({block:'nearest'})}
};
$('#pip-watch').onchange=()=>{$('#pip-note').hidden=true};
function nudge(text){
 if(!$('#pip-watch').checked||!panel.hidden||privatePractice())return;
 const note=$('#pip-note');note.textContent=text;note.hidden=false;
 clearTimeout(nudge.timer);nudge.timer=setTimeout(()=>note.hidden=true,6500);
}
document.addEventListener('click',e=>{
 if(e.target.closest('[data-tab],[data-mode],#private-practice,#practice-topic,#start-practice,#next-question')){
  if(!panel.hidden)closePip();$('#pip-note').hidden=true;
 }
 if(e.target.closest('#make,#example'))setTimeout(()=>{if(plans[mode]?.blocks.some(r=>!r.checked&&r.date<dayAfter(0)))nudge('Need to reschedule?')},0);
});
$('#agenda').addEventListener('change',e=>{if(e.target.matches('.session input')&&e.target.checked)nudge('Ready for a recall check?')});
new MutationObserver(()=>{if(!$('#feedback').hidden)nudge($('#feedback-title').textContent==='Correct.'?'Ready for the next one?':'Want a hint for next time?')}).observe($('#feedback'),{attributes:true,attributeFilter:['hidden']});

// Focus is an explicit, visible-tab timer. No passive surveillance or external sharing.
const focusKey='studypilot.focus.v1';
let focusSession=null, focusHistory=[], keepFocus=false;
try{
 const saved=JSON.parse(localStorage.getItem(focusKey)||'null');
 if(Array.isArray(saved)){
  focusHistory=saved.filter(r=>r&&typeof r.topic==='string'&&r.topic.length<=100&&Number.isFinite(r.seconds)&&r.seconds>=0&&r.seconds<=7200&&['easy','okay','hard'].includes(r.difficulty)&&Number.isFinite(r.date)&&Number.isFinite(r.target)&&r.target>=1&&r.target<=120&&Number.isInteger(r.answers)&&Number.isInteger(r.correct)&&Number.isInteger(r.hints)).slice(0,100);
  keepFocus=true;
 }
}catch{}
$('#focus-save').checked=keepFocus;
function focusPersist(){
 try{if(keepFocus)localStorage.setItem(focusKey,JSON.stringify(focusHistory));else localStorage.removeItem(focusKey)}
 catch{keepFocus=false;$('#focus-save').checked=false;report('Could not save focus history in browser storage. It remains in this tab.')}
}
function currentTopic(){
 return (guidePage()==='practice'&&activeQuestion?$('#practice-topic').value:null)||focusSession?.topic||plans[mode]?.blocks.find(r=>!r.checked)?.topic||'';
}
function formatTime(seconds){
 const total=Math.max(0,Math.floor(seconds));
 return String(Math.floor(total/60)).padStart(2,'0')+':'+String(total%60).padStart(2,'0');
}
function focusContext(){
 const f=focusSession||focusHistory[0];if(!f)return '';
 const seconds=f.elapsed??f.seconds;
 return 'Help me plan my next study step for '+f.topic+'. Time spent: '+formatTime(seconds)+' of '+f.target+' minutes. '+(f.difficulty?'Difficulty: '+f.difficulty+'. ':'')+(f.answers?f.correct+' of '+f.answers+' quiz questions correct, '+f.hints+' assisted. ':'')+focusAdvice();
}
function focusAdvice(){
 if(focusSession){
  if(focusSession.elapsed>=focusSession.target*60)return 'Focus goal reached. Rate the difficulty and take a short break or recall the main idea.';
  if(focusSession.answers>=2&&focusSession.correct/focusSession.answers<.5)return 'Several answers were difficult. Try a worked example, then one simpler recall question.';
  if(focusSession.hints>=2)return 'You used several hints. Try explaining the concept in your own words before moving on.';
  return 'Focus on '+focusSession.topic+'. '+formatTime(focusSession.elapsed)+' of '+focusSession.target+' minutes completed.';
 }
 const recent=focusHistory[0];
 if(recent?.difficulty==='hard')return 'Last time '+recent.topic+' felt hard. Try a short worked example and a recall check before increasing study time.';
 if(recent?.difficulty==='easy')return 'Your last session felt easy. Try an unaided recall question or move to a more challenging topic.';
 if(recent)return 'Your last session felt manageable. Do a short recall check before revising again.';
 return 'Choose one topic and a realistic focus goal. Start the timer when you are ready.';
}
function focusRenderHistory(){
 const root=$('#focus-history');root.replaceChildren();
 const total=focusHistory.filter(r=>dayKey(new Date(r.date))===dayAfter(0)).reduce((sum,r)=>sum+r.seconds,0);
 $('#focus-summary').textContent=formatTime(total)+' focused today · '+focusHistory.length+' completed sessions';
 if(!focusHistory.length)root.append(el('p','No completed sessions yet.','notice'));
 for(const r of focusHistory.slice(0,20)){
  const row=el('article',undefined,'review-item');
  row.append(el('strong',r.topic),el('p',formatTime(r.seconds)+' / '+r.target+' min · '+({easy:'Easy',okay:'Manageable',hard:'Hard'})[r.difficulty]),el('small',new Date(r.date).toLocaleString()));
  if(r.answers)row.append(el('p',r.correct+' / '+r.answers+' quiz answers correct · '+r.hints+' assisted','notice'));
  root.append(row);
 }
 root.append(el('p',focusAdvice(),'suggestion'));
}
function focusTick(){
 const f=focusSession;if(!f)return;
 if(f.started!==null){
  f.elapsed=Math.min(f.target*60,f.elapsed+Math.max(0,(performance.now()-f.started)/1000));
  f.started=performance.now();
  if(f.elapsed>=f.target*60){f.started=null;f.paused=true;nudge('Focus goal reached. Rate your session.')}
 }
 $('#focus-clock').textContent=formatTime(f.elapsed);
 $('#focus-progress').max=f.target*60;$('#focus-progress').value=f.elapsed;
 const done=f.elapsed>=f.target*60;
 $('#focus-state').textContent=done?'Goal reached. Rate your session.':f.paused?'Paused. Resume when ready.':privatePractice()?'Paused for private practice.':document.hidden?'Paused while tab is hidden.':'Focusing · '+formatTime(f.target*60-f.elapsed)+' remaining';
 $('#focus-pause').textContent=f.paused?'Resume':'Pause';
 $('#focus-pause').disabled=done||privatePractice()||document.hidden;
 $('#pip-time').textContent=formatTime(f.elapsed);
}
function focusUpdate(){
 const f=focusSession;if(!f)return;
 focusTick();
 if(f.paused||document.hidden||privatePractice()||f.elapsed>=f.target*60)f.started=null;
 else if(f.started===null)f.started=performance.now();
 focusTick();
}
function syncFocus(){
 const f=focusSession;
 $('#focus-form').hidden=!!f;$('#focus-active').hidden=!f;$('#pip-time').hidden=!f;
 if(f){$('#focus-active-topic').textContent=f.topic;focusTick()}
 focusRenderHistory();
}
function recordFocusAnswer(item,correct,usedHint){
 const f=focusSession;
 if(!f||f.started===null||privatePractice()||document.hidden||f.topic.toLowerCase()!==$('#practice-topic').value.toLowerCase())return;
 if(f.seen.has(item.id))return;
 f.seen.add(item.id);f.answers++;f.correct+=Number(correct);f.hints+=Number(usedHint);
 if(f.answers>=2&&f.correct/f.answers<.5)nudge('Want a worked example before the next question?');
}
$('#focus-from-plan').onclick=()=>{
 const next=plans[mode]?.blocks.find(r=>!r.checked)||plans.exam?.blocks.find(r=>!r.checked)||plans.miss?.blocks.find(r=>!r.checked);
 if(!next){report('Build a plan first or enter a topic.');return}
 $('#focus-topic').value=next.topic;$('#focus-target').value=Math.min(120,next.n);
};
$('#focus-form').onsubmit=e=>{
 e.preventDefault();
 if(focusSession||!$('#focus-topic').value.trim())return;
 const target=Number($('#focus-target').value);
 if(!Number.isInteger(target)||target<1||target>120)return;
 focusSession={topic:$('#focus-topic').value.trim().slice(0,100),target,elapsed:0,started:null,paused:false,answers:0,correct:0,hints:0,seen:new Set()};
 $('#focus-rating').value='';focusUpdate();syncFocus();
};
$('#focus-pause').onclick=()=>{
 if(!focusSession)return;
 focusTick();focusSession.paused=!focusSession.paused;focusUpdate();
};
$('#focus-finish').onclick=()=>{
 const f=focusSession;if(!f)return;
 focusTick();const difficulty=$('#focus-rating').value;
 if(!['easy','okay','hard'].includes(difficulty)){$('#focus-rating').focus();report('Choose how difficult the session felt before finishing.');return}
 focusHistory.unshift({topic:f.topic,target:f.target,seconds:Math.floor(f.elapsed),difficulty,date:Date.now(),answers:f.answers,correct:f.correct,hints:f.hints});
 focusHistory=focusHistory.slice(0,100);focusSession=null;focusPersist();syncFocus();report(focusAdvice());nudge('Session saved. '+(difficulty==='hard'?'Try a simpler example next.':'Time for a recall check.'));
};
$('#focus-discard').onclick=()=>{if(confirm('Discard this focus session?')){focusSession=null;syncFocus()}};
$('#focus-save').onchange=()=>{keepFocus=$('#focus-save').checked;focusPersist()};
$('#focus-adjust').onclick=()=>{
 document.querySelector('[data-tab=today]').click();
 if(mode==='tutor')document.querySelector('[data-mode=exam]').click();
 $('#adaptive-plan').checked=true;
 say('Review your topics and deadline, then build the plan to give harder topics more time.');
};
$('#focus-clear').onclick=()=>{if(confirm('Clear completed focus sessions from this tab and browser?')){focusHistory=[];focusPersist();syncFocus()}};
document.addEventListener('visibilitychange',focusUpdate);
document.addEventListener('click',e=>{if(e.target.closest('[data-tab],#private-practice'))focusUpdate()});
setInterval(focusTick,250);
syncFocus();

// Search returns source links, not instructions. The learner decides which text to pass to the model.
const searchBox=$('#pip-query'),searchOutput=$('#pip-search-results');
function setBrowserSearch(){
 const query=searchBox.value.trim();
 $('#pip-open-search').href='https://www.google.com/search?q='+encodeURIComponent(query);
}
searchBox.oninput=setBrowserSearch;
$('#pip-search-task').onclick=()=>{if(privatePractice())return;searchBox.value=currentTopic();setBrowserSearch();searchBox.focus()};
$('#pip-open-search').onclick=e=>{if(privatePractice()||!searchBox.value.trim()){e.preventDefault();searchBox.focus()}else setBrowserSearch()};
$('#pip-search').onsubmit=async e=>{
 e.preventDefault();if(privatePractice()||!searchBox.value.trim())return;
 const id=generation,query=searchBox.value.trim(),provider=$('#pip-search-provider').value;
 const submit=$('#pip-search button[type=submit]');submit.disabled=true;searchOutput.textContent='Finding sources…';
 try{
  const r=await api('search',{query,provider,confirm:true});
  if(id!==generation||panel.hidden||privatePractice())return;
  searchOutput.replaceChildren(el('p',r.provider+' · '+r.results.length+' results','notice'));
  for(const result of r.results){
   const article=el('article',undefined,'pip-source'),a=el('a',result.title);
   let url;try{url=new URL(result.url);if(url.protocol!=='https:'||url.username||url.password)continue}catch{continue}
   a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';
   article.append(a,el('p',result.snippet),button('Use in question',()=>{
    const context='Source: '+result.title+'\n'+result.snippet;
    msg.value=('Explain this source and help me study.\n'+context+'\n'+msg.value).slice(0,700);msg.focus();
   }));
   searchOutput.append(article);
  }
  if(!r.results.length)searchOutput.append(el('p','Try a more specific query or another search provider.'));
 }catch(error){if(id===generation&&!panel.hidden)searchOutput.textContent=error.message}
 finally{submit.disabled=false}
};

// Course files are held by this tab, with bounded extraction and local passage ranking.
let courseFiles=[], fileSeq=0;
const kinds=new Set(['txt','md','csv','json','py','js','ts','html','css','java','c','cpp','sql','pdf','docx','log']);
const fileMessage=t=>$('#file-status').textContent=t;
function renderFiles(){
 const list=$('#file-list');list.replaceChildren();
 for(const f of courseFiles){
  const row=el('article',undefined,'review-item');
  row.append(el('strong',f.name),el('p',f.sections.length+' section(s) · '+f.sections.reduce((n,x)=>n+x.text.length,0).toLocaleString()+' characters'+(f.truncated?' · partial extract':''),'notice'),
   button('Remove',()=>{courseFiles=courseFiles.filter(x=>x!==f);renderFiles();$('#file-results').replaceChildren()},'delete'));
  list.append(row);
 }
 if(!courseFiles.length)list.append(el('p','No files added.','notice'));
}
$('#study-files').onchange=async()=>{
 const input=$('#study-files'),selected=[...input.files];input.disabled=true;let added=0,errors=[];
 try{
  for(const file of selected){
   if(courseFiles.length>=12){errors.push('Maximum 12 files.');break}
   const kind=file.name.split('.').pop().toLowerCase();
   if(!kinds.has(kind)||file.size>1048576){errors.push(file.name+' is unsupported or larger than 1 MB.');continue}
   try{
    let result;
    if(kind==='pdf'||kind==='docx'){
     const buf=new Uint8Array(await file.arrayBuffer());
     let binary='';for(let i=0;i<buf.length;i+=8192)binary+=String.fromCharCode(...buf.subarray(i,i+8192));
     result=await api('files/extract',{kind,content:btoa(binary),confirm:true});
     if(result.error)throw Error(result.error);
    }else{
     const text=await file.text();
     result={sections:[{label:'Text',text:text.slice(0,60000)}],truncated:text.length>60000};
    }
    if(!result.sections?.some(x=>x.text.trim()))throw Error('No extractable text. Scanned pages may need OCR.');
    courseFiles.push({id:++fileSeq,name:file.name.slice(0,180),sections:result.sections,truncated:result.truncated});added++;
   }catch(error){errors.push(file.name+': '+error.message)}
  }
 }finally{input.value='';input.disabled=false;renderFiles();fileMessage(added+' file(s) added. '+errors.join(' '))}
};
$('#files-clear').onclick=()=>{if(confirm('Remove all course files from this tab?')){courseFiles=[];renderFiles();$('#file-results').replaceChildren();fileMessage('File workspace cleared.')}};
function words(text){return text.toLowerCase().match(/[\p{L}\p{N}_]+/gu)||[]}
function searchableSections(f){
 const out=[];
 for(const section of f.sections){
  const lines=section.text.split(/\r?\n/);
  for(let i=0;i<lines.length;i++){
   const line=lines[i];
   if(line.length>700){
    for(let j=0;j<line.length;j+=550)out.push({where:section.label+' · line '+(i+1),text:line.slice(j,j+700)});
   }else{
    const next=lines[i+1]||'';
    out.push({where:section.label+' · lines '+(i+1)+(next?'–'+(i+2):''),text:(line+'\n'+next).slice(0,700)});
   }
  }
 }
 return out;
}
function searchFiles(query){
 const terms=[...new Set(words(query))].slice(0,25);
 if(!terms.length)return [];
 const hits=[];
 for(const f of courseFiles){
  for(const section of searchableSections(f)){
   const tokens=new Set(words(section.text));
   const score=terms.filter(t=>tokens.has(t)).length;
   if(score)hits.push({file:f.name,...section,score});
  }
 }
 return hits.sort((a,b)=>b.score-a.score).slice(0,8);
}
$('#file-search').onsubmit=e=>{
 e.preventDefault();
 const q=$('#file-query').value.trim(),root=$('#file-results');root.replaceChildren();
 const hits=searchFiles(q);
 if(!hits.length){root.append(el('p','No matching passages. Try another keyword or upload a file.'));return}
 for(const h of hits){
  const article=el('article',undefined,'review-item');
  article.append(el('strong',h.file),el('small',h.where,'file-location'),el('p',h.text,'file-excerpt'));
  article.append(button('Ask Pip about this',()=>{
   if(panel.hidden)toggleGuide.click();
   msg.value=('Explain '+q+' using this excerpt.\nSource: '+h.file+' ('+h.where+')\n'+h.text).slice(0,700);msg.focus();
  }));
  root.append(article);
 }
};
renderFiles();
