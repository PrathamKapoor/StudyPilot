const code=/\b[A-Z]{2,8}-?\d{2,4}\b/i;
const date=/\b(?:[0-3]?\d\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?:\s+\d{4})?|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+[0-3]?\d(?:,?\s+\d{4})?|\d{4}-\d\d-\d\d)\b/gi;
const kinds={timetable:/\b(?:timetable|schedule|class|lecture)\b/i,deadline:/\b(?:due|deadlines?|submissions?|submit|report|last date)\b/i,exam:/\b(?:exams?|examinations?|paper|midterm|pariksha|test)\b/i,lab:/\b(?:labs?|laboratory|practical)\b/i,attendance:/\b(?:attendance|attn|hazri|presence)\b/i,room:/\b(?:room|venue|rm|classroom)\b/i};
const subjectOf=text=>text.match(code)?.[0].toUpperCase().replace(/[- ]/g,'');
export function records(sources){
 const rows=[];
 for(const [i,source] of sources.entries()){
  let subject='',page='',notice='',issued='';
  const header=source.text.split('\n',1)[0].split(',').map(x=>x.trim().toLowerCase());
  const table=['day','start','end'].every(k=>header.includes(k))&&header.includes('subject');
  for(const [line,raw] of source.text.split(/\r?\n/).entries()){
   const text=raw.trim();
   if(table&&text){
    if(!line)continue;
    const cells=text.split(',').map(x=>x.trim());
    const get=key=>cells[header.indexOf(key)];
    const row={subject:subjectOf(get('code')||'')||get('subject'),name:get('subject'),
     text:header.join(', ')+'\n'+text,sourceId:source.id||String(i),location:source.label+' · row '+(line+1),
     provenance:'attachment',confidence:'quoted',confirmed:false,uncertain:false};
    const period=get('day')+' '+get('start')+'–'+get('end');
    rows.push({...row,type:'timetable',value:period});
    if(get('room'))rows.push({...row,type:'room',value:get('room')});
    continue;
   }
   if(/^\[Page \d+\]$/.test(text)){page=text;continue}
   if(/\b(issued|published|dated)\b/i.test(text)){
    notice=text.match(/\b[A-Z]\d+\b/)?.[0]||'';
    issued=text.match(date)?.[0]||'';
    if(!subjectOf(text))continue;
   }
   subject=subjectOf(text)||subject;
   if(source.inline&&/[?？]/.test(text)&&!text.match(date)&&!/%|percent/.test(text))continue;
   const correction=/\b(?:correct(?:ed|ion)|moved|rescheduled|revised|instead)\b/i.test(text);
   const uncertain=/\b(?:rumou?r|might|unverified|maybe|possibly|tentative|could|unconfirmed)\b/i.test(text);
   const dates=text.match(date)||[];
   for(const [type,pattern] of Object.entries(kinds)){
    if(!pattern.test(text)||type==='lab'&&kinds.deadline.test(text))continue;
    let value=type==='room'?text.match(/\b(?:room|venue|rm|classroom)\.?\s*[:=-]?\s*([A-Z]*\d+[A-Z-]*)/i)?.[1]:
      type==='attendance'?text.match(/\b\d{1,3}(?:\.\d+)?\s*(?:%|per\s*cent)/i)?.[0]:dates.at(-1);
    if(!value)continue;
    const time=text.match(/\b\d{1,2}:\d\d\b/)?.[0],zone=text.match(/\b(?:IST|UTC|GMT|EST|PST)\b/)?.[0];
    rows.push({subject,type,value,time,zone,issued,notice,correction,uncertain:uncertain||(!correction&&dates.length>1),text,
      sourceId:source.id||String(i),location:[source.label,page,'line '+(line+1)].filter(Boolean).join(' · '),
      provenance:source.inline?'message':'attachment',confidence:uncertain?'low':'quoted',confirmed:false,
      supersedes:correction?text.match(/correction to (\w+)/i)?.[1]:undefined});
   }
  }
 }
 return rows;
}
export function resolve(question,sources,confirmed=new Set()){
 const rows=records([...sources,{inline:true,label:'Your message',text:question}]);
 const named=rows.filter(r=>r.name&&question.toLowerCase().includes(r.name.toLowerCase()));
 const subject=subjectOf(question)||(new Set(named.map(r=>r.subject)).size===1?named[0].subject:'');
 const types=Object.keys(kinds).filter(k=>kinds[k].test(question));
 return types.map(type=>{
  const hits=rows.filter(r=>r.type===type&&(!subject||r.subject===subject));
  for(const r of hits){r.key=JSON.stringify([r.subject,r.type,r.location,r.text]);r.confirmed=confirmed.has(r.key)}
  const subjects=new Set(hits.map(r=>r.subject));
  const safe=hits.filter(r=>!r.uncertain);
  const approved=safe.filter(r=>r.confirmed);
  const current=safe.filter(r=>!r.notice||!safe.some(c=>c.supersedes===r.notice));
  const candidates=approved.length?approved:current;
  const ambiguous=subjects.size>1||new Set(candidates.map(r=>[r.value,r.time,r.zone].join())).size!==1;
  const choice=ambiguous?null:candidates[0];
  return {type,hits,choice,conflict:hits.some(r=>r.uncertain||r.value!==choice?.value)};
 });
}
