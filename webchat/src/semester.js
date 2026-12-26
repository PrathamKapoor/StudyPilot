const days=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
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
export function meetings(sources){
 const unique=new Map();
 for(const {text} of sources){
  const [head,...lines]=text.trim().split(/\r?\n/);
  const keys=head.toLowerCase().split(',').map(k=>k.trim());
  if(!['subject','day','start','end'].every(k=>keys.includes(k)))continue;
  for(const line of lines.filter(Boolean)){
   const fields=line.split(',').map(f=>f.trim()),get=k=>fields[keys.indexOf(k)];
   const day=days.findIndex(x=>x.toLowerCase()===get('day')?.toLowerCase());
   if(day<0||!get('subject'))throw Error('Check timetable row: '+line);
   const row={subject:get('code')||get('subject'),day,...interval(get('start'),get('end'))};
   unique.set(JSON.stringify(row),row);
  }
 }
 return [...unique.values()];
}
export function availability(text){
 return text.trim().split(/\n/).filter(Boolean).map(line=>{
  const [date,start,end,...rest]=line.trim().split(/[\s]+/);
  validDay(date);
  if(rest.length)throw Error('One date and two times per line.');
  return {date,...interval(start,end)};
 });
}
export function allocate({windows,busy,cap,tasks},now=new Date()){
 if(!Number.isInteger(cap)||cap<1||cap>1440)throw Error('Invalid daily limit.');
 if(windows.length>366||busy.length>2000||tasks.length>500)throw Error('Split large calendars before planning.');
 const today=localDate(now),slots=new Map();
 for(const {date,start,end} of windows){
  const day=validDay(date).getDay();
  if(date<today)continue;
  if(!slots.has(date))slots.set(date,new Set());
  for(let m=start;m<end;m++){
   if(date===today&&m<now.getHours()*60+now.getMinutes()+Number(!!(now.getSeconds()||now.getMilliseconds())))continue;
   if(!busy.some(b=>(b.date?b.date===date:b.day===day)&&b.start<=m&&m<b.end))slots.get(date).add(m);
  }
 }
 const free=[...slots.keys()].sort().flatMap(date=>[...slots.get(date)].sort((a,b)=>a-b).slice(0,cap).map(m=>({date,m})));
 const blocks=[],missing=[];
 let cursor=0;
 for(const task of [...tasks].sort((a,b)=>Number(!!b.review)-Number(!!a.review)||(a.deadline||'9999').localeCompare(b.deadline||'9999'))){
  if(task.deadline&&localDate(validDay(task.deadline))<today)throw Error('Target is in the past.');
  if(!Number.isInteger(task.minutes)||task.minutes<=0)throw Error('Enter positive whole minutes.');
  let left=task.minutes;
  while(left&&cursor<free.length&&(!task.deadline||free[cursor].date<=task.deadline)){
   const {date,m}=free[cursor++],last=blocks.at(-1);
   if(last?.id===task.id&&last.date===date&&last.end===m)last.end++;
   else blocks.push({id:task.id,label:task.label,date,start:m,end:m+1});
   left--;
  }
  if(left)missing.push({id:task.id,label:task.label,minutes:left});
 }
 return {blocks,missing,remaining:free.length-cursor};
}
export function propose(plan,attempt,now=new Date()){
 if(attempt.correct||plan.tasks.some(t=>t.id===attempt.id))return null;
 const tasks=[{id:attempt.id,label:'Review '+attempt.topic,review:true,minutes:15,deadline:attempt.deadline},...plan.tasks];
 return {...plan,tasks,result:allocate({...plan,tasks},now)};
}
export function describe(result){
 return [...result.blocks.map(b=>b.date+' '+clock(b.start)+'–'+clock(b.end)+' · '+b.label),
 ...result.missing.map(b=>b.label+' · '+b.minutes+' min short'),result.remaining+' min free'].join('\n');
}
