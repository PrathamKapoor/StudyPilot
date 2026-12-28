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
function dueAt(deadline){
 if(!deadline)return null;
 const [date,time,...extra]=deadline.split('T');
 validDay(date);
 if(extra.length)throw Error('Enter a valid local deadline.');
 const end=time===undefined?1440:minute(time);
 // Use a wall-clock minute index so end of day and next midnight compare equally.
 return {date,end,order:Date.parse(date+'T00:00:00Z')/60000+end};
}
function beforeDeadline(date,end,due){
 return !due||date<due.date||(date===due.date&&end<=due.end);
}

const byDeadline=(a,b)=>(a.due?.order??Infinity)-(b.due?.order??Infinity)
 ||Number(!!b.task.review)-Number(!!a.task.review);

function prepare({windows,busy,cap,tasks,pinned=[]},now,{allowExpired=false,pendingId}={}){
 if(!Number.isInteger(cap)||cap<1||cap>1440)throw Error('Invalid daily limit.');
 if(windows.length>366||busy.length>2000||tasks.length>500||pinned.length>2000)throw Error('Split large calendars before planning.');
 const today=localDate(now),slots=new Map();
 const firstMinute=now.getHours()*60+now.getMinutes()+Number(!!(now.getSeconds()||now.getMilliseconds()));
 const work=tasks.map(task=>{
  if(!Number.isInteger(task.minutes)||task.minutes<=0)throw Error('Enter positive whole minutes.');
  const due=dueAt(task.deadline);
  if(!allowExpired&&!beforeDeadline(today,firstMinute,due))throw Error('Target is in the past.');
  return {task,due};
 });
 const dueById=new Map(work.map(({task,due})=>[task.id,due]));
 if(dueById.size!==work.length)throw Error('Each task needs a distinct identity. Review duplicate work before planning.');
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
 for(const {id,label,date,start,end,reservation} of pinned){
  if(!dueById.has(id)&&id!==pendingId&&reservation!==true)continue;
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
 work.sort(byDeadline);
 for(const item of work){
  const {task}=item;
  const credit=pinnedPerTask.get(task.id)||0;
  item.requested=Math.max(0,task.minutes-credit);
  if(credit)pinnedPerTask.set(task.id,Math.max(0,credit-task.minutes));
 }
 return {work,free,fixed,today,firstMinute};
}

function place(work,free,fixed){
 const blocks=[],missing=[];
 let cursor=0;
 for(const {task,due,requested,granted=requested} of work){
  let left=granted;
  while(left&&cursor<free.length&&beforeDeadline(free[cursor].date,free[cursor].m+1,due)){
   const {date,m}=free[cursor++],last=blocks.at(-1);
   if(last?.id===task.id&&last.date===date&&last.end===m)last.end++;
   else blocks.push({id:task.id,label:task.label,date,start:m,end:m+1});
   left--;
  }
  const short=requested-granted+left;
  if(short)missing.push({id:task.id,label:task.label,minutes:short});
 }
 blocks.push(...fixed);
 blocks.sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start);
 return {blocks,missing,remaining:free.length-cursor};
}

export function allocate(plan,now=new Date()){
 const {work,free,fixed}=prepare(plan,now);
 return place(work,free,fixed);
}

export function localDeadline(value){
 const match=/^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2})(Z|[+-]\d{2}:\d{2})?)?$/.exec(value);
 if(!match)throw Error('Choose a local deadline or supply an explicit UTC offset.');
 const [,date,time,zone]=match;
 validDay(date);
 if(time)minute(time);
 if(!zone)return value;
 const instant=new Date(value);
 if(!Number.isFinite(+instant))throw Error('Enter a valid deadline and UTC offset.');
 return localDate(instant)+'T'+clock(instant.getHours()*60+instant.getMinutes());
}

