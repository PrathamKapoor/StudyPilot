import {allocate,availability,describe,localDate,clock,propose} from './semester.js';

export function addsElapsedBlock(proposed, previous, now = new Date()) {
 const today = localDate(now);
 const minute = now.getHours()*60 + now.getMinutes() + Number(Boolean(now.getSeconds() || now.getMilliseconds()));
 const signature = ({id,date,start,end}) => JSON.stringify([id,date,start,end]);
 const kept = new Set(previous.map(signature));
 return proposed.some(block => !kept.has(signature(block)) &&
  (block.date < today || block.date === today && block.start < minute));
}

export function mountCalendar(root,getState,course,budget,save,collect,onUpdate=()=>{}){
 const $=id=>document.getElementById(id);
 const field=(label,example)=>{
  const node=document.createElement('label'),input=document.createElement('textarea');
  input.rows=3;input.placeholder=example;
  node.append(label,input);root.append(node);return input;
 };
 const windows=field('Study windows · local date, start, end','YYYY-MM-DD 18:00 19:00');
 const commitments=field('Busy times · classes in attached timetable CSV are automatic','YYYY-MM-DD 14:00 17:00');
 const work=field('Movable work · subject, minutes, optional deadline','Practice, 30, YYYY-MM-DD');
 const action=(text,fn,target=root)=>{
  const b=document.createElement('button');b.className='secondary';b.type='button';b.textContent=text;
  b.onclick=()=>{try{fn()}catch(e){$('calendar-status').textContent=e.message}};
  target.append(b);
 };
 const editor=document.createElement('section');
 editor.className='time-editor';
 root.prepend(editor);
 let rows=[];
 function input(parent,label,type,value){
  const wrapper=document.createElement('label'),control=document.createElement('input');
  control.type=type;control.value=value??'';wrapper.append(label,control);parent.append(wrapper);return control;
 }
 function taskRow(task){
  const row=document.createElement('fieldset');
  const title=document.createElement('legend');title.textContent=task.label||'New study block';row.append(title);
  const label=input(row,'Task','text',task.label);
  const duration=input(row,'Minutes','number',task.minutes);
  duration.min='1';duration.max='1440';
  const [date,time]=(task.deadline||'').split('T');
  const day=input(row,'Due date','date',date);
  const end=input(row,'Due time','time',time);
  action('Remove task',()=>{
   const next=row.nextElementSibling?.querySelector('input')||row.previousElementSibling?.querySelector('input');
   row.remove();
   (next||editor.querySelector(':scope > button'))?.focus();
   $('calendar-status').textContent='Task removed.';
  },row);
  editor.append(row);
  rows.push(()=>{
   if(!row.isConnected)return null;
   if(!duration.value||!duration.checkValidity()){
    duration.focus();throw Error('Enter 1 to 1440 whole minutes for each task.');
   }
   if(end.value&&!day.value){day.focus();throw Error('Choose a due date before adding a due time.')}
   return {id:task.id,label:label.value.trim(),minutes:Number(duration.value),deadline:day.value+(end.value?'T'+end.value:'')};
  });
 }
 function show(){
  const {calendar}=getState();
  const data=collect();
  editor.replaceChildren();rows=[];
  for(const text of [...data.notes,...data.warnings,...data.busy.map(b=>'Busy · '+(b.subject||'Other course')+' · '+(b.date||['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][b.day])+' '+clock(b.start)+'–'+clock(b.end))]){
   const p=document.createElement('p');p.textContent=text;editor.append(p);
  }
  const slot=document.createElement('fieldset');
  const title=document.createElement('legend');title.textContent='Add available time';slot.append(title);
  const date=input(slot,'Study date','date',localDate()),start=input(slot,'Start','time','18:00'),end=input(slot,'End','time','19:00');
  action('Add window',()=>{
   const line=[date.value,start.value,end.value].join(' ');availability(line);
   windows.value=[windows.value,line].filter(Boolean).join('\n');
   $('calendar-status').textContent='Study window added: '+line;
   start.focus();
  },slot);
  editor.append(slot);
  action('Add task',()=>{
   taskRow({id:crypto.randomUUID(),minutes:20});
   const fields=editor.querySelectorAll('fieldset');
   fields[fields.length-1]?.querySelector('input')?.focus();
   $('calendar-status').textContent='Task added. Enter a name and duration.';
  },editor);
  const previous=calendar?.editable||[];
  for(const t of data.tasks){
   const prior=previous.find(e=>e.id===t.id);
   taskRow(prior?{...prior,deadline:prior.deadline&&new Date(prior.deadline+(prior.deadline.length===10?'T23:59:59':''))<new Date()?t.deadline:prior.deadline}:t);
  }
  for(const t of previous.filter(t=>!t.id.startsWith('course-')))taskRow(t);
  [windows.value,commitments.value,work.value]=calendar?.input||getState().pendingWindows||['','',''];
  $('calendar-status').textContent=getState().calendarInvalidated?'Your previous timetable is no longer current. Review and recommit it.'+(calendar?'\nPrevious\n'+describe(calendar.result):' Your study windows are retained.'):calendar?describe(calendar.result):'Set your available time and daily limit to schedule a review.';
  onUpdate();
 }
 action('Commit timetable',()=>{
  const state=getState();
  const tasks=work.value.trim().split('\n').filter(Boolean).map((line,i)=>{
   const [label,n,deadline,...extra]=line.split(',').map(v=>v.trim());
   if(!label||extra.length)throw Error('Check the movable work format.');
   return {label,id:'work-'+i,minutes:Number(n),deadline};
  });
  const data=collect(),editable=rows.map(read=>read()).filter(Boolean);
  if(editable.some(t=>!t.label))throw Error('Name each task.');
  if(data.warnings.length)throw Error(data.warnings.join('. ')+'. Fix or remove the timetable before committing.');
  tasks.push(...editable);
  const plan={editable,dependencies:data.dependencies,target:data.target,input:[windows.value,commitments.value,work.value],windows:availability(windows.value),
   busy:[...data.busy,...availability(commitments.value)],cap:budget(),tasks};
  if(!plan.windows.length||plan.windows.some(w=>w.date<localDate()))throw Error('Enter a current or future study window.');
  plan.result=allocate(plan);
  if(state.calendar&&!confirm('Replace the committed timetable?\nPrevious\n'+describe(state.calendar.result)+'\nProposed\n'+describe(plan.result)))return;
  state.calendar=plan;delete state.calendarInvalidated;delete state.change;save();show();renderChange();
  const missed=state.attemptLog?.at(-1);
  if(missed&&!missed.correct&&missed.evidence!=='Source removed'){
   const attempt={...missed,deadline:data.target};
   const after=propose(plan,attempt);
   if(after){state.change={attempt,before:plan,after,applied:false};save();renderChange()}
  }
 });
 function renderChange(){
  const state=getState(),change=state.change,box=$('plan-change');
  box.replaceChildren();
  if(!change)return;
  const {before,after,attempt}=change;
  const detail=document.createElement('p');
  detail.textContent=(change.applied?'Applied':'Proposed')+ ' · '+(after.reason||'Prerequisite review')+'\n'+attempt.evidence+
   '\nPrevious\n'+describe(before.result)+'\nWith review\n'+describe(after.result);
  box.append(detail);
  function set(applied){
   if(state.calendarInvalidated){$('calendar-status').textContent='Your timetable is stale. Review and recommit it before changing a revision.';return}
   if(applied&&after.cap!==budget()){
    $('calendar-status').textContent='Daily limit changed. Recommit your timetable before applying a review.';
    return;
   }
   if(applied && addsElapsedBlock(after.result.blocks,before.result.blocks)){
    $('calendar-status').textContent='A proposed study time has passed. Recommit your timetable for an updated review.';
    return;
   }
   state.calendar=applied?after:before;change.applied=applied;save();show();renderChange();
  }
  if(change.declined){box.replaceChildren();action('Reconsider timetable change',()=>{delete change.declined;save();renderChange()},box);return}
  if(change.applied)action('Undo',()=>set(false),box);
  else{
   action('Apply',()=>set(true),box);
   action('Decline',()=>{change.declined=true;save();renderChange()},box);
  }
 }
 function record(attempt){
  const state=getState();
  state.attemptLog??=[];
  if(state.attemptLog.some(a=>a.id===attempt.id))return;
  state.attemptLog.push(attempt);
  if(attempt.correct){
   if(state.change&&!state.change.applied&&state.change.attempt.topic===attempt.topic){delete state.change;renderChange()}
   return;
  }
  if(!state.calendar){$('plan-change').textContent='Open Study plan and commit your available windows before the next check.';return}
  if(state.calendarInvalidated){$('plan-change').textContent='Your timetable is stale. Review and recommit it before rescheduling.';return}
  if(state.calendar.cap!==budget()){$('plan-change').textContent='Daily limit changed. Recommit your timetable to update available time.';return}
  attempt.deadline=state.calendar.target||attempt.deadline;
  const previousPass=state.attemptLog.findLastIndex(a=>a.topic===attempt.topic&&a.correct);
  attempt.misses=state.attemptLog.slice(previousPass+1).filter(a=>!a.correct&&a.topic===attempt.topic).length;
  let next;
  try{next=propose(state.calendar,attempt)}
  catch(error){
   $('plan-change').textContent='Attempt recorded. Check your timetable before rescheduling. '+error.message;
   return;
  }
  if(next)state.change={attempt,before:state.calendar,after:next,applied:false};
  renderChange();
 }
 return {record,refresh(){show();renderChange()}};
}
