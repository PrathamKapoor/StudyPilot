import {grounded} from './planning.js';
import {courseWork} from './course-work.js';
import {records,factKey} from './facts.js';
import {scopedKey} from './learner.js';
import {mountCalendar} from './calendar-view.js';
import {mountCompanion} from './companion.js';
import {catalog,flatten,makeSchedule,validateCourse,grade} from './curriculum.js';
const consent=new Set();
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
try{revision=localStorage.getItem(KEY)}catch{}
function outdated(){
 const latest=localStorage.getItem(KEY);
 if(latest===revision)return false;
 const old=JSON.parse(revision||'{}'),now=JSON.parse(latest||'{}');
 const entry=data=>JSON.stringify([data.progress?.[active],data.custom?.find(c=>c.id===active),data.consent?.includes(active)]);
 return entry(old)!==entry(now);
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
  const prev=data.custom.find(c=>c.id===active);
  if(!saved||JSON.stringify([prev?.sources,data.progress?.[active]?.confirmed])!==JSON.stringify([course().sources,stats().confirmed])){
   for(const [id,state] of Object.entries(kept))if(id!==active&&state.calendar?.dependencies?.includes(active))invalidate(state);
  }
  if(custom.length>15)throw Error('Library full');
  if(!ids.size)localStorage.removeItem(KEY);
  else localStorage.setItem(KEY,JSON.stringify({last:Date.now(),consent:[...ids],custom,active:saved?active:[...ids][0],lessonId:saved?lessonId:'0:0',progress:kept,budget:saved?budget:data.budget}));
  revision=localStorage.getItem(KEY);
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
function invalidate(state){
 if(state?.calendar){state.pendingWindows=state.calendar.input;delete state.calendar;delete state.change}
}
function reviseSources(sources,keys){
 const state=stats();
 const previous=course().sources||[];
 const lost=previous.filter(old=>!sources.some(next=>next.label===old.label&&next.text===old.text));
 for(const group of course().modules)for(const lesson of group.lessons){
  if(!lesson.citation||!lost.some(old=>lesson.citation.startsWith(old.label+' · ')))continue;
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
function download(name,obj){const url=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}));const a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),500)}
function showView(next){view=next;for(const id of ['learn','catalog','teacher']){$(id+'-view').hidden=id!==next;$('nav-'+id).classList.toggle('nav-active',id===next)}companion.follow(next);if(next==='learn')render();else if(next==='catalog')renderCatalog()}
function showTab(next){tab=next;for(const id of ['lesson','plan','review','syllabus']){$(id+'-view').hidden=id!==next;$('tab-'+id).setAttribute('aria-selected',String(id===next))}if(next==='plan')renderSchedule();if(next==='review')renderReview()}
function selectCourse(id){if(!courses.some(x=>x.id===id))return;active=id;retention();loadSources();lessonId=lessons().find(l=>!stats().lessons[l.id]?.passed)?.id||lessons()[0].id;lessonSeconds=0;showView('learn');showTab('lesson');renderLesson();save();emotion('happy','Let’s start learning.')}
function openLesson(id){if(!lessons().some(l=>l.id===id))return;lessonId=id;lessonSeconds=0;showView('learn');showTab('lesson');renderLesson();save();emotion('reading','Let’s work through this.')}
function renderOutline(){for(const root of [$('outline'),$('syllabus-outline')]){root.replaceChildren();course().modules.forEach((m,mi)=>{const group=el('section',undefined,'outline-module');group.append(el('h3',m.title));m.lessons.forEach((l,li)=>{const id=mi+':'+li,p=stats().lessons[id],b=btn('',()=>openLesson(id),'outline-lesson'+(id===lessonId?' active':'')+(p?.passed?' done':''));b.append(el('span',p?.passed?'✓':'○','lesson-dot'));const label=el('span',l.title);label.append(el('small',l.minutes+' min'+(p?.passed?' · completed':'')));b.append(label);group.append(b)});root.append(group)})}}
function metrics(){const s=stats(),ls=lessons(),done=ls.filter(l=>s.lessons[l.id]?.passed).length,pct=Math.round(done/ls.length*100);$('progress-text').textContent=pct+'%';$('course-progress').value=pct;$('time-studied').textContent=Math.floor(s.seconds/60)+' min';$('accuracy').textContent=s.attempts?Math.round(s.correct/s.attempts*100)+'%':'—';$('attempt-count').textContent=s.attempts?s.attempts+(s.attempts===1?' attempt':' attempts'):'No attempts yet';const next=ls.find(l=>!s.lessons[l.id]?.passed);$('today-title').textContent=next?.title||'Course complete';$('today-detail').textContent=next?next.minutes+' min · '+next.module:'Review your answers and keep practising.';$('today-go').disabled=!next;$('continue-study').textContent=next?'Continue learning →':'Review course →'}
function render(){const c=course();$('course-title').textContent=c.title;$('course-description').textContent=c.description;$('course-category').textContent=c.category||'Teacher course';const list=$('course-list');list.replaceChildren(...courses.map(c=>btn(c.title,()=>selectCourse(c.id),'course-select'+(c.id===active?' selected':''))));metrics();renderOutline()}
const calendar=mountCalendar($('calendar-fields'),stats,course,()=>budget,save,()=>{
 let library={};
 try{library=JSON.parse(localStorage.getItem(KEY)||'{}')}catch{}
 return courseWork(course(),library.custom||[],{...library.progress,[active]:stats()});
});
function renderLesson(){scope();calendar.refresh();document.dispatchEvent(new Event('studypilot:scope'));const l=current();$('lesson-module').textContent=l.module;$('lesson-title').textContent=l.title;$('lesson-duration').textContent=l.minutes+' min';$('lesson-objective').textContent=l.objective;$('lesson-body').textContent=l.body;$('lesson-example').textContent=l.example;$('ask-lesson').href='/study.html?topic='+encodeURIComponent(l.title);$('quiz-view').hidden=true;$('quiz-feedback').hidden=true;$('quiz-next-actions').hidden=true;quizAnswered=false;renderOutline()}
let attemptId;
function showQuiz(){attemptId=crypto.randomUUID();const q=current().quiz;$('quiz-view').hidden=false;$('quiz-question').textContent=q.question;$('quiz-options').replaceChildren(...q.choices.map((choice,i)=>{const label=el('label'),input=el('input');input.type='radio';input.name='answer';input.value=i;input.required=true;label.append(input,el('span',choice));return label}));
 if(current().citation&&stats().lessons[current().id]?.attempts){
  const choices=$('quiz-options');choices.append(choices.firstElementChild);
 }$('quiz-feedback').hidden=true;$('quiz-next-actions').hidden=true;$('submit-answer').disabled=false;quizAnswered=false;emotion('listening','You’ve got this.');$('quiz-view').scrollIntoView({block:'nearest',behavior:'smooth'})}
