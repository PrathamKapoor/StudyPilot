import {appendSources, studentReply} from './student-inference.js';
import {grounded} from './planning.js';
import {courseWork} from './course-work.js';
import {appendHostedModules} from './hosted-curriculum.js';
import {records,factKey} from './facts.js';
import {scopedKey} from './learner.js';
import {mountCalendar} from './calendar-view.js';
import {mountCompanion} from './companion.js';
import {catalog,flatten,makeSchedule,makeDatedSchedule,validateCourse} from './curriculum.js';
import {availability,clock,coursePlanSummary,validDay} from './semester.js';
import {localLearnerContext,relevantMemories,currentLearnerContextOwner} from './learner-context.js';
import {catalogCheckpointIds, identifyPortableCheckpoints, portableCourseId} from './catalog-progress.js';
import {authoredPractice, packReferences} from './lesson-packs.js';
import {applyAssessment, assessmentChoices, gradeAssessment, isAssessmentAttempt, repeatedWithFeedback, startAssessment, transferAssessment} from './assessment.js';
const consent=new Set();
const MAX_CUSTOM_COURSES = 15;
const $=id=>document.getElementById(id),el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n},btn=(text,fn,cls)=>{const b=el('button',text,cls);b.type='button';b.onclick=fn;return b};
const KEY=scopedKey('studypilot-courses-v1'),EXPIRY=7*86400000;let courses=structuredClone(catalog),active=catalog[0].id,progress={},budget=45,lessonId='0:0',view='learn',tab='lesson',saved=false,lastTouch=Date.now(),lastTick=Date.now(),lessonSeconds=0,teacherCounter=0,quizAnswered=false;
try{const raw=localStorage.getItem(KEY);if(raw){const data=JSON.parse(raw);if(!Number.isFinite(data.last)||Date.now()-data.last>EXPIRY){localStorage.removeItem(KEY)}else if(Array.isArray(data.custom)&&data.custom.length<=15){courses.push(...data.custom.map(c=>validateCourse(c)));const restored=courses.find(c=>c.id===data.active);if(restored){active=restored.id;if(flatten(restored).some(lesson=>lesson.id===data.lessonId))lessonId=data.lessonId;}if(data.progress&&typeof data.progress==='object')progress=data.progress;if(Number.isInteger(data.budget)&&data.budget>=5&&data.budget<=120)budget=data.budget;for(const id of data.consent||[data.active,...data.custom.map(c=>c.id),...Object.keys(progress)])if(courses.some(c=>c.id===id))consent.add(id);
 for(const c of courses){
  const sources=progress[c.id]?.catalogSources;
  if(consent.has(c.id)&&catalog.some(item=>item.id===c.id)&&Array.isArray(sources))c.sources=structuredClone(sources);
 }
 saved=consent.has(active)}}}catch{$('retention').textContent='Unable to read saved courses.'}
