import {timetable} from './timetable.js';
export const FACT_VERSION=2;
const code=/\b[A-Z]{2,8}-?\d{2,4}\b/i;
const date=/\b(?:[0-3]?\d\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?:\s+\d{4})?|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+[0-3]?\d(?:,?\s+\d{4})?|\d{4}-\d\d-\d\d)\b/gi;
const kinds={timetable:/\b(?:timetable|schedule|class|lecture)\b/i,deadline:/\b(?:due|deadlines?|submissions?|submit|report|last date)\b/i,exam:/\b(?:exams?|examinations?|paper|midterm|pariksha|test)\b/i,lab:/\b(?:labs?|laboratory|practical)\b/i,attendance:/\b(?:attendance|attn|hazri|presence)\b/i,room:/\b(?:room|venue|rm|classroom)\b/i};
const subjectOf=text=>text.match(code)?.[0].toUpperCase().replace(/[- ]/g,'');
const separator=/(?:\r?\n|[;.!?]+(?:\s+|$)|\s+(?:and|then|while|but|aur|whereas)\s+|,\s+(?=(?:the\s+)?(?:[a-z]{2,8}-?\d{2,4}|exam|lab|practical|deadline|room)\b))/gi;
function* clauses(input){
 let start=0,line=1;
 for(const part of [...input.matchAll(separator),{index:input.length,0:''}]){
  const raw=input.slice(start,part.index);
  const text=raw.trim(),offset=start+raw.length-raw.trimStart().length;
  if(text)yield {text,start:offset,end:offset+text.length,line};
  start=part.index+part[0].length;
  line+=part[0].split('\n').length-1;
 }
}
export function records(sources){
 const rows=[];
 for(const [i,source] of sources.entries()){
  const input=source.text,table=timetable(input);
  const meta={version:FACT_VERSION,sourceId:source.id||String(i),provenance:source.inline?'message':'attachment',confirmed:false};
  const label=source.label||'Source '+(i+1);
  if(table){
   for(const {row,name,subject,room,period} of table.entries){
    const common={...meta,subject:subjectOf(subject)||subject,name,start:row.start,end:row.end,raw:row.raw,
     text:table.headers.join(', ')+'\n'+row.raw,location:label+' · row '+row.line,confidence:'quoted',uncertain:false};
    rows.push({...common,type:'timetable',value:period});
    if(room)rows.push({...common,type:'room',value:room});
   }
   continue;
  }
  let subject='',page='',notice='',issued='',supersedes='',pending=null;
  for(const span of clauses(input)){
   const {text,line}=span;
   if(/^\[Page \d+\]$/.test(text)){page=text;pending=null;continue}
   const own=subjectOf(text);
   if(own&&own!==subject){
    pending=null;
    if(subject&&supersedes&&rows.at(-1)?.supersedes===supersedes)supersedes='';
   }
   subject=own||subject;
   const dates=[...text.matchAll(date)];
   if(/\b(issued|published|dated)\b/i.test(text)){
    notice=text.match(/\b[A-Z]\d+\b/)?.[0]||'';
    issued=dates.shift()?.[0]||'';
    supersedes='';pending=null;subject=own||'';
    if(!own&&!dates.length)continue;
   }
   const ref=text.match(/correction to (\w+)/i)?.[1];
   if(ref)supersedes=ref;
   const correction=!!ref||/\b(corrected|moved|rescheduled|revised|instead)\b/i.test(text);
   const uncertain=/\b(rumou?r|might|unverified|maybe|possibly|tentative|could|unconfirmed|not|cancelled)\b/i.test(text);
   const types=Object.keys(kinds).filter(type=>kinds[type].test(text)&&!(type==='lab'&&kinds.deadline.test(text)));
   let evidence=span;
   if(!types.length&&dates.length&&pending&&line===pending.line+1){
    types.push(pending.type);
    evidence={...span,start:pending.start,text:input.slice(pending.start,span.end)};
   }
   pending=null;
   const events=types.filter(k=>['lab','exam','deadline'].includes(k));
   if(events.length===1&&!dates.length&&!source.inline)pending={...span,type:events[0]};
   for(const type of types){
    if(type==='timetable')continue;
    const value=type==='room'?text.match(/\b(?:room|venue|rm|classroom)\.?\s*[:=-]?\s*([A-Z]*\d+[A-Z-]*)/i)?.[1]:
      type==='attendance'?text.match(/\b\d{1,3}(?:\.\d+)?\s*(?:%|per\s*cent)/i)?.[0]:dates.at(-1)?.[0];
    if(!value)continue;
    const times=[...text.matchAll(/\b([01]?\d|2[0-3]):([0-5]\d)(?:\s*(am|pm))?\b/gi)].map(([,hour,min,period])=>
      (period?String(Number(hour)%12+(period.toLowerCase()==='pm'?12:0)).padStart(2,'0'):hour)+':'+min);
    const zone=text.match(/\b(?:IST|UTC|GMT|EST|PST)\b/)?.[0];
    const unclear=uncertain||events.length>1||(!correction&&(dates.length>1||times.length>1));
    rows.push({...meta,...evidence,subject,type,value,time:times.at(-1),zone,issued,notice,correction:correction||!!supersedes,
     uncertain:unclear,location:[label,page,'line '+line].filter(Boolean).join(' · '),
     confidence:unclear?'uncertain':'quoted',supersedes:supersedes||undefined});
   }
  }
 }
 return rows;
}
export const factKey=r=>JSON.stringify([r.subject,r.type,r.location,r.text,r.notice,r.supersedes]);
const monthOrder=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
function comparisonDate(value){
 const iso=/^(\d{4})-(\d\d)-(\d\d)$/.exec(value);
 const dayFirst=/^(\d{1,2})\s+([a-z]+)(?:\s+(\d{4}))?$/i.exec(value);
 const monthFirst=/^([a-z]+)\s+(\d{1,2})(?:,?\s+(\d{4}))?$/i.exec(value);
 if(!iso&&!dayFirst&&!monthFirst)return null;
 const year=Number(iso?.[1]??dayFirst?.[3]??monthFirst?.[3]??0);
 const month=iso?Number(iso[2]):monthOrder.indexOf((dayFirst?.[2]??monthFirst[1]).slice(0,3).toLowerCase())+1;
 const day=Number(iso?.[3]??dayFirst?.[1]??monthFirst?.[2]);
 const stamp=new Date(Date.UTC(year||2000,month-1,day));
 if(stamp.getUTCFullYear()!==(year||2000)||stamp.getUTCMonth()!==month-1||stamp.getUTCDate()!==day)return null;
 return {year,month,stamp:+stamp};
}

