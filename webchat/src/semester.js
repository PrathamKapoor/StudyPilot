export const localDate=(now=new Date())=>new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
export function validDay(day){
 const date=new Date(day+'T12:00:00');
 if(!/^\d{4}-\d\d-\d\d$/.test(day)||!Number.isFinite(+date)||localDate(date)!==day)throw Error('Enter a valid local date.');
 return date;
}
function minute(value){
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))throw Error('Use 24-hour times such as 18:30.');
 return Number(value.slice(0,2))*60+Number(value.slice(3));
}
export const clock=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
function interval(start,end){
 const a=minute(start),b=minute(end);
 if(a>=b)throw Error('End must follow start on the same day.');
 return {start:a,end:b};
}
export {importedMeetings as meetings} from './timetable.js';
export function availability(text){
 return text.trim().split(/\n/).filter(Boolean).map(line=>{
  const [date,start,end,...rest]=line.trim().split(/[\s]+/);
  validDay(date);
  if(rest.length)throw Error('One date and two times per line.');
  return {date,...interval(start,end)};
 });
}
function dueAt(deadline,today,firstMinute){
 if(!deadline)return null;
 const [date,time,...extra]=deadline.split('T');
 validDay(date);
 if(extra.length)throw Error('Enter a valid local deadline.');
 const end=time===undefined?1440:minute(time);
 if(date<today||(date===today&&end<firstMinute))throw Error('Target is in the past.');
 // Use a wall-clock minute index so end of day and next midnight compare equally.
 return {date,end,order:Date.parse(date+'T00:00:00Z')/60000+end};
}
function beforeDeadline(date,end,due){
 return !due||date<due.date||(date===due.date&&end<=due.end);
}

export function allocate({windows,busy,cap,tasks,pinned=[]},now=new Date()){
 if(!Number.isInteger(cap)||cap<1||cap>1440)throw Error('Invalid daily limit.');
 if(windows.length>366||busy.length>2000||tasks.length>500||pinned.length>2000)throw Error('Split large calendars before planning.');
 const today=localDate(now),slots=new Map();
 const firstMinute=now.getHours()*60+now.getMinutes()+Number(!!(now.getSeconds()||now.getMilliseconds()));
 const work=tasks.map(task=>{
  if(!Number.isInteger(task.minutes)||task.minutes<=0)throw Error('Enter positive whole minutes.');
  return {task,due:dueAt(task.deadline,today,firstMinute)};
 });
 const dueById=new Map(work.map(({task,due})=>[task.id,due]));
 for(const {date,start,end} of windows){
  const day=validDay(date).getDay();
  if(date<today)continue;
  if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end>1440||start>=end)throw Error('Invalid study window.');
  if(!slots.has(date))slots.set(date,new Set());
  const conflicts=busy.filter(b=>b.date?b.date===date:b.day===day);
  for(let m=date===today?Math.max(start,firstMinute):start;m<end;m++){
   if(!conflicts.some(b=>b.start<=m&&m<b.end))slots.get(date).add(m);
  }
 }
 const pinnedPerDay=new Map(),pinnedPerTask=new Map(),fixed=[];
 for(const {id,label,date,start,end} of pinned){
  const available=slots.get(date);
  if(!available||!Number.isInteger(start)||!Number.isInteger(end)||start<0||end>1440||start>=end){
   throw Error('Pin work inside an available study window.');
  }
  if(!beforeDeadline(date,end,dueById.get(id)))throw Error('Pinned work follows its deadline.');
  const duration=end-start,used=(pinnedPerDay.get(date)||0)+duration;
  if(used>cap)throw Error('Pinned work exceeds the daily limit.');
  for(let m=start;m<end;m++){
   if(!available.delete(m))throw Error('Pinned work overlaps unavailable time.');
  }
  pinnedPerDay.set(date,used);
  pinnedPerTask.set(id,(pinnedPerTask.get(id)||0)+duration);
  fixed.push({id,label,date,start,end});
 }
 // Earlier free minutes can serve every deadline a later minute could serve.
 const free=[...slots.keys()].sort().flatMap(date=>[...slots.get(date)].sort((a,b)=>a-b)
  .slice(0,cap-(pinnedPerDay.get(date)||0)).map(m=>({date,m})));
 const blocks=[],missing=[];
 let cursor=0;
 work.sort((a,b)=>(a.due?.order??Infinity)-(b.due?.order??Infinity)
  ||Number(!!b.task.review)-Number(!!a.task.review));
 for(const {task,due} of work){
  const credit=pinnedPerTask.get(task.id)||0;
  let left=Math.max(0,task.minutes-credit);
  if(credit)pinnedPerTask.set(task.id,Math.max(0,credit-task.minutes));
  while(left&&cursor<free.length&&beforeDeadline(free[cursor].date,free[cursor].m+1,due)){
   const {date,m}=free[cursor++],last=blocks.at(-1);
   if(last?.id===task.id&&last.date===date&&last.end===m)last.end++;
   else blocks.push({id:task.id,label:task.label,date,start:m,end:m+1});
   left--;
  }
  if(left)missing.push({id:task.id,label:task.label,minutes:left});
 }
 blocks.push(...fixed);
 blocks.sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start);
 return {blocks,missing,remaining:free.length-cursor};
}
export function propose(plan,attempt,now=new Date()){
 if(attempt.correct||plan.tasks.some(t=>t.id===attempt.id))return null;
 const capacity=allocate(plan,now).remaining;
 const need=Math.min(30,15+5*Math.max(0,(attempt.misses||1)-1));
 const minutes=plan.reviewPolicy?.minutes??Math.min(need,Math.max(5,capacity));
 if(!Number.isInteger(minutes)||minutes<1||minutes>60)throw Error('Review duration must be 1 to 60 whole minutes.');
 const tasks=[{id:attempt.id,label:'Review '+attempt.topic,review:true,minutes,deadline:attempt.deadline},...plan.tasks];
 return {...plan,tasks,reason:minutes+' min prerequisite review · '+(attempt.misses||1)+' missed · '+capacity+' min free before revision',result:allocate({...plan,tasks},now)};
}
export function describe(result){
 return [...result.blocks.map(b=>b.date+' '+clock(b.start)+'–'+clock(b.end)+' · '+b.label),
 ...result.missing.map(b=>b.label+' · '+b.minutes+' min short'),result.remaining+' min free'].join('\n');
}