$('quiz-view').onsubmit=e=>{e.preventDefault();if(quizAnswered)return;const value=new FormData(e.currentTarget).get('answer');if(value===null)return;const l=current(),q=l.quiz,result=grade(l,Number(value)),s=stats(),p=s.lessons[l.id]||={attempts:0,passed:false,wrong:0};if(l.ungraded){
 p.selfReviews=(p.selfReviews||0)+1;
 $('quiz-feedback').hidden=false;$('quiz-feedback').textContent=q.explanation;
 quizAnswered=true;$('submit-answer').disabled=true;save();return;
}
p.attempts++;s.attempts++;
if(result.passed){p.passed=true;p.wrong=0;s.correct++}else{p.wrong++;p.passed=false}
calendar.record({id:attemptId,correct:result.passed,topic:l.title,deadline:course().deadline,selected:q.choices[Number(value)],evidence:l.citation||l.title+' · '+q.explanation});p.last=Date.now();quizAnswered=true;$('submit-answer').disabled=true;for(const input of $('quiz-options').querySelectorAll('input'))input.disabled=true;const feedback=$('quiz-feedback');feedback.hidden=false;feedback.dataset.result=result.passed?'correct':'wrong';feedback.textContent=(result.passed?'Correct. ':'Not quite. ')+q.explanation;$('quiz-next-actions').hidden=false;$('next-lesson').hidden=!result.passed;$('retry-quiz').hidden=result.passed;emotion(result.passed?'happy':'concerned',result.passed?'Nicely done!':'Let’s revisit this.');metrics();renderOutline();save()};
$('start-quiz').onclick=showQuiz;$('retry-quiz').onclick=showQuiz;$('next-lesson').onclick=()=>{const ls=lessons(),idx=ls.findIndex(l=>l.id===lessonId),next=ls[idx+1];if(next)openLesson(next.id);else{showTab('review');emotion('happy','You reached the end!')}};
function renderSchedule() {
  const { lessons: progress } = stats();
  const pending = lessons();
  const days = makeSchedule(pending, budget, progress);
  const root = $('schedule');
  root.replaceChildren();
  if (!days.length) {
    root.append(el('p', 'All lessons passed. Open Review to revisit difficult topics.', 'hint'));
    return;
  }
  for (const day of days) {
    const card = el('article', undefined, 'schedule-day');
    const heading = el('header', 'Day ' + day.number);
    heading.append(el('span', day.minutes + ' minutes'));
    card.append(heading);
    for (const lesson of day.lessons) {
      const button = btn(lesson.title, () => openLesson(lesson.id));
      const detail = [];
      if (progress[lesson.id]?.wrong) detail.push('Review');
      if (lesson.parts > 1) detail.push('Part ' + lesson.part + ' of ' + lesson.parts);
      detail.push(lesson.minutes + ' min');
      button.append(el('small', detail.join(' · ')));
      card.append(button);
    }
    root.append(card);
  }
}
function renderReview(){const root=$('review-list');root.replaceChildren();const s=stats(),weak=lessons().filter(l=>s.lessons[l.id]?.wrong);if(!weak.length){root.append(el('p','No difficult topics recorded yet. Complete a knowledge check first.','hint'));return}for(const l of weak){const p=s.lessons[l.id],card=el('article',undefined,'review-card'),text=el('div');text.append(el('strong',l.title),el('p',p.wrong+' missed attempt'+(p.wrong===1?'':'s')+' · '+(p.passed?'Now understood':'Needs review')));card.append(text,btn('Review →',()=>openLesson(l.id),'secondary'));root.append(card)}}
function renderCatalog(){const root=$('catalog-grid');root.replaceChildren();for(const [i,c] of courses.entries()){const card=el('article',undefined,'catalog-card'),color=el('div',c.title.split(' ').filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase(),'catalog-color'),content=el('div');content.append(el('span',c.category||'Teacher course','course-kicker'),el('h2',c.title),el('p',c.description),el('p',c.modules.length+' modules · '+flatten(c).length+' lessons'),btn('Open course →',()=>selectCourse(c.id),'primary'));card.append(color,content);root.append(card)}}
for(const page of ['learn','catalog','teacher']){for(const prefix of ['nav-','mobile-'])$(prefix+page).onclick=()=>showView(page)}$('side-catalog').onclick=()=>showView('catalog');for(const page of ['lesson','plan','review','syllabus'])$('tab-'+page).onclick=()=>showTab(page);syncBudget();$('daily-budget').onchange=()=>{budget=Number($('daily-budget').value);renderSchedule();save()};$('continue-study').onclick=$('today-go').onclick=()=>{const next=lessons().find(l=>!stats().lessons[l.id]?.passed);next?openLesson(next.id):showTab('review')};$('export-progress').onclick=()=>download('studypilot-progress.json',{course:course().title,seconds:stats().seconds,attempts:stats().attempts,correct:stats().correct,lessons:lessons().map(l=>({title:l.title,...stats().lessons[l.id]}))});
function syncBudget(){const value=String(budget),select=$('daily-budget');if(!Array.from(select.options).some(option=>option.value===value))select.append(new Option(value,value));select.value=value;}
$('preferences-go').onclick=()=>showTab('syllabus');$('save-progress').checked=saved;$('save-progress').onchange=()=>{if($('save-progress').checked)consent.add(active);else consent.delete(active);retention();save(true)};$('erase-progress').onclick=()=>{if(!confirm('Clear all '+consent.size+' saved courses and reset the library?'))return;try{localStorage.removeItem(KEY);revision=null;purgeThreads([...consent])}catch{return emotion('concerned','Storage blocked.')}consent.clear();saved=false;$('save-progress').checked=false;courses=structuredClone(catalog);progress={};selectCourse(catalog[0].id);emotion('idle','Local course data cleared.')};
for(const t of ['pointerdown','keydown','touchstart'])document.addEventListener(t,()=>lastTouch=Date.now(),{passive:true});
setInterval(()=>{const now=Date.now(),delta=Math.min(5,Math.max(0,(now-lastTick)/1000));lastTick=now;if(document.hidden||view!=='learn'||tab!=='lesson'||now-lastTouch>60000)return;lessonSeconds+=delta;stats().seconds+=delta;metrics();if(Math.floor(lessonSeconds)%15<5)save()},5000);
// Teacher authoring: validated, bounded, portable JSON. All fields are plain text.
function addTeacherLesson(){if($('teacher-lessons').children.length>=80)return;const id=++teacherCounter,details=el('details',undefined,'teacher-lesson');details.open=true;details.dataset.lesson=id;details.append(el('summary','Lesson '+id));const field=(key,label,type='text',max=100,placeholder='')=>{const l=el('label',label),input=el(type==='textarea'?'textarea':'input');input.name=key;input.required=true;if(type!=='textarea')input.type=type;else input.rows=3;if(type==='number'){input.min=5;input.max=120;input.value=25}else{input.maxLength=max;input.placeholder=placeholder}l.append(input);details.append(l);return input};field('module','Module name','text',100,'e.g. Foundations');field('title','Lesson title');field('minutes','Estimated minutes','number');field('objective','Learning objective','textarea',500);field('body','Lesson content','textarea',12000);field('example','Worked example','textarea',4000);field('question','Quiz question','textarea',500);for(let i=0;i<4;i++)field('choice'+i,'Answer option '+(i+1),'text',350);const label=el('label','Correct option'),select=el('select');select.name='correct';for(let i=0;i<4;i++){const o=el('option','Option '+(i+1));o.value=i;select.append(o)}label.append(select);details.append(label);field('explanation','Explanation of correct answer','textarea',800);details.append(btn('Remove lesson',()=>{if($('teacher-lessons').children.length>1)details.remove()},'quiet'));$('teacher-lessons').append(details);return details}
function teacherData(){const modules=new Map();for(const d of $('teacher-lessons').children){const v=n=>d.querySelector('[name="'+n+'"]').value.trim();const module=v('module');if(!modules.has(module))modules.set(module,[]);modules.get(module).push({title:v('title'),minutes:Number(v('minutes')),objective:v('objective'),body:v('body'),example:v('example'),quiz:{question:v('question'),choices:[0,1,2,3].map(i=>v('choice'+i)),correct:Number(v('correct')),explanation:v('explanation')}})}return validateCourse({id:'teacher-'+crypto.randomUUID(),title:$('teacher-title').value.trim(),description:$('teacher-description').value.trim(),category:'Teacher course',modules:[...modules].map(([title,lessons])=>({title,lessons}))})}
function teacherAction(kind){try{if(!$('teacher-course').reportValidity())return;const data=teacherData();if(kind==='export'){download('studypilot-course.json',data);$('teacher-status').textContent='Course file exported. Share it with your students.';return}if(courses.length>=19)throw Error('Course library is full. Export or clear existing custom courses.');courses.push(data);save();$('teacher-status').textContent='Course added to your library.';selectCourse(data.id)}catch(e){$('teacher-status').textContent=e.message}}
$('add-lesson').onclick=addTeacherLesson;addTeacherLesson();$('teacher-course').onsubmit=e=>{e.preventDefault();teacherAction('save')};$('export-course').onclick=()=>teacherAction('export');
$('import-course').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(courses.length>=19||file.size>750000)throw Error('Import limit reached (750 KB or 15 custom courses).');const data=validateCourse(JSON.parse(await file.text()));const c={...data,sources:[],id:'teacher-'+crypto.randomUUID(),category:'Teacher course'};courses.push(c);save();$('import-status').textContent='Imported '+c.title;selectCourse(c.id)}catch(err){$('import-status').textContent=err.message}finally{e.target.value=''}};
// Optional AI suggestions: same fixed, consent-gated inference route. The draft never changes a course.
$('plan-source').onchange=()=>$('plan-token-label').hidden=$('plan-source').value!=='cloud';$('prepare-plan').onclick=()=>{$('plan-prompt').value='Suggest a concise study plan for '+course().title+' with '+budget+' minutes each day. Goal: '+($('plan-goal').value.trim()||'understand the fundamentals')+'. Include practice and review. Avoid invented sources. Review only.';};
$('ai-plan').onclick=async()=>{const prompt=$('plan-prompt').value.trim();if(!prompt){$('plan-status').textContent='Prepare and review the exact prompt first.';return}const result=$('ai-plan-result'),source=$('plan-source').value;let output='';$('ai-plan').disabled=true;$('plan-status').textContent='Requesting suggestions…';result.hidden=false;result.textContent='';emotion('thinking','Planning a route.');try{const response=await fetch('/api/chat',{method:'POST',signal:AbortSignal.timeout(115000),headers:{'Content-Type':'application/json',...(source==='cloud'?{'x-study-token':$('plan-token').value}:{})},body:JSON.stringify({confirm:true,message:prompt,source,tier:'1.7b'})});if(!response.ok||!response.body)throw Error('Model unavailable or access token invalid. Your local plan still works.');const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
 let buffer='',completed=false;
 try{
  while(true){
   const {value,done}=await reader.read();
   if(done)break;
   buffer+=decoder.decode(value,{stream:true});
   if(buffer.length>128000)throw Error();
   let n;
   while((n=buffer.indexOf('\n'))>=0){
    const line=buffer.slice(0,n).trim();
    buffer=buffer.slice(n+1);
    if(!line||line.startsWith(':'))continue;
    if(!line.startsWith('data:')||completed)throw Error();
    const event=JSON.parse(line.slice(5));
    if(event.event==='text'&&typeof event.text==='string')output+=event.text;
    else if(event.event==='done'&&event.finish==='stop')completed=true;
    else if(!['accepted','loading'].includes(event.event))throw Error();
    if(output.length>4096)throw Error();
   }
  }
  if(!completed||!output.trim()||(buffer+decoder.decode()).trim())throw Error();
 }finally{reader.cancel().catch(()=>{})}
 result.textContent=output;
 $('plan-status').textContent='AI draft only. Verify before using it.';emotion('happy','Here’s a suggested approach.')}catch{result.textContent='';result.hidden=true;$('plan-status').textContent='No complete suggestion received. Check your connection and access, then retry.';emotion('concerned','Your local plan is still ready.')}finally{$('ai-plan').disabled=false;$('plan-token').value=''}};