export function labExamOrder(question,facts){
 if(!/\b(?:first|earlier|before|later|after|order)\b/i.test(question))return null;
 const picks=['lab','exam'].map(type=>facts.find(row=>row.type===type));
 if(picks.some(row=>!row?.choice||row.conflict&&!row.choice.confirmed))return null;
 // Date-only ordering cannot establish the order of timed events in different
 // zones, or when one event has a time and the other does not. Keep those
 // sources visible for review rather than asserting a potentially wrong order.
 if(picks.some(({choice})=>choice.time||choice.zone||/\b(?:\d{1,2}:\d{2}|\d{1,2}\s*(?:am|pm)|(?:UTC|GMT)\s*[+-]\s*\d)/i.test(choice.text)))return null;
 const dates=picks.map(row=>comparisonDate(row.choice.value));
 if(dates.some(value=>!value))return null;
 const [a,b]=dates;
 if(Boolean(a.year)!==Boolean(b.year)||(!a.year&&a.month!==b.month)||a.stamp===b.stamp)return null;
 return (a.stamp<b.stamp?picks:[picks[1],picks[0]]).map(row=>row.choice);
}
export function resolve(question,sources,confirmed=new Set()){
 const rows=records([...sources,{inline:true,label:'Your message',text:question}]);
 const named=rows.filter(r=>r.name&&question.toLowerCase().includes(r.name.toLowerCase()));
 const subject=subjectOf(question)||(new Set(named.map(r=>r.subject)).size===1?named[0].subject:'');
 const types=Object.keys(kinds).filter(k=>kinds[k].test(question));
 return types.map(type=>{
  const hits=rows.filter(r=>r.type===type&&(!subject||r.subject===subject));
  for(const r of hits){r.key=factKey(r);r.confirmed=confirmed.has(r.key)}
  const subjects=new Set(hits.map(r=>r.subject));
  const safe=hits.filter(r=>!r.uncertain);
  const approved=safe.filter(r=>r.confirmed);
  const current=safe.filter(r=>!r.notice||!safe.some(c=>c.subject===r.subject&&c.type===r.type&&c.supersedes===r.notice));
  const candidates=approved.length?approved:current;
  const ambiguous=subjects.size>1||new Set(candidates.map(r=>[r.value,r.time,r.zone].join())).size!==1;
  const choice=ambiguous?null:candidates[0];
  return {type,hits,choice,conflict:hits.some(r=>r.uncertain||r.value!==choice?.value||r.time!==choice?.time||r.zone!==choice?.zone)};
 });
}
