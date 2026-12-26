import {catalog,validateCourse} from './curriculum.js';
import {localDate,validDay} from './semester.js';

export const PLANNED_COURSE_KEY='studypilot-approved-plan';
const normalize=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function matchLibrary(title){
 const q=normalize(title).replace(/^(learn|study) /,'');
 const aliases={python:['python','python programming'],dbms:['dbms','database management systems','database management system'],ds:['data structures','dsa'],quantum:['quantum computing']};
 if(!q||q.length<2)return;
 const hits=catalog.filter(c=>[normalize(c.title),...aliases[c.id]||[]].some(a=>(' '+q+' ').includes(' '+a+' ')));
 if(hits.length>1)throw Error('Choose one course: '+hits.map(c=>c.title).join(' or '));
 return hits[0];
}
const checks=[
 {topic:'dna repair',pattern:/mismatch repair corrects mispaired bases[^.]*\./i,
  objective:'Distinguish a copying error from a bulky lesion.',
  body:'A mismatched pair can remain after DNA has been copied. Mismatch repair targets that pairing error.',
  example:'A polymerase leaves G opposite T after copying. This is a mismatch, even if neither base has a bulky chemical group.',
  question:'Which pathway corrects mispaired bases left after replication?',
  choices:['Mismatch repair','Nucleotide excision repair','Homologous recombination','Non-homologous end joining'],correct:0,
  explanation:'The clue is a mispaired base after copying. Excision of a bulky lesion addresses a different kind of damage.'},
 {topic:'gene regulation',pattern:/a repressor bound to an operator can reduce transcription\./i,
  objective:'Predict how an operator affects transcription.',
  body:'An operator is a regulatory DNA site. When a repressor binds there, less RNA may be transcribed.',
  example:'Compare two identical genes. Only one has a repressor on its operator. That copy may produce fewer transcripts.',
  question:'What can happen when a repressor binds an operator?',
  choices:['DNA replication must stop','Transcription decreases','Translation always speeds up','The operator is excised'],correct:1,
  explanation:'Binding regulates RNA production. It does not require cutting out DNA or stopping genome replication.'}
];
function grounded(topic,sources){
 const check=checks.find(c=>c.topic===normalize(topic));
 if(!check)return;
 for(const source of sources){
  const match=source.text.match(check.pattern);
  if(!match)continue;
  const before=source.text.slice(0,match.index);
  const page=[...before.matchAll(/\[Page (\d+)\]/g)].at(-1)?.[1];
  const citation=source.label+(page?' · page '+page:' · line '+before.split('\n').length)+' · '+match[0];
  return {title:topic,minutes:25,objective:check.objective,body:check.body+'\n'+citation,example:check.example,citation,
   quiz:{question:check.question,choices:[...check.choices],correct:check.correct,explanation:check.explanation}};
 }
}
export function makeCourseDraft(answers) {
 const title=answers.topic.trim(),sources=answers.sources||[];
 if(!title||title.length>100)throw Error('Enter a topic of up to 100 characters.');
 if(answers.deadline&&localDate(validDay(answers.deadline))<localDate())throw Error('Choose today or a future date.');
 const budget=Math.min(120,Math.max(5,Math.round(answers.minutes)||25));
 const category='Personal course · '+answers.level;
 const description=answers.level+' · '+budget+' minutes per day'+(answers.deadline?' · Target '+answers.deadline:'')+
 (answers.level==='Starting out'?' · Start with a worked example.':' · Try a diagnostic first.');
 const outline=answers.syllabus||sources.map(s=>s.text.split(/\r?\n/).filter(x=>/^\s*\d+[.)]\s+/.test(x)).join('\n')).find(Boolean)||'';
 const lines=outline.split('\n').map(line=>line.replace(/^\s*(?:#+|[-*]|\d+[.)])\s*/,'').trim()).filter(Boolean);
 const sections=[...new Map(lines.map(t=>[normalize(t),t])).values()];
 if(sections.length>20||sections.some(x=>x.length>100))throw Error('Review your outline. Use at most 20 unique titles, each up to 100 characters. Nothing has been dropped.');
 const existing=matchLibrary(title);
 const modules=existing&&!sections.length?structuredClone(existing.modules):(sections.length?sections:[title]).map(topic=>{
  const related=existing?.modules.flatMap(m=>m.lessons).filter(l=>normalize(l.title).includes(normalize(topic)))||[];
  const lesson=grounded(topic,sources);
  return {title:topic,lessons:lesson?[lesson]:related.length?structuredClone(related):[{
   title:topic,minutes:25,ungraded:true,objective:'Add a source for '+topic+'.',
   body:'Outline only. This unit needs supporting material before it can be assessed.',
   example:'Use an example from your course notes. Explain the steps without looking, then compare.',
   quiz:{question:'Ungraded practice · How confident are you?',choices:['Ready to explain','Need a hint','Need an example','Need a source'],correct:0,explanation:'Self-review does not earn mastery.'}
  }]};
 });
 if(existing&&sections.length){
  const used=new Set(modules.flatMap(m=>m.lessons.map(l=>l.title)));
  const remaining=existing.modules.flatMap(m=>m.lessons).filter(l=>!used.has(l.title));
  if(remaining.length)modules.push({title:'Additional library lessons',lessons:structuredClone(remaining)});
 }
 return {course:validateCourse({id:'planned-'+crypto.randomUUID(),title,description,category,modules,deadline:answers.deadline}),budget,hasAuthoredLessons:Boolean(existing),duplicates:lines.length-sections.length};
}