export function planBeforeDeadline(tasks,cap,{deadline,windows,busy=[],now=new Date()}){
 const target=localDeadline(deadline);
 const due=dueAt(target);
 const today=localDate(now);
 const currentMinute=now.getHours()*60+now.getMinutes()+Number(Boolean(now.getSeconds()||now.getMilliseconds()));
 const expired=!beforeDeadline(today,currentMinute+1,due);
 const requiredMinutes=tasks.reduce((sum,task)=>sum+task.minutes,0);
 let horizonLimited=false;
 const assumedWindows=windows===undefined;
 if(assumedWindows){
  windows=[];
  const cursor=validDay(today);
  while(localDate(cursor)<=due.date&&windows.length<366){
   windows.push({date:localDate(cursor),start:0,end:1440});
   cursor.setDate(cursor.getDate()+1);
  }
  horizonLimited=localDate(cursor)<=due.date;
 }
 const eligible=expired?[]:windows.filter(window=>window.date>=today&&window.date<=due.date)
  .map(window=>({...window,end:window.date===due.date?Math.min(window.end,due.end):window.end}))
  .filter(window=>window.start<window.end);
 // Every task in this preview shares the same horizon, so no work can spill into a later day.
 const result=allocate({windows:eligible,busy,cap,tasks},now);
 const plannedMinutes=result.blocks.reduce((sum,block)=>sum+block.end-block.start,0);
 return {target,expired,assumedWindows,horizonLimited,requiredMinutes,plannedMinutes,
  availableMinutes:plannedMinutes+result.remaining,shortfallMinutes:requiredMinutes-plannedMinutes,...result};
}

export function coursePlanSummary(plan){
 const target=plan.target.replace('T',' ');
 const duration=`${plan.requiredMinutes} min required · ${plan.availableMinutes} min available · ${plan.plannedMinutes} min planned · ${plan.shortfallMinutes} min short`;
 if(plan.expired)return `Target ${target} has passed. ${duration}. Choose a new target to plan remaining work.`;
 const assumption=plan.assumedWindows?' Estimated from your daily study limit. Add study windows to check real availability.':'';
 const horizon=plan.horizonLimited?' Only the first 366 days are included in this estimate.':'';
 return `Before ${target} · ${duration}.${assumption}${horizon}`;
}

const topicKey=topic=>String(topic??'').trim().replace(/\s+/g,' ').toLowerCase();

