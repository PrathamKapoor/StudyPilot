import {records,factKey} from './facts.js';
import {localDate,validDay,meetings,localDeadline} from './semester.js';

function due(row){
 // Never infer a year, a timezone conversion or a rolled-over date.
 if(!/\b\d{4}\b/.test(row.value))return;
 if(row.zone&&!['UTC','GMT','IST'].includes(row.zone.toUpperCase()))return;
 if(row.zone&&!row.time)return;
 if(/\b(?:\d{1,2}:\d{2}|UTC|GMT)\s*[+-]\d|\b(?:EDT|CDT|CST|MDT|MST|PDT|CET|CEST|EET|EEST|BST|JST|KST|AEST|AEDT|NZST|NZDT)\b/i.test(row.text))return;
 let date=row.value;
 if(!/^\d{4}-/.test(date)){
  const at=new Date(date+' 12:00:00');
  if(!Number.isFinite(+at)||at.getDate()!==Number(date.match(/\b\d{1,2}\b/)?.[0]))return;
  date=localDate(at);
 }
 try{validDay(date)}catch{return}
 if(!row.time)return date;
 const offset={UTC:'Z',GMT:'Z',IST:'+05:30'}[row.zone?.toUpperCase()]||'';
 return localDeadline(date+'T'+row.time.padStart(5,'0')+offset);
}

export function courseWork(current,library,progress,now=new Date()){
 const today=localDate(now),minute=now.getHours()*60+now.getMinutes()+Number(!!(now.getSeconds()||now.getMilliseconds()));
 const expired=date=>date.slice(0,10)<today||date.startsWith(today+'T')&&Number(date.slice(11,13))*60+Number(date.slice(14,16))<minute;
 const tasks=[],notes=[],warnings=[],sources=[],dependencies=[],reservations=[];
 let target=current.deadline,previewTarget=current.deadline;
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
  const manual=state.targetDate ?? c.deadline;
  if(manual)deadlines.push(manual);
  if(deadlines.some(expired))notes.push(c.title+' · Past target omitted. Set a new date to prioritize this work.');
  const deadline=deadlines.filter(date=>!expired(date)).sort((a,b)=>(a.length===10?a+'T24:00':a).localeCompare(b.length===10?b+'T24:00':b))[0];
  dependencies.push(c.id);
  if(c===current){target=deadline;previewTarget=deadline||manual||deadlines.sort().at(-1);continue}
  for(const block of state.calendar?.result?.blocks||[]){
   if(block.id==='course-'+current.id){
    warnings.push('Another course timetable already reserves time for this course. Review that timetable before planning this course.');
    continue;
   }
   if(block.date&&Number.isInteger(block.start)&&Number.isInteger(block.end))
    reservations.push({date:block.date,start:block.start,end:block.end});
  }
  for(const [i,m] of c.modules.entries()){
   const lesson=m.lessons.find((l,j)=>!state.lessons?.[i+':'+j]?.passed);
   if(lesson){tasks.push({id:'course-'+c.id,label:c.title+' · '+lesson.title,minutes:lesson.minutes,deadline});break}
  }
 }
 const busy=[...meetings(sources,warnings),...reservations];
 return {tasks,busy,notes,warnings,target,previewTarget,dependencies};
}