const course=()=>courses.find(c=>c.id===active)||courses[0],lessons=()=>flatten(course()),current=()=>lessons().find(l=>l.id===lessonId)||lessons()[0],stats=()=>progress[active]||={lessons:{},seconds:0,attempts:0,correct:0};
let emotionTimer;
const emotion=(state,line)=>{clearTimeout(emotionTimer);document.body.dataset.pip=state;$('pip-state').textContent=line;if(['happy','concerned'].includes(state))emotionTimer=setTimeout(()=>{if(document.body.dataset.pip===state)document.body.dataset.pip='reading'},2200)};
const companion=mountCompanion({learn:'#learn-view',catalog:'#catalog-view',teacher:'#teacher-view',materials:'.course-sidebar',preview:'.course-right'});
function scope(){
 const {dataset}=document.body;
 dataset.chatScope=active+'/'+lessonId;
 dataset.allowArchive=String(consent.has(active));
}
function retention(){
 scope();
 saved=consent.has(active);
 $('save-progress').checked=saved;
 $('retention').textContent=saved?'Saved on this device · 7 days since last save':'Unsaved · save or export before leaving';
}
let revision;
const courseRevisions=new Map();
try{revision=localStorage.getItem(KEY)}catch{}
function storageEntry(data,id){
 return JSON.stringify([data?.progress?.[id],data?.custom?.find(c=>c.id===id),data?.consent?.includes(id)]);
}
const schedulingProgress=lessons=>Object.fromEntries(Object.entries(lessons||{}).map(([id,p])=>[id,[!!p.passed,!!p.needsReview,!!p.wrong]]).filter(([,v])=>v.some(Boolean)));
function baselineFor(id){
 return courseRevisions.has(id)?courseRevisions.get(id):storageEntry(JSON.parse(revision||'{}'),id);
}
function outdated(){
 const latest=localStorage.getItem(KEY);
 if(!courseRevisions.has(active)&&latest===revision)return false;
 return baselineFor(active)!==storageEntry(JSON.parse(latest||'{}'),active);
}
window.addEventListener('storage',e=>{
 if(e.key!==KEY&&e.key!==null)return;
 const data=JSON.parse(e.newValue||'{}');
 if([...consent].some(id=>!data.consent?.includes(id))||outdated()){
  document.body.hidden=true;location.reload();
 }
});
function save(force=false){
 if(!saved&&!force)return false;
 try{
  if(outdated()){location.reload();return false}
  // Merge only the active course, preserving changes from other open course tabs.
  const data=JSON.parse(localStorage.getItem(KEY)||'null')||{custom:[],progress:{}};
  const ids=new Set(data.consent||[data.active,...data.custom.map(c=>c.id),...Object.keys(data.progress||{})].filter(Boolean));
  if(!force&&!ids.has(active)){consent.delete(active);retention();return false}
  const custom=data.custom.filter(c=>c.id!==active);
  const kept={...data.progress};
  if(saved){
   ids.add(active);kept[active]=stats();
   if(!catalog.some(c=>c.id===active))custom.push(course());
   else if(course().sources)kept[active].catalogSources=structuredClone(course().sources);
  }else{ids.delete(active);delete kept[active];purgeThreads([active])}
  const prev=data.custom.find(c=>c.id===active),invalidatedHere=[];
 const previousSources=prev?.sources??data.progress?.[active]?.catalogSources;
 const privateChanged=!saved||JSON.stringify([previousSources,data.progress?.[active]?.confirmed,data.progress?.[active]?.targetDate])!==JSON.stringify([course().sources,stats().confirmed,stats().targetDate]);
 if(privateChanged||JSON.stringify(schedulingProgress(data.progress?.[active]?.lessons))!==JSON.stringify(schedulingProgress(stats().lessons))){
   for(const [id,state] of Object.entries(kept)){
    if(id===active||!state.calendar?.dependencies?.includes(active))continue;
    if(baselineFor(id)===storageEntry(data,id))invalidatedHere.push(id);
    kept[id]={...state};
    invalidate(kept[id],!privateChanged);
   }
  }
  if(custom.length>15)throw Error('Library full');
  const next=ids.size?{last:Date.now(),consent:[...ids],custom,active:saved?active:[...ids][0],lessonId:saved?lessonId:'0:0',progress:kept,budget:saved?budget:data.budget}:null;
  if(!next)localStorage.removeItem(KEY);
  else localStorage.setItem(KEY,JSON.stringify(next));
  courseRevisions.set(active,storageEntry(next,active));
  for(const id of invalidatedHere){
   invalidate(progress[id],!privateChanged);
   courseRevisions.set(id,storageEntry(next,id));
  }
  return true;
 }catch{
  if(force){if(saved)consent.delete(active);else consent.add(active)}
  retention();$('retention').textContent='Storage blocked. Changes failed. Export your work.';
  emotion('concerned','Storage unavailable.');return false;
 }
}
window.addEventListener('beforeunload',e=>{
 if(!document.body.hidden&&courses.some(c=>!consent.has(c.id)&&!catalog.some(item=>item.id===c.id))){e.preventDefault();e.returnValue=true}
});
function purgeThreads(ids){
 const key=scopedKey('studypilot-chat-history-v1');
 const rest=JSON.parse(localStorage.getItem(key)||'[]').filter(entry=>!ids.includes(entry.scope?.split('/')[0]));
 if(rest.length)localStorage.setItem(key,JSON.stringify(rest));else localStorage.removeItem(key);
 document.dispatchEvent(new Event('studypilot:archive'));
}
function loadSources(){
 document.dispatchEvent(new CustomEvent('studypilot:materials',{detail:course().sources||[]}));
 document.dispatchEvent(new CustomEvent('studypilot:restore-facts',{detail:stats().confirmed||[]}));
}
function invalidate(state,preserve=false){
 if(state?.calendar){state.pendingWindows=state.calendar.input;state.calendarInvalidated=true;if(!preserve){delete state.calendar;delete state.change}}
}
function reviseSources(sources,keys){
 const state=stats();
 const previous=course().sources||[];
 const lost=previous.filter(old=>!sources.some(next=>next.label===old.label&&next.text===old.text));
 for(const [moduleIndex,group] of course().modules.entries())for(const [lessonIndex,lesson] of group.lessons.entries()){
  if(!lesson.citation||!lost.some(old=>lesson.evidenceLabels?.includes(old.label)||lesson.citation.startsWith(old.label+' · ')))continue;
  delete lesson.checkpointSyncId;
  const progress = state.lessons[`${moduleIndex}:${lessonIndex}`];
  if(progress){
   delete progress.passed;
   delete progress.earnedCompletion;
   delete progress.latestAssessment;
   delete progress.independentAt;
   delete progress.delayedRetentionAt;
   delete progress.checkpointAttempt;
   delete progress.checkpointFeedback;
   delete progress.exampleSeen;
   delete progress.needsReview;
   progress.wrong=0;
  }
  delete lesson.bodyCitations;
  delete lesson.publicSources;
  delete lesson.evidenceLabels;
  const replacement=grounded(lesson.title,sources);
  if(replacement)Object.assign(lesson,replacement);
  else{
   delete lesson.citation;
   Object.assign(lesson,{ungraded:true,body:'Source removed. Attach evidence before assessment.',example:'Compare a new example with your notes.',
    objective:'Review your notes.',quiz:{question:'Ungraded practice · How confident are you?',choices:['Ready','Need help','Need examples','Need a source'],correct:0,explanation:'No source available for grading.'}});
  }
 }
 if(lost.length){
  for(const attempt of state.attemptLog||[])if(lost.some(old=>attempt.evidence?.startsWith(old.label+' · ')))attempt.evidence='Source removed';
  const lesson=current();
  $('lesson-body').textContent=lesson.body;$('lesson-example').textContent=lesson.example;$('lesson-objective').textContent=lesson.objective;
  $('quiz-view').hidden=true;$('quiz-feedback').hidden=true;$('quiz-next-actions').hidden=true;
 }
 course().sources=sources;
 const allowed=new Set(records(sources).map(factKey));
 state.confirmed=keys.filter(k=>allowed.has(k));
 state.decisions=[...(state.decisions||[]).filter(d=>allowed.has(d.key)),...[...allowed].filter(key=>state.confirmed.includes(key)!==(state.previous||[]).includes(key)).map(key=>({key,at:Date.now(),approved:state.confirmed.includes(key)}))].slice(-100);
 state.previous=state.confirmed;
 invalidate(state);
 const failed=saved&&!save();calendar.refresh();
 if(failed){$('calendar-status').textContent='Device update failed. The saved copy may still contain previous evidence.';return}
 $('calendar-status').textContent='Evidence changed. Check the available time and recommit to revise your plan.';
}
document.addEventListener('studypilot:decision',e=>reviseSources(e.detail.sources,e.detail.keys));
document.addEventListener('studypilot:cleared',()=>reviseSources([],[]));