export function propose(plan,attempt,now=new Date()){
 if(attempt.correct||plan.tasks.some(t=>t.id===attempt.id))return null;
 // Saved deadlines can expire between proposals, leaving no eligible minutes for that work.
 const {work,free,fixed,today,firstMinute}=prepare(plan,now,{allowExpired:true,pendingId:attempt.id});
 const misses=attempt.misses||1;
 const desired=plan.reviewPolicy?.minutes??Math.min(30,15+5*Math.max(0,misses-1));
 if(!Number.isInteger(desired)||desired<1||desired>60)throw Error('Review duration must be 1 to 60 whole minutes.');
 const due=dueAt(attempt.deadline);
 if(!beforeDeadline(today,firstMinute,due))throw Error('Target is in the past.');
 const order=deadline=>deadline?.order??Infinity;
 const cutoffs=new Map([...work.map(item=>item.due),due,null].map(deadline=>[order(deadline),deadline]));
 const slack=[],index=new Map();
 let cursor=0;
 for(const [key,deadline] of [...cutoffs].sort(([a],[b])=>a-b)){
  while(cursor<free.length&&beforeDeadline(free[cursor].date,free[cursor].m+1,deadline))cursor++;
  index.set(key,slack.length);
  slack.push(cursor);
 }
 const limit=index.get(order(due));
 const cutoff=slack[limit];
 // A minute reserved at a deadline uses one minute of capacity at every later cutoff.
 // Reserve hard deadlines first, then existing work in allocator order, then the proposal.
 const hard=item=>!!item.due&&!item.task.review;
 const priority=[...work].sort((a,b)=>Number(hard(b))-Number(hard(a)));
 for(const item of priority){
  const start=index.get(order(item.due));
  item.granted=Math.min(item.requested,...slack.slice(start));
  for(let i=start;i<slack.length;i++)slack[i]-=item.granted;
 }

 const topic=topicKey(attempt.topic);
 const matching=work.filter(({task})=>task.review&&topic&&
  topicKey(task.topic??String(task.label??'').trim().replace(/^Review\s+/i,''))===topic);
 const sameIds=new Set(matching.map(({task})=>task.id));
 const coverageEnd=block=>due&&block.date===due.date?Math.min(block.end,due.end):block.end;
 const covers=block=>sameIds.has(block.id)&&(!due||block.date<=due.date)&&coverageEnd(block)>block.start;
 const coveredBy=result=>result.blocks.filter(covers).reduce((total,block)=>total+coverageEnd(block)-block.start,0);
 let tasks=plan.tasks;
 let result=place(work,free,fixed);
 let covered=coveredBy(result);
 // Reuse a later review if its full duration can move up without losing any reserved work.
 for(const item of matching){
  if(covered>=desired)break;
  const previous=index.get(order(item.due));
  if(previous<=limit||!item.granted||item.granted!==item.requested||
    item.granted>Math.min(...slack.slice(limit,previous))||
    fixed.some(block=>block.id===item.task.id&&!beforeDeadline(block.date,block.end,due)))continue;
  for(let i=limit;i<previous;i++)slack[i]-=item.granted;
  const updated={...item.task,deadline:attempt.deadline};
  tasks=tasks.map(task=>task===item.task?updated:task);
  item.task=updated;
  item.due=due;
  work.sort(byDeadline);
  result=place(work,free,fixed);
  covered=coveredBy(result);
 }

 const pins=fixed.filter(block=>block.id===attempt.id);
 const usablePins=pins.every(block=>beforeDeadline(block.date,block.end,due));
 const credit=usablePins?pins.reduce((sum,block)=>sum+block.end-block.start,0):0;
 const needed=Math.max(0,desired-covered);
 let movable=Math.min(Math.max(0,needed-credit),...slack.slice(limit));
 const fixedBlocks=new Set(fixed);
 const lastCovered=result.blocks.findLast(block=>covers(block)&&!fixedBlocks.has(block));
 // Extra review must add coverage. Keep already covered minutes ahead of the new slots.
 while(movable&&lastCovered){
  const {date,m}=free[cutoff-movable];
  if(date>lastCovered.date||(date===lastCovered.date&&m>=coverageEnd(lastCovered)))break;
  movable--;
 }
 const minutes=usablePins?Math.min(needed,credit+movable):0;
 if(minutes){
  if(tasks.length===500)throw Error('Split large calendars before planning.');
  const task={id:attempt.id,label:'Review '+attempt.topic,topic:attempt.topic,review:true,minutes,deadline:attempt.deadline};
  const item={task,due,requested:movable};
  tasks=[task,...tasks];
  const used=free.length-result.remaining;
  if(!due&&result.remaining>needed){
   result=place([item,...work].sort(byDeadline),free,fixed);
  }else if(!movable||used+movable<=cutoff){
   result=place([...work,item],free,fixed);
  }else{
   // Take the latest eligible slots so earlier commitments retain as many of their times as possible.
   const start=cutoff-movable;
   const review=place([item],free.slice(start,cutoff),[]);
   result=place(work,[...free.slice(0,start),...free.slice(cutoff)],[...fixed,...review.blocks]);
  }
 }
 const reason=(minutes?minutes+' min prerequisite review added':covered>=desired?
  'Existing review covers this attempt':'No capacity for additional review before the deadline')+
  ' · '+misses+' missed'+(minutes&&minutes<needed?' · '+(needed-minutes)+' min could not fit':'');
 return {...plan,tasks,reason,result};
}
export function describe(result){
 return [...result.blocks.map(b=>b.date+' '+clock(b.start)+'–'+clock(b.end)+' · '+b.label),
 ...result.missing.map(b=>b.label+' · '+b.minutes+' min short'),result.remaining+' min free'].join('\n');
}
