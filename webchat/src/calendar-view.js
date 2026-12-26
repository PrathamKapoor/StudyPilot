import {allocate,availability,describe,localDate,meetings,propose} from './semester.js';

export function mountCalendar(root,getState,course,budget,save){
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
 function show(){
  const {calendar}=getState();
  [windows.value,commitments.value,work.value]=calendar?.input||['','',''];
  $('calendar-status').textContent=calendar?describe(calendar.result):'Set your available time and daily limit to schedule a review.';
 }
 action('Commit timetable',()=>{
  const state=getState();
  const tasks=work.value.trim().split('\n').filter(Boolean).map((line,i)=>{
   const [label,n,deadline,...extra]=line.split(',').map(v=>v.trim());
   if(!label||extra.length)throw Error('Check the movable work format.');
   return {label,id:'work-'+i,minutes:Number(n),deadline};
  });
  const plan={input:[windows.value,commitments.value,work.value],windows:availability(windows.value),
   busy:[...meetings(course().sources||[]),...availability(commitments.value)],cap:budget(),tasks};
  if(!plan.windows.length||plan.windows.some(w=>w.date<localDate()))throw Error('Enter a current or future study window.');
  plan.result=allocate(plan);
  if(state.calendar&&!confirm('Replace the committed timetable?\n'+describe(plan.result)))return;
  state.calendar=plan;delete state.change;save();show();renderChange();
 });
 function renderChange(){
  const state=getState(),change=state.change,box=$('plan-change');
  box.replaceChildren();
  if(!change)return;
  const {before,after,attempt}=change;
  const detail=document.createElement('p');
  detail.textContent=(change.applied?'Applied':'Proposed')+' · 15 min prerequisite review after a missed check\n'+attempt.evidence+
   '\nPrevious\n'+describe(before.result)+'\nWith review\n'+describe(after.result);
  box.append(detail);
  function set(applied){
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
  if(state.calendar.cap!==budget()){$('plan-change').textContent='Daily limit changed. Recommit your timetable to update available time.';return}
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