const checkpointStatus=$('checkpoint-sync-status');
const checkpointButtons=[$('share-checkpoints'),$('restore-checkpoints'),$('remove-checkpoints')];
async function checkpointSync(mode){
 const owner=currentLearnerContextOwner(),localId=active,selectedCourse=course();
 const builtIn=catalogCheckpointIds(localId);
 if(!owner){checkpointStatus.textContent='Sign in to sync checkpoints.';return}
 if(!builtIn&&!saved){checkpointStatus.textContent='Save this course on this device before syncing its checkpoints.';return}
 if(mode==='restore'&&!saved){checkpointStatus.textContent='Turn on local saving to restore checkpoints to this device.';return}
 if(!builtIn&&mode!=='share'&&!portableCourseId(selectedCourse.checkpointSyncId)){
  checkpointStatus.textContent='Import the exported copy of this course to find its shared checkpoints.';
  return;
 }
 const courseId=builtIn ? localId : identifyPortableCheckpoints(selectedCourse);
 if(!builtIn&&!save()){
  checkpointStatus.textContent='The course’s checkpoint identifiers could not be saved on this device.';
  return;
 }
 const targets=()=>new Map(lessons().filter(lesson=>!lesson.ungraded).map(lesson=>[builtIn?lesson.id:lesson.checkpointSyncId,lesson.id]).filter(([id])=>id));
 const completed=mode==='share'?[...targets()].filter(([,id])=>stats().lessons[id]?.passed).map(([id])=>id):[];
 const label=mode==='clear'?'Remove this course’s checkpoint snapshot from your account? Existing progress stays on each device.':
  'Share this course’s identifier and replace its account snapshot with '+completed.length+' completed checkpoints from this device?';
 if(mode!=='restore'&&!confirm(label))return;
 const expectedAccount=decodeURIComponent(owner.slice('account-'.length));
 const check=()=>currentLearnerContextOwner()===owner&&active===localId&&course()===selectedCourse;
 async function request(operation,fields={}){
  const response=await fetch('/api/web-auth?action=learner',{method:'POST',cache:'no-store',credentials:'same-origin',
   headers:{'Content-Type':'application/json'},body:JSON.stringify({operation,expectedAccount,courseId,...fields}),signal:AbortSignal.timeout(9000)});
  if(response.status===409)throw Error('This learner record changed on another device. Review before trying again.');
  if(response.status===422)throw Error('The account’s checkpoint storage is full. Remove an older snapshot first.');
  if(response.status===401)throw Error('Sign in again to sync checkpoints.');
  if(!response.ok)throw Error('Online sync is unavailable. Your local course is still here.');
  const record=await response.json();
  if(!Number.isInteger(record?.revision)||!Array.isArray(record.completed))throw Error('Could not read synced checkpoints.');
  return record;
 }
 checkpointButtons.forEach(button=>{button.disabled=true});
 try{
  const record=await request('read-checkpoints');
  if(!check())return;
  if(mode==='restore'){
   const state=stats(),before=structuredClone(state.lessons);
   const local=targets();
   const matched=record.completed.map(id=>local.get(id)).filter(Boolean);
   for(const id of matched) (state.lessons[id]||={attempts:0,wrong:0}).passed=true;
   if(!save()){state.lessons=before;throw Error('The checkpoints could not be saved on this device.')}
   metrics();renderOutline();
   checkpointStatus.textContent=matched.length ? 'Shared checkpoints restored. Existing local progress was kept.' :
    'No shared checkpoints matched this copy. Existing local progress was kept.';
   return;
  }
  await request('save-checkpoints',{revision:record.revision,approved:true,completed});
  if(check())checkpointStatus.textContent=mode==='clear'?'Shared checkpoints removed. Local progress was kept.':'Selected course checkpoints synchronized.';
 }catch(problem){if(check())checkpointStatus.textContent=problem.message}
 finally{checkpointButtons.forEach(button=>{button.disabled=false})}
}
checkpointButtons[0].onclick=()=>void checkpointSync('share');
checkpointButtons[1].onclick=()=>void checkpointSync('restore');
checkpointButtons[2].onclick=()=>void checkpointSync('clear');
function download(name,obj){const url=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}));const a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),500)}
function showView(next){view=next;for(const id of ['learn','catalog','teacher']){$(id+'-view').hidden=id!==next;$('nav-'+id).classList.toggle('nav-active',id===next)}companion.follow(next);if(next==='learn')render();else if(next==='catalog')renderCatalog()}
function showTab(next){tab=next;for(const id of ['lesson','plan','review','syllabus']){$(id+'-view').hidden=id!==next;$('tab-'+id).setAttribute('aria-selected',String(id===next))}if(next==='plan')renderSchedule();if(next==='review')renderReview()}
function selectCourse(id){if(!courses.some(x=>x.id===id))return;active=id;retention();loadSources();lessonId=lessons().find(l=>!l.ungraded&&!stats().lessons[l.id]?.passed)?.id||lessons()[0].id;lessonSeconds=0;showView('learn');showTab('lesson');renderLesson();save();emotion('happy','Let’s start learning.')}
function openLesson(id){if(!lessons().some(l=>l.id===id))return;lessonId=id;lessonSeconds=0;showView('learn');showTab('lesson');renderLesson();save();emotion('reading','Let’s work through this.')}
function renderOutline(){for(const root of [$('outline'),$('syllabus-outline')]){root.replaceChildren();course().modules.forEach((m,mi)=>{const group=el('section',undefined,'outline-module');group.append(el('h3',m.title));m.lessons.forEach((l,li)=>{const id=mi+':'+li,p=stats().lessons[id],b=btn('',()=>openLesson(id),'outline-lesson'+(id===lessonId?' active':'')+(p?.passed?' done':''));b.append(el('span',p?.passed?'✓':'○','lesson-dot'));const label=el('span',l.title);label.append(el('small',l.minutes+' min'+(p?.passed?' · completed':'')));b.append(label);group.append(b)});root.append(group)})}}
function metrics(){const s=stats(),ls=lessons().filter(l=>!l.ungraded),done=ls.filter(l=>s.lessons[l.id]?.passed).length,pct=ls.length?Math.round(done/ls.length*100):0;$('progress-text').textContent=pct+'%';$('course-progress').value=pct;$('time-studied').textContent=Math.floor(s.seconds/60)+' min';$('accuracy').textContent=s.attempts?Math.round(s.correct/s.attempts*100)+'%':'—';$('attempt-count').textContent=s.attempts?s.attempts+(s.attempts===1?' attempt':' attempts'):'No attempts yet';const next=ls.find(l=>!s.lessons[l.id]?.passed);$('today-title').textContent=next?.title||(ls.length?'Course complete':'Planned material');$('today-detail').textContent=next?next.minutes+' min · '+next.module:'Review your answers and keep practising.';$('today-go').disabled=!next;$('continue-study').textContent=next?'Continue learning →':'Review course →'}
function render(){const c=course();$('course-title').textContent=c.title;$('course-description').textContent=c.description;$('course-category').textContent=c.category||'Teacher course';const list=$('course-list');list.replaceChildren(...courses.map(c=>btn(c.title,()=>selectCourse(c.id),'course-select'+(c.id===active?' selected':''))));metrics();renderOutline()}
function scheduleContext(){
 let library={};
 try{library=JSON.parse(localStorage.getItem(KEY)||'{}')}catch{}
 return courseWork(course(),library.custom||[],{...library.progress,[active]:stats()});
}
const calendar=mountCalendar($('calendar-fields'),stats,course,()=>budget,save,scheduleContext,()=>{
 if(tab==='plan')renderSchedule();
});
function applyLessonPreference(){
 const preference=relevantMemories(localLearnerContext(),'tutor','Explanation style',{courseId:course().id})
   .find(memory=>memory.kind==='study-preference');
 const example=$('lesson-example').parentElement;
 if(preference && /^(?:worked examples?|examples? first)$/i.test(preference.value.trim())){
  $('lesson-body').before(example);
  $('example-order').textContent='Worked example first, from your approved explanation preference.';
 }else{
  $('lesson-body').after(example);
  $('example-order').textContent='';
 }
}
document.addEventListener('studypilot:learner-context-changed',applyLessonPreference);
window.addEventListener('storage',event=>{
 if(event.key===null||event.key==='studypilot-current-learner'||event.key.startsWith('studypilot-context-revision:'))applyLessonPreference();
});
const lessonPractice = el('section', undefined, 'worked-example');
$('ask-lesson').parentElement.before(lessonPractice);
function renderPractice(lesson) {
 const practice = authoredPractice(lesson);
 lessonPractice.replaceChildren();
 lessonPractice.hidden = !practice;
 if (!practice) return;
 lessonPractice.append(el('h3', 'Authored lesson practice'));
 const items = el('dl');
 for (const [label, value] of [
  ['Prerequisites', practice.prerequisites], ['Common misconception', practice.misconception],
  ['Guided practice', practice.guided], ['Independent practice', practice.independent],
 ]) items.append(el('dt', label), el('dd', value));
 const mastery = el('details');
 mastery.append(el('summary', 'Check your practice'), el('p', practice.mastery));
 const [name, url] = packReferences[practice.reference];
 const reference = el('a', name);
 reference.href = url;
 const reading = el('p');
 reading.append('Optional reading ', reference);
 lessonPractice.append(items, mastery, reading);
}
const examplePanel=$('lesson-example').parentElement;
const revealExample=btn('Show the worked example',()=>{
 const record=stats().lessons[current().id]||={attempts:0,wrong:0};
 record.exampleSeen=true;
 if(record.checkpointAttempt?.mode!=='transfer'&&record.checkpointAttempt)record.checkpointAttempt.assisted=true;
 examplePanel.hidden=false;revealExample.hidden=true;save();
},'secondary');
$('start-quiz').before(revealExample);
const transferButton=btn('Try a different example',()=>showQuiz('transfer'),'secondary');
$('retry-quiz').after(transferButton);
function renderLesson(){scope();calendar.refresh();document.dispatchEvent(new Event('studypilot:scope'));const l=current();$('lesson-module').textContent=l.module;$('lesson-title').textContent=l.title;$('lesson-duration').textContent=l.minutes+' min';$('lesson-objective').textContent=l.objective;$('lesson-body').textContent=l.body+(l.bodyCitations?.length?'\n\n'+l.bodyCitations.join('\n'):l.ungraded&&l.citation?'\n\n'+l.citation:'');$('lesson-example').textContent=l.example;$('ask-lesson').href='/study.html?topic='+encodeURIComponent(l.title);$('quiz-view').hidden=true;$('quiz-feedback').hidden=true;$('quiz-next-actions').hidden=true;quizAnswered=false;applyLessonPreference();examplePanel.hidden=Boolean(transferAssessment(l)&&!stats().lessons[l.id]?.exampleSeen);revealExample.hidden=!examplePanel.hidden;renderPractice(l);renderOutline()}
function showQuiz(requested){
 const lesson=current();
 const record=stats().lessons[lesson.id]||={attempts:0,wrong:0};
 const transfer=transferAssessment(lesson);
 const mode=(requested||record.checkpointAttempt?.mode)==='transfer'&&transfer?'transfer':'base';
 const q=mode==='transfer'?transfer:lesson.quiz;
 if(!isAssessmentAttempt(q,record.checkpointAttempt)){
  const seen=mode==='base'&&Boolean(transfer&&record.exampleSeen);
  record.checkpointAttempt={...startAssessment(q,{id:crypto.randomUUID(),assisted:seen||repeatedWithFeedback(record,q)}),mode};
  save();
 }
 const attempt=record.checkpointAttempt;
 const labels=new Map(assessmentChoices(q).map(choice=>[choice.id,choice.label]));
 $('quiz-view').hidden=false;$('quiz-question').textContent=q.question;
 $('quiz-options').replaceChildren(...attempt.order.map(id=>{
  const label=el('label'),input=el('input');
  input.type='radio';input.name='answer';input.value=id;input.required=true;
  input.checked=attempt.selected===id;
  input.onchange=()=>{attempt.selected=id;save()};
  label.append(input,el('span',labels.get(id)));return label;
 }));
 const misses=record.wrong||0;
 $('retry-guidance').open=false;
 $('retry-guidance').hidden=lesson.ungraded||(mode==='base'&&misses<2);
 $('retry-example').textContent=q.hint||lesson.example;
 $('retry-guidance').ontoggle=()=>{if($('retry-guidance').open){attempt.assisted=true;save()}};
 $('quiz-feedback').hidden=true;$('quiz-next-actions').hidden=true;$('submit-answer').disabled=false;quizAnswered=false;
 emotion('listening','You’ve got this.');$('quiz-view').scrollIntoView({block:'nearest',behavior:'smooth'});
}
$('quiz-view').onsubmit=e=>{
 e.preventDefault();if(quizAnswered)return;
 const value=new FormData(e.currentTarget).get('answer');if(value===null)return;
 const l=current(),s=stats(),p=s.lessons[l.id],attempt=p?.checkpointAttempt;
 const transfer=transferAssessment(l),q=(attempt?.mode==='transfer'?transfer:null)||l.quiz;
 if(!isAssessmentAttempt(q,attempt))return;
 const {correct,index}=gradeAssessment(q,attempt,value);
 delete p.checkpointAttempt;
 quizAnswered=true;$('submit-answer').disabled=true;
 for(const input of $('quiz-options').querySelectorAll('input'))input.disabled=true;
 const feedback=$('quiz-feedback');feedback.hidden=false;
 if(l.ungraded){
  p.selfReviews=(p.selfReviews||0)+1;
  delete feedback.dataset.result;
  feedback.textContent=q.explanation;save();return;
 }
 const at=Date.now(),assisted=attempt.assisted||$('retry-guidance').open;
 applyAssessment(p,{correct,assisted,at,questionId:attempt.questionId,mode:attempt.mode});
 p.attempts++;p.last=at;s.attempts++;
 if(correct){p.passed=true;s.correct++}
 calendar.record({id:attempt.id,correct,assisted,at,lessonId:l.id,questionId:attempt.questionId,topic:l.title,
  deadline:course().deadline,selected:q.choices[index],evidence:l.citation||l.title+' · '+q.explanation});
 feedback.dataset.result=correct?'correct':'wrong';
 feedback.textContent=(correct?'Correct. ':'Not quite. ')+(!correct&&q.mistakes?.[index]?q.mistakes[index]+' ':'')+q.explanation+
  (assisted?' This attempt used guidance.':'')+(!correct&&p.passed?' Your earlier completion is kept.':'');
 if(transfer && attempt.mode==='base'){p.exampleSeen=true;examplePanel.hidden=false;revealExample.hidden=true}
 transferButton.hidden=!transfer||attempt.mode==='transfer';
 $('quiz-next-actions').hidden=false;$('next-lesson').hidden=!p.passed;$('retry-quiz').hidden=false;
 emotion(correct?'happy':'concerned',correct?'Nicely done!':'Let’s revisit this.');
 metrics();renderOutline();save();
};
$('start-quiz').onclick=()=>showQuiz();$('retry-quiz').onclick=()=>showQuiz(stats().lessons[current().id]?.latestAssessment?.mode);$('next-lesson').onclick=()=>{const ls=lessons(),idx=ls.findIndex(l=>l.id===lessonId),next=ls.slice(idx+1).find(l=>!l.ungraded);if(next)openLesson(next.id);else{showTab('review');emotion('happy','You reached the end!')}};
function renderSchedule() {
  const state=stats(),{lessons:progress}=state;
  const pending = lessons().filter(lesson=>!lesson.ungraded);
  const root = $('schedule');
  root.replaceChildren();
  const targetDate=document.createElement('input');
  const label=el('label','Course target (optional)');
  targetDate.type='date';
  targetDate.value=(state.targetDate??course().deadline??'').slice(0,10);
  label.append(targetDate);
  const applyTarget=btn('Apply target date',()=>{
    if(targetDate.value)validDay(targetDate.value);
    state.targetDate=targetDate.value;
    invalidate(state);save();calendar.refresh();
  },'secondary');
  root.append(label,applyTarget);
  let days,feasibility;
  const context=scheduleContext();
  try{
    if(state.calendarInvalidated)throw Error('Your previous timetable is no longer current. Review and recommit it before previewing a new study plan.');
    if(context.previewTarget){
      if(context.warnings.length)throw Error(context.warnings.join(' ')+' Review the relevant timetable before computing available time.');
      const savedInput=state.calendar?.input||state.pendingWindows||[];
      const windows=state.calendar?.windows||(savedInput[0]?availability(savedInput[0]):undefined);
      const busy=[...context.busy,...availability(savedInput[1]||''),...(state.calendar?.result?.blocks||[])];
      ({days,feasibility}=makeDatedSchedule(pending,budget,progress,{deadline:context.previewTarget,windows,busy}));
      const summary=el('p',coursePlanSummary(feasibility),'hint');summary.setAttribute('role','status');root.append(summary);
      if(feasibility.missing.length){
        root.append(el('p','The list below prioritizes what fits. Change your daily limit or commit different study windows to preview another plan.','hint'));
        const missing=el('ul');
        for(const item of feasibility.missing)missing.append(el('li',item.label+' · '+item.minutes+' min unscheduled'));
        root.append(missing);
      }
    } else days = makeSchedule(pending,budget,progress);
  }catch(error){
    root.append(el('p',error.message,'hint'));
    return;
  }
  if (!days.length) {
    if(!feasibility?.requiredMinutes)root.append(el('p', pending.length?'All lessons passed. Open Review to revisit difficult topics.':'This outline has no assessed lessons yet.', 'hint'));
    return;
  }
  for (const day of days) {
    const card = el('article', undefined, 'schedule-day');
    const heading = el('header', day.date||'Day '+day.number);
    heading.append(el('span', day.minutes + ' minutes'));
    card.append(heading);
    for (const lesson of day.lessons) {
      const button = btn(lesson.title, () => openLesson(lesson.id));
      const detail = [];
      if (lesson.review||progress[lesson.id]?.wrong) detail.push('Review');
      if (day.date&&!feasibility.assumedWindows) detail.push(clock(lesson.start)+'–'+clock(lesson.end));
      if (lesson.parts > 1) detail.push('Part ' + lesson.part + ' of ' + lesson.parts);
      detail.push(lesson.minutes + ' min');
      button.append(el('small', detail.join(' · ')));
      card.append(button);
    }
    root.append(card);
  }
}
function renderReview(){const root=$('review-list');root.replaceChildren();const s=stats(),weak=lessons().filter(l=>s.lessons[l.id]?.needsReview??s.lessons[l.id]?.wrong);if(!weak.length){root.append(el('p','No difficult topics recorded yet. Complete a knowledge check first.','hint'));return}for(const l of weak){const p=s.lessons[l.id],card=el('article',undefined,'review-card'),text=el('div');text.append(el('strong',l.title),el('p',p.wrong?p.wrong+' missed attempt'+(p.wrong===1?'':'s')+' · Needs review':'Try an independent check'));card.append(text,btn('Review →',()=>openLesson(l.id),'secondary'));root.append(card)}}
function renderCatalog(){const root=$('catalog-grid');root.replaceChildren();for(const [i,c] of courses.entries()){const card=el('article',undefined,'catalog-card'),color=el('div',c.title.split(' ').filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase(),'catalog-color'),content=el('div');content.append(el('span',c.category||'Teacher course','course-kicker'),el('h2',c.title),el('p',c.description),el('p',c.modules.length+' modules · '+flatten(c).length+' lessons'),btn('Open course →',()=>selectCourse(c.id),'primary'));card.append(color,content);root.append(card)}}
for(const page of ['learn','catalog','teacher']){for(const prefix of ['nav-','mobile-'])$(prefix+page).onclick=()=>showView(page)}$('side-catalog').onclick=()=>showView('catalog');for(const page of ['lesson','plan','review','syllabus'])$('tab-'+page).onclick=()=>showTab(page);syncBudget();$('daily-budget').onchange=()=>{budget=Number($('daily-budget').value);renderSchedule();save()};$('continue-study').onclick=$('today-go').onclick=()=>{const next=lessons().find(l=>!l.ungraded&&!stats().lessons[l.id]?.passed);next?openLesson(next.id):showTab('review')};$('export-progress').onclick=()=>download('studypilot-progress.json',{course:course().title,seconds:stats().seconds,attempts:stats().attempts,correct:stats().correct,lessons:lessons().map(l=>({title:l.title,...stats().lessons[l.id]}))});
function syncBudget(){const value=String(budget),select=$('daily-budget');if(!Array.from(select.options).some(option=>option.value===value))select.append(new Option(value,value));select.value=value;}
$('preferences-go').onclick=()=>showTab('syllabus');$('save-progress').checked=saved;$('save-progress').onchange=()=>{if($('save-progress').checked)consent.add(active);else consent.delete(active);retention();save(true)};$('erase-progress').onclick=()=>{if(!confirm('Clear all '+consent.size+' saved courses and reset the library?'))return;try{localStorage.removeItem(KEY);revision=null;courseRevisions.clear();purgeThreads([...consent])}catch{return emotion('concerned','Storage blocked.')}consent.clear();saved=false;$('save-progress').checked=false;courses=structuredClone(catalog);progress={};selectCourse(catalog[0].id);emotion('idle','Local course data cleared.')};
for(const t of ['pointerdown','keydown','touchstart'])document.addEventListener(t,()=>lastTouch=Date.now(),{passive:true});
setInterval(()=>{const now=Date.now(),delta=Math.min(5,Math.max(0,(now-lastTick)/1000));lastTick=now;if(document.hidden||view!=='learn'||tab!=='lesson'||now-lastTouch>60000)return;lessonSeconds+=delta;stats().seconds+=delta;metrics();if(Math.floor(lessonSeconds)%15<5)save()},5000);
// Teacher authoring: validated, bounded, portable JSON. All fields are plain text.
function addTeacherLesson(){if($('teacher-lessons').children.length>=80)return;const id=++teacherCounter,details=el('details',undefined,'teacher-lesson');details.open=true;details.dataset.lesson=id;details.append(el('summary','Lesson '+id));const field=(key,label,type='text',max=100,placeholder='')=>{const l=el('label',label),input=el(type==='textarea'?'textarea':'input');input.name=key;input.required=true;if(type!=='textarea')input.type=type;else input.rows=3;if(type==='number'){input.min=5;input.max=120;input.value=25}else{input.maxLength=max;input.placeholder=placeholder}l.append(input);details.append(l);return input};field('module','Module name','text',100,'e.g. Foundations');field('title','Lesson title');field('minutes','Estimated minutes','number');field('objective','Learning objective','textarea',500);field('body','Lesson content','textarea',12000);field('example','Worked example','textarea',4000);field('question','Quiz question','textarea',500);for(let i=0;i<4;i++)field('choice'+i,'Answer option '+(i+1),'text',350);const label=el('label','Correct option'),select=el('select');select.name='correct';for(let i=0;i<4;i++){const o=el('option','Option '+(i+1));o.value=i;select.append(o)}label.append(select);details.append(label);field('explanation','Explanation of correct answer','textarea',800);details.append(btn('Remove lesson',()=>{if($('teacher-lessons').children.length>1)details.remove()},'quiet'));$('teacher-lessons').append(details);return details}
function teacherData(){const modules=new Map();for(const d of $('teacher-lessons').children){const v=n=>d.querySelector('[name="'+n+'"]').value.trim();const module=v('module');if(!modules.has(module))modules.set(module,[]);modules.get(module).push({title:v('title'),minutes:Number(v('minutes')),objective:v('objective'),body:v('body'),example:v('example'),quiz:{question:v('question'),choices:[0,1,2,3].map(i=>v('choice'+i)),correct:Number(v('correct')),explanation:v('explanation')}})}return validateCourse({id:'teacher-'+crypto.randomUUID(),title:$('teacher-title').value.trim(),description:$('teacher-description').value.trim(),category:'Teacher course',modules:[...modules].map(([title,lessons])=>({title,lessons}))})}
function teacherAction(kind){try{if(!$('teacher-course').reportValidity())return;const data=teacherData();if(kind==='export'){download('studypilot-course.json',data);$('teacher-status').textContent='Course file exported. Share it with your students.';return}if(courses.length>=catalog.length+MAX_CUSTOM_COURSES)throw Error('Course library is full. Export or clear existing custom courses.');courses.push(data);save();$('teacher-status').textContent='Course added to your library.';selectCourse(data.id)}catch(e){$('teacher-status').textContent=e.message}}
$('add-lesson').onclick=addTeacherLesson;addTeacherLesson();$('teacher-course').onsubmit=e=>{e.preventDefault();teacherAction('save')};$('export-course').onclick=()=>teacherAction('export');
$('import-course').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>750000)throw Error('Import limit reached (750 KB).');const data=validateCourse(JSON.parse(await file.text()));if(courses.length>=catalog.length+MAX_CUSTOM_COURSES)throw Error('Import limit reached (15 custom courses).');const c={...data,sources:[],id:'teacher-'+crypto.randomUUID(),category:'Teacher course'};courses.push(c);save();$('import-status').textContent='Imported '+c.title;selectCourse(c.id)}catch(err){$('import-status').textContent=err.message}finally{e.target.value=''}};
// Optional AI suggestions: same fixed, consent-gated inference route. The draft never changes a course.
$('prepare-plan').onclick=()=>{
 $('plan-prompt').value='Suggest a study approach for '+course().title+' with '+budget+' minutes each day. Include practice and review.';
};
let planRequest;
$('stop-plan').onclick=()=>planRequest?.abort();
document.addEventListener('studypilot:scope',()=>planRequest?.abort());
window.addEventListener('pagehide',()=>planRequest?.abort());
$('ai-plan').onclick=async()=>{
 const prompt=$('plan-prompt').value.trim(), status=$('plan-status'), result=$('ai-plan-result');
 if(!prompt){status.textContent='Prepare and review the question before sending.';return}
 const controller=new AbortController();
 planRequest=controller;
 $('ai-plan').disabled=true;
 $('stop-plan').hidden=false;
 status.textContent='Connecting to online study…';
 result.hidden=true;
 result.textContent='';
 try{
  const {answer,sources}=await studentReply(prompt,{
   signal:controller.signal,
   onConnect(){status.textContent='Finding public sources…'},
   onText(text){
    if(controller.signal.aborted)return;
    if(result.hidden)status.textContent='Pip is writing a suggestion.';
    result.hidden=false;
    result.textContent=text;
   }
  });
  if(controller.signal.aborted)return;
  result.textContent=answer;
  appendSources(result,sources);
  result.hidden=false;
  status.textContent='Online suggestion. Review it alongside your local timetable.';
 }catch(error){
  result.textContent='';
  result.hidden=true;
  $('ai-plan').textContent='Retry reviewed question';
  status.textContent=controller.signal.aborted?'Suggestion stopped.':error.message+' Your local plan is still available.';
 }finally{
  planRequest=null;
  $('ai-plan').disabled=false;
  $('stop-plan').hidden=true;
 }
};
for(const [id,attr] of [['pip-hat','hat'],['pip-glasses','glasses']])$(id).onchange=()=>$('pip-scene').dataset[attr]=$(id).value;
render();renderLesson();showView('learn');showTab('lesson');

