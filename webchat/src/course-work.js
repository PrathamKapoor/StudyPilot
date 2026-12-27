import {records,factKey} from './facts.js';
import {localDate,validDay,meetings} from './semester.js';

function due(row){
 // Never infer a year, a timezone conversion or a rolled-over date.
 if(!/\b\d{4}\b/.test(row.value))return;
 if(row.zone&&!(row.zone==='IST'&&['Asia/Calcutta','Asia/Kolkata'].includes(Intl.DateTimeFormat().resolvedOptions().timeZone)))return;
 let date=row.value;
 if(!/^\d{4}-/.test(date)){
  const at=new Date(date+' 12:00:00');
  if(!Number.isFinite(+at)||at.getDate()!==Number(date.match(/\b\d{1,2}\b/)?.[0]))return;
  date=localDate(at);
 }
 try{validDay(date)}catch{return}
 return date+(row.time?'T'+row.time.padStart(5,'0'):'');
}

export function courseWork(current,library,progress,now=new Date()){
 const today=localDate(now),minute=now.getHours()*60+now.getMinutes()+Number(!!(now.getSeconds()||now.getMilliseconds()));
 const expired=date=>date.slice(0,10)<today||date.startsWith(today+'T')&&Number(date.slice(11,13))*60+Number(date.slice(14,16))<minute;
 const tasks=[],notes=[],warnings=[],sources=[],dependencies=[];
 let target=current.deadline;
 for(const c of [current,...library.filter(x=>x.id!==current.id)]){
  const state=progress[c.id]||{};
  sources.push(...(c.sources||[]));
  const choices=new Set(state.confirmed||[]);
  const dates=records(c.sources||[]).filter(r=>['deadline','exam','lab'].includes(r.type));
  const deadlines=[];
  const code=c.title.match(/\b[A-Z]{2,8}-?\d{2,4}\b/i)?.[0].toUpperCase().replace('-','');
  const named=new Set(dates.map(r=>r.subject).filter(Boolean));
  for(const r of dates){
   const confirmed=choices.has(factKey(r))&&!r.uncertain;
   const applies=!r.subject||r.subject===code||!code&&named.size===1;
   const date=applies&&confirmed&&due(r);
   notes.push(c.title+' · '+r.location+' · '+r.text+' · '+(date?'confirmed':confirmed?'check subject, date or zone':'unconfirmed'));
   if(date)deadlines.push(date);
  }
  if(c.deadline)deadlines.push(c.deadline);
  if(deadlines.some(expired))notes.push(c.title+' · Past target omitted. Set a new date to prioritize this work.');
  const deadline=deadlines.filter(date=>!expired(date)).sort((a,b)=>(a.length===10?a+'T24:00':a).localeCompare(b.length===10?b+'T24:00':b))[0];
  dependencies.push(c.id);
  if(c===current){target=deadline;continue}
  for(const [i,m] of c.modules.entries()){
   const lesson=m.lessons.find((l,j)=>!state.lessons?.[i+':'+j]?.passed);
   if(lesson){tasks.push({id:'course-'+c.id,label:c.title+' · '+lesson.title,minutes:lesson.minutes,deadline});break}
  }
 }
 const busy=meetings(sources,warnings);
 return {tasks,busy,notes,warnings,target,dependencies};
}