// Cloud models receive only a published starter-course outline; personalize completely on-device.
function routerPayload(){return {confirm:true,courseId:active}}
function routerPreview(){const published=catalog.find(c=>c.id===active);return published?JSON.stringify({subject:published.title,topics:flatten(published).map(({id,title,minutes})=>({id,title,minutes}))},null,2):''}
$('router-prepare').onclick=()=>{const preview=routerPreview();$('router-payload').value=preview;$('router-status').textContent=preview?'Review the exact public outline before sending.':'Custom courses stay local.';$('router-result').hidden=true};
$('router-send').onclick=async()=>{const data=routerPayload(),preview=routerPreview(),status=$('router-status'),result=$('router-result'),access=$('router-access');if(!preview||$('router-payload').value!==preview){status.textContent='Prepare and review the current request first.';return}if(!access.value){status.textContent='Enter the planner access code.';return}
 $('router-send').disabled=true;result.hidden=true;status.textContent='Requesting a draft…';emotion('thinking','Planning a route.');
 try{const response=await fetch('/api/planner',{method:'POST',headers:{'Content-Type':'application/json','x-planner-access':access.value},body:JSON.stringify(data)});const payload=await response.json();if(!response.ok)throw Error(payload.error||'Planner unavailable.');const draft=payload.draft,byId=new Map(lessons().map(t=>[t.id,t]));if(!Array.isArray(draft?.order)||draft.order.length!==byId.size||new Set(draft.order).size!==byId.size||draft.order.some(id=>!byId.has(id))||typeof draft.advice!=='string')throw Error('Invalid plan received.');if(data.courseId!==active||preview!==routerPreview())throw Error('Course changed. Prepare a new request.');
 const remaining=draft.order.map(id=>byId.get(id)).filter(t=>!stats().lessons[t.id]?.passed);
 const days=makeSchedule(remaining,budget,stats().lessons);result.textContent=(days.length?days.map(day=>'Day '+day.number+' — '+day.minutes+' min'+(day.minutes>budget?' (long lesson; split across sessions)':'')+'\n'+day.lessons.map(t=>'• '+t.title+' ('+t.minutes+' min)'+(stats().lessons[t.id]?.wrong?' · revisit':'')).join('\n')).join('\n\n'):'All lessons passed.')+'\n\n'+draft.advice;result.hidden=false;status.textContent='Suggested draft: '+(payload.model||'cloud model')+'. Personalized locally; your saved plan is unchanged.';emotion('happy','Here’s a suggested approach.');
 }catch(e){status.textContent=e.message||'Cloud planning unavailable. Your local plan still works.';emotion('concerned','Your local plan is still ready.')}finally{access.value='';$('router-send').disabled=false}};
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
  if(courses.length>=19||courses.some(c=>c.id===planned.id))throw Error('Library full or course already open.');
  planned.sources=structuredClone(plan.sources);
  courses.push(planned);
  budget=plan.budget;syncBudget();
  selectCourse(planned.id);
  if(plan.remember){consent.add(active);retention()}
  plan.accepted=!plan.remember||save(true);
  if(plan.accepted){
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
  document.dispatchEvent(new CustomEvent('studypilot:lesson-context',{detail:{title:lesson.title,body:`${lesson.objective}\n${lesson.body}`}}));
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

$('export-active').onclick=()=>download('studypilot-course.json',course());
$('return-lesson').onclick=()=>{mobilePane('lesson');$('ask-lesson').focus()};