// Marketing links open the appropriate local course or role without sending data.
const incoming=new URLSearchParams(location.search);
if(courses.some(c=>c.id===incoming.get('subject')))selectCourse(incoming.get('subject'));
if(['catalog','teacher'].includes(incoming.get('view')))showView(incoming.get('view'));

retention();
document.addEventListener('studypilot:transfer',event=>{
 const plan=event.detail;
 try{
  const planned=validateCourse(structuredClone(plan.course));
  planned.sources=structuredClone(plan.sources);
  const index=courses.findIndex(c=>c.id===planned.id);
  if(index>=0){
   if(!plan.remember||!plan.extendHosted||!consent.has(planned.id))throw Error('This course is already open.');
   const latest=JSON.parse(localStorage.getItem(KEY)||'{}');
   if(baselineFor(planned.id)!==storageEntry(latest,planned.id))throw Error('The saved course changed in another tab. Reload before adding lessons.');
   courses[index]=appendHostedModules(courses[index],planned);
  }else{
   if(courses.length>=catalog.length+MAX_CUSTOM_COURSES)throw Error('The course library is full.');
   courses.push(planned);
  }
  budget=plan.budget;syncBudget();
  selectCourse(planned.id);
  if(plan.remember){consent.add(active);retention()}
  plan.accepted=!plan.remember||save(true);
  if(plan.accepted){
   document.dispatchEvent(new CustomEvent('studypilot:restore-pins',{detail:plan.pins||[]}));
   history.replaceState(null,'',location.pathname);
   window.opener=null;document.body.hidden=false;
  }
  if(!plan.accepted){
   plan.error='Saving failed. Try opening without saving.';
   if(plan.sameTab){
    consent.delete(active);retention();
    $('retention').textContent='Saving failed. Course open in memory only. Export before leaving.';
    document.body.hidden=false;history.replaceState(null,'',location.pathname);
   }
  }
 }catch(error){plan.error=error.message}
});
// Transfer once the document and deferred course and chat modules are ready.
// Fonts, imagery and other independent resources must not delay approval.
document.addEventListener('DOMContentLoaded',()=>{
 if(!location.hash.startsWith('#transfer-'))return loadSources();
 document.body.hidden=true;
 try{
  if(window.opener?.location.origin===location.origin){
   window.opener.dispatchEvent(new CustomEvent('studypilot:ready-'+location.hash.slice(10),{detail:window}));
  }
 }catch{/* Cross-origin openers cannot exchange drafts. */}
 setTimeout(()=>{if(document.body.hidden){document.body.replaceChildren(el('p','Transfer interrupted. Return to your workspace and approve again.'));document.body.hidden=false}},31000);
});


const grid=document.querySelector('.course-layout');
function mobilePane(next){grid.dataset.mobilePane=next;$('mobile-pip').setAttribute('aria-pressed',String(next==='pip'));}
$('mobile-pip').onclick=()=>mobilePane(grid.dataset.mobilePane==='pip'?'lesson':'pip');
for(const id of ['mobile-learn','mobile-catalog','mobile-teacher'])$(id).addEventListener('click',()=>mobilePane('lesson'));
$('ask-lesson').onclick=event=>{
  event.preventDefault();
  if(matchMedia('(max-width:850px)').matches)mobilePane('pip');
  const lesson=current();
  document.dispatchEvent(new CustomEvent('studypilot:lesson-context',{detail:{title:lesson.title,publicSources:lesson.publicSources,example:lesson.example,body:[lesson.objective,lesson.example,lesson.body].join('\n')}}));
};
for(const [id,property,initial,min,max,direction] of [['resize-index','--index',14,12,23,1],['resize-pip','--pip',30,24,40,-1]]){
  const handle=$(id);let value=initial,start=null;
  try{const stored=Number(localStorage.getItem(property));if(stored>=min&&stored<=max)value=stored;}catch{}
  function resize(next){value=Math.max(min,Math.min(max,next));grid.style.setProperty(property,value+'%');}
  function remember(){try{localStorage.setItem(property,String(value));}catch{}}
  resize(value);
  handle.onkeydown=event=>{if(!['ArrowLeft','ArrowRight'].includes(event.key))return;event.preventDefault();resize(value+direction*(event.key==='ArrowRight'?1:-1));remember();};
  handle.onpointerdown=event=>{if(event.button!==0)return;start={x:event.clientX,value};handle.setPointerCapture(event.pointerId);};
  handle.onpointermove=event=>{if(start)resize(start.value+direction*(event.clientX-start.x)*100/grid.clientWidth);};
  handle.onlostpointercapture=()=>{if(start)remember();start=null;};
}

$('export-active').onclick=()=>{
 const selected=course();
 if(!catalogCheckpointIds(selected.id)){
  identifyPortableCheckpoints(selected);
  if(saved&&!save()){emotion('concerned','Could not save the course identifiers. Try exporting after reloading.');return;}
 }
 download('studypilot-course.json',selected);
};
$('return-lesson').onclick=()=>{mobilePane('lesson');$('ask-lesson').focus()};
