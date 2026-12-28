import {catalog,validateCourse} from './curriculum.js';
import {localDate,validDay} from './semester.js';
import {starterTopics} from './study-intent.js';

export const PLANNED_COURSE_KEY='studypilot-approved-plan';
const normalize=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const courseAliases={python:['python'],dbms:['dbms','database management system','database management systems'],ds:['advanced data structures','data structures','data structures and algorithms','dsa'],quantum:['quantum computing'],os:['operating system','os fundamentals'],hci:['hci'],cartography:['cartography','map projections']};
const aliases={
 'AVL rotations':['avl','avl tree','avl trees','avl rotation','avl rotations','adelson velsky landis'],
 'AVL deletion and rebalancing':['avl','avl tree','avl trees','avl deletion','avl rebalancing'],
 'Repairing a bent AVL insertion path':['avl','avl tree','avl trees','avl insertion'],
 'Binary search trees':['bst','bsts','binary search tree'],
 'Red-Black insertion':['red black','red black tree','red black trees','rb tree','rb trees','recoloring'],
 'Red-Black deletion':['red black','red black tree','red black trees','rb tree','rb trees'],
 'AVL and Red-Black tradeoffs':['red black','red black tree','red black trees','rb tree','rb trees'],
 'Normalization':['normalisation','normal forms'],
};
const contains=(text,phrase)=>(' '+text+' ').includes(' '+phrase+' ');
const library=catalog.flatMap(course=>course.modules.flatMap(module=>module.lessons.map(lesson=>({course,module,lesson}))));

function focusedLessons(query, within) {
 const text=normalize(query).replace(/^(?:guided practice with|worked examples and practice with|extra practice with) /,'')
  .replace(/ fundamentals$/,'');
 const words=text.split(' ').filter(word=>word.length>3 && !['with','from','about','using','practice','explain','compare'].includes(word));
 if(!text)return [];
 const matches=library.flatMap(row=>{
  if(within && row.course!==within)return [];
  const title=normalize(row.lesson.title), module=normalize(row.module.title), objective=normalize(row.lesson.objective);
  const names=aliases[row.lesson.title]||[];
  const score=text===title?5:contains(text,title)?4:text===module?3:names.includes(text)?3:
   words.length>=2&&words.every(word=>contains(objective,word))?2:0;
  return score?[{...row,score}]:[];
 });
 const best=Math.max(0,...matches.map(row=>row.score));
 return matches.filter(row=>row.score===best).map(({course,module,lesson})=>({course,module,lesson}));
}

export function matchLibrary(title){
 const q=normalize(title).replace(/^(learn|study) /,'');
 if(!q||q.length<2)return;
 const hits=catalog.filter(c=>[normalize(c.title),...courseAliases[c.id]||[]].some(a=>contains(q,a)));
 if(!hits.length)hits.push(...new Set(focusedLessons(q).map(row=>row.course)));
 if(hits.length>1)throw Error('Choose one course: '+hits.map(c=>c.title).join(' or '));
 return hits[0];
}

function focusTopics(title) {
 const [,focus]=title.split(/\s+(?:especially|focusing on|focus on|with emphasis on)\s+/i,2);
 return focus?focus.split(/\s*(?:,|\s+(?:and|n|&)\s+)\s*/i).filter(Boolean):[];
}

function resolveLibrary(title, course) {
 const focus=focusTopics(title);
 if(focus.length){
  const lessons=focus.flatMap(part=>focusedLessons(part,course));
  const names=new Set(lessons.map(row=>row.lesson.title));
  if(names.has('AVL rotations')&&names.has('Red-Black insertion')){
   const prerequisite=library.find(row=>row.lesson.title==='Binary search trees');
   if(prerequisite)lessons.unshift(prerequisite);
  }
  return lessons;
 }
 const exact=course&&[normalize(course.title),...courseAliases[course.id]||[]].includes(normalize(title));
 return exact?library.filter(row=>row.course===course):focusedLessons(title,course);
}

export function authoredLessonSelection(title) {
 return resolveLibrary(title,matchLibrary(title));
}

export function planningOutline(topic) {
 try {
  const lessons=resolveLibrary(topic,matchLibrary(topic));
  return [...new Set(lessons.map(row=>row.lesson.title))].join('\n');
 } catch {
  // The draft review presents the ambiguity and allows the learner to edit it.
  return '';
 }
}
const checks=[
 {topic:'dna repair',
  objective:'Distinguish a copying error from a bulky lesion.',
  body:'A mismatched pair can remain after DNA has been copied. Mismatch repair targets that pairing error.',
  example:'A polymerase leaves G opposite T after copying. This is a mismatch, even if neither base has a bulky chemical group.',
  question:'Which pathway corrects mispaired bases left after replication?',
  choices:['Mismatch repair','Nucleotide excision repair','Homologous recombination','Non-homologous end joining'],correct:0,
  explanation:'The clue is a mispaired base after copying. Excision of a bulky lesion addresses a different kind of damage.'},
 {topic:'gene regulation',
  objective:'Predict how an operator affects transcription.',
  body:'An operator is a regulatory DNA site. When a repressor binds there, less RNA may be transcribed.',
  example:'Compare two identical genes. Only one has a repressor on its operator. That copy may produce fewer transcripts.',
  question:'What can happen when a repressor binds an operator?',
  choices:['DNA replication must stop','Transcription decreases','Translation always speeds up','The operator is excised'],correct:1,
  explanation:'Binding regulates RNA production. It does not require cutting out DNA or stopping genome replication.'},
 {topic:'database indexing',objective:'Explain what a database index can improve.',body:'A database index can speed up data retrieval.',example:'An index can help find matching records.',question:'What can a database index speed up?',choices:['Faster data retrieval','Network encryption','Screen rendering','Power generation'],correct:0,explanation:'The source relates an index to faster retrieval.'},
 {topic:'thermodynamics',objective:'Identify the direction of heat flow.',body:'Heat flows from a hotter body to a colder body.',example:'A warmer object transfers heat to a cooler object.',question:'In which direction does heat flow?',choices:['From hotter to colder','From colder to hotter','Only between identical temperatures','From smaller to larger'],correct:0,explanation:'The source describes heat flowing from hotter to colder.'},
 {topic:'software engineering',objective:'Identify the scope of unit tests.',body:'Unit tests check individual components of software.',example:'A unit test can check one component.',question:'What do unit tests check?',choices:['Individual components','Only entire organizations','Physical hardware only','Database passwords'],correct:0,explanation:'The source identifies individual software components as the scope.'}
];
// These local checks deliberately require a complete, directional relationship.
// Unrecognized wording abstains; a conflicting or negated statement blocks a check.
function evidence(topic,sentence){
 const s=sentence.toLowerCase();
 const negative=/\b(?:false|falsehood|incorrect|untrue|myth|wrong|unsupported|unlikely|denies|denied|mistaken|mistakenly|misconception|disproved|disputed|might|hypothetically|if|not|never|no|neither|nor|cannot|can't|doesn't|does not|do not|fails? to|unable to|without)\b/.test(s);
 let relevant=false,positive=false,opposite=false;
 if(topic==='dna repair'){
  relevant=/\bmismatch repair\b/.test(s)&&/\b(?:mispaired|mismatched)\s+(?:dna\s+)?(?:bases|base pairs?)\b/.test(s);
  const bases='(?:mispaired|mismatched)\\s+(?:dna\\s+)?(?:bases|base pairs?)';
  positive=(new RegExp('mismatch repair\\s+(?:can\\s+)?(?:corrects?|fixes?|repairs?)\\s+'+bases).test(s)||new RegExp(bases+'\\s+(?:are|is|were)\\s+(?:corrected|fixed|repaired)\\s+by\\s+(?:the\\s+)?mismatch repair').test(s))&&/\b(?:copying|replication|copied)\b/.test(s);
  opposite=/\b(?:causes?|creates?|introduces?)\b/.test(s);
 }else if(topic==='gene regulation'){
  relevant=/\brepressor\b/.test(s)&&/\boperator\b/.test(s)&&/\btranscription\b/.test(s);
  positive=/\brepressor\b[^.;]*\b(?:bound to|binds?(?: to)?)\s+(?:an? |the )?operator\b[^.;]*\b(?:can |may )?(?:reduce|reduces|decrease|decreases|suppress|suppresses)\s+transcription\b/.test(s)||/\btranscription\s+(?:can |may )?be\s+(?:reduced|decreased|suppressed)\s+by\s+(?:an? |the )?repressor\s+bound to\s+(?:an? |the )?operator\b/.test(s);
  opposite=/\b(?:increase|increases|increased|activate|activates|activated|enhance|enhances)\b/.test(s);
 }else if(topic==='database indexing'){
  relevant=/\bindex(?:es)?\b/.test(s)&&/\b(?:retrieval|queries|query)\b/.test(s);
  positive=/\b(?:database )?index\s+(?:can\s+)?(?:speeds? up|accelerates?|improves?)\s+(?:data |query )?(?:retrieval|queries|query)\b/.test(s);
  opposite=/\b(?:slows?|hinders?)\b/.test(s);
 }else if(topic==='thermodynamics'){
  relevant=/\bheat\b/.test(s)&&/\bhotter\b/.test(s)&&/\bcolder\b/.test(s);
  positive=/\bheat\s+flows?\s+from\s+(?:a |the )?hotter\s+(?:body|object)\s+to\s+(?:a |the )?colder\s+(?:body|object)\b/.test(s);
  opposite=/\bfrom\s+(?:a |the )?colder\b[^.;]*\bto\s+(?:a |the )?hotter\b/.test(s);
 }else if(topic==='software engineering'){
  relevant=/\bunit tests?\b/.test(s)&&/\b(?:components?|software)\b/.test(s);
  positive=/\bunit tests?\s+(?:check|checks|test|tests|verify|verifies)\s+individual\s+(?:components?|units?)\s+of\s+software\b/.test(s);
  opposite=/\b(?:only|entire|whole)\b/.test(s);
 }
 return (relevant||positive)&&(negative||opposite||sentence.endsWith('?'))?-1:positive?1:0;
}
// Restrict automatic grading to an explicit, unique glossary relationship.
// Distractors must be other definitions from the same local document.
function glossaryEntries(sources){
 const meanings=new Map(), terms=new Map(), warnings=[];
 const definitions=[];
 const uncertain=/\b(?:not|no|never|false|incorrect|myth|untrue|might|maybe|possibly|sometimes|disputed|wrong|misconception|if|unless|cannot|except|actually|rumou?r)\b/i;
 for(const [index,source] of sources.entries()){
  let page='',line=0,context='',previous=null,deniedList=false;
  for(const m of source.text.matchAll(/[^\n]+|\n/g)){
   if(m[0]==='\n'){line++;continue}
   const text=m[0].trim();
   if(!text)continue;
   const marker=text.match(/^\[Page (\d+)\]$/i);
   if(marker){page=marker[1];context='';previous=null;deniedList=false;continue}
   const parts=text.match(/^([\p{L}][\p{L} '\u2019-]{1,69}?)\s+(?:is defined as|refers to|means|denotes|is the term for)\s+([^.!?;]{15,245})[.]$/iu);
   if(text.endsWith(':'))deniedList=uncertain.test(text);
   if(previous&&/^(?:this|that|the previous|the above)\b/i.test(text)&&uncertain.test(text))warnings.push(previous);
   previous=null;
   const caution=deniedList||uncertain.test(text)||uncertain.test(context);
   context=text.endsWith(':')||uncertain.test(text)?text:'';
   if(!parts||caution){
    if(caution)warnings.push(' '+normalize(text)+' ');
    continue;
   }
   const [,term,meaning]=parts,key=normalize(term),value=normalize(meaning);
   previous=key;
   if(!value||value.split(' ').length<4||(' '+value+' ').includes(' '+key+' '))continue;
   if(!meanings.has(key))meanings.set(key,new Set());
   meanings.get(key).add(value);
   if(!terms.has(value))terms.set(value,new Set());
   terms.get(value).add(key);
   const start=m.index+m[0].indexOf(text);
   definitions.push({key,term,meaning,value,index,text,span:{start,end:start+text.length},
    location:source.label+(page?' · page '+page:' · line '+(line+1))});
  }
 }
 const valid=definitions.filter(d=>meanings.get(d.key).size===1&&terms.get(d.value).size===1);
 const eligible=new Set(valid.map(d=>d.key));
 for(const line of warnings){
  const words=line.trim().split(' ');
  for(let i=0;i<words.length;i++){
   let phrase='';
   for(let j=i;j<words.length&&phrase.length<70;j++){
    phrase+=(phrase?' ':'')+words[j];
    eligible.delete(phrase);
   }
  }
 }
 return valid.filter(d=>eligible.has(d.key));
}
export function glossaryTopics(sources,entries=glossaryEntries(sources)){
  const lines=[];
  const bySource=new Map();
  for(const {index,key,term} of entries){
   if(!bySource.has(index))bySource.set(index,new Map());
   bySource.get(index).set(key,term);
  }
  for(const terms of bySource.values())if(terms.size>=4)lines.push(...terms.values());
  return [...new Set(lines)];
}
function glossary(topic,sources,entries){
 const valid=entries??glossaryEntries(sources),wanted=normalize(topic);
 const counts=new Map();
 for(const d of valid){
  if(!counts.has(d.index))counts.set(d.index,new Set());
  counts.get(d.index).add(d.key);
 }
 const selected=valid.find(d=>d.key===wanted&&counts.get(d.index).size>=4);
 if(!selected)return;
 const peers=new Map(valid.filter(d=>d.index===selected.index&&d.key!==wanted).map(d=>[d.key,d.term]));
 if(peers.size<3)return;
 const choices=[selected.term,...[...peers.values()].sort().slice(0,3)].sort();
 const citation=selected.location+' · '+selected.text;
 return {title:topic,minutes:15,span:selected.span,citation,kind:'source-definition',
  objective:'Distinguish '+selected.term+' from related terms in the reading.',
  body:citation,example:'Describe '+selected.term+' without naming it. Compare your description with the cited definition.',
  quiz:{question:'Which term does the source define as “'+selected.meaning+'”?',choices,
   correct:choices.indexOf(selected.term),explanation:selected.text+' See '+selected.location+'.'}};
}
export function grounded(topic,sources,entries){
 const check=checks.find(c=>c.topic===normalize(topic));
 if(!check)return glossary(topic,sources,entries);
 const hits=[];
 for(const source of sources){
  for(const match of source.text.matchAll(/[^.!?\n]+(?:[.!?]|(?=\n|$))/g)){
   const sentence=match[0].trim().replace(/^\[Page \d+\]\s*/i,'');
   const result=evidence(check.topic,sentence);
   if(result<0)return;
   if(!result||!/[.!]$/.test(sentence))continue;
   const before=source.text.slice(0,match.index);
   if(/(?:myth|incorrect|false|untrue|disputed|misconception|not true|false that|wrong that|incorrect that)(?:\s+(?:statements?|claims?|examples?|answers?))?\s*[:.]*\s*$/i.test(before)||
      /^\s*(?:this|that|the previous statement)\s+(?:claim\s+)?is\s+(?:false|incorrect|wrong)/i.test(source.text.slice(match.index+match[0].length)))return;
   const page=[...before.matchAll(/\[Page (\d+)\]/gi)].at(-1)?.[1];
   if(sentence.length>9000)return;
   hits.push(source.label+(page?' · page '+page:' · line '+before.split('\n').length)+' · '+sentence);
  }
 }
 if(!hits.length)return;
 const citation=hits.sort()[0];
 return {title:topic,minutes:25,objective:check.objective,body:check.body+'\n'+citation,example:check.example,citation,
  quiz:{question:check.question,choices:[...check.choices],correct:check.correct,explanation:check.explanation}};
}

// Only an explicit matching heading can supply a reading. Preserve the learner's
// actual words and locator instead of treating a keyword hit as a verified lesson.
const readingHeading=/^\s*(?:#{1,6}\s+|\d+[.)]\s+)(.+?)\s*$/;
const readingPage=/^\[Page (\d+)\]$/;

function importedReading(topic, sources) {
 const wanted=normalize(topic);
 const readings=[];
 for(const source of sources){
  const lines=source.text.split(/\r?\n/);
  let firstPage;
  for(let index=0;index<lines.length;index++){
   firstPage=readingPage.exec(lines[index].trim())?.[1] ?? firstPage;
   const match=readingHeading.exec(lines[index]);
   if(!match || normalize(match[1])!==wanted)continue;
   const passage=[];
   let page=firstPage,lastPage=firstPage,length=0;
   for(let next=index+1;next<lines.length && next<=index+18;next++){
    const line=lines[next].trim();
    if(readingHeading.test(line))break;
    const marker=readingPage.exec(line);
    if(marker)page=marker[1];
    else if(line){
     const space=2200-length-(passage.length?1:0);
     if(space<=0)break;
     const excerpt=line.length<=space?line:line.slice(0,space).replace(/\s+\S*$/u,'').replace(/[^.!?]+$/u,'').trim();
     if(excerpt){passage.push(excerpt);lastPage=page;length+=excerpt.length+Number(passage.length>1);}
     if(line.length>space)break;
    }
   }
   const body=passage.join('\n');
   const prose=passage.filter(line=>!/^[-*•]\s|^[^.!?]{1,50}:$/.test(line)).join(' ');
   const sentences=prose.match(/[^.!?]+[.!?](?=\s|$)/g) ?? [];
   const proseWords=sentences.map(sentence=>sentence.trim().split(/\s+/).length).filter(count=>count>=4);
   if(body.length<120 || (!proseWords.some(count=>count>=12) && proseWords.reduce((total,count)=>total+count,0)<20))continue;
   const pages=firstPage&&lastPage?firstPage===lastPage?'page '+firstPage:'pages '+firstPage+'–'+lastPage:'';
   readings.push({title:topic,minutes:15,ungraded:true,
    objective:'Explain the main idea in the imported reading.',
    body,example:'Select a claim from this reading. Explain it in your own words and give an example or a counterexample.',
    citation:source.label+' · '+(pages || 'line '+(index+1)),
    quiz:{question:'Self-check · Can you explain the main claim and support it with the reading?',
     choices:['I can explain it with evidence','I can explain part of it','I need to reread it'],correct:0,
     explanation:'Compare your explanation with the passage. This self-check does not earn mastery.'},
   });
  }
 }
 return readings.length===1?readings[0]:undefined;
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
 const entries=glossaryEntries(sources);
 if(!lines.length&&!matchLibrary(title)){
  lines.push(...glossaryTopics(sources,entries));
 }
 const sections=[...new Map(lines.map(t=>[normalize(t),t])).values()];
 if(sections.length>20||sections.some(x=>x.length>100))throw Error('Review your outline. Use at most 20 unique titles, each up to 100 characters. Nothing has been dropped.');
 const existing=matchLibrary(title);
 const used=new Set();
 const planned=[];
 const modules=[];
 function add(title, lessons) {
  const fresh=lessons.filter(lesson=>{
   const key=normalize(lesson.title);
   if(used.has(key))return false;
   used.add(key);
   return true;
  });
  if(fresh.length)modules.push({title,lessons:structuredClone(fresh)});
 }
 const requested=resolveLibrary(title,existing);
 const priorities=(answers.difficulties||[]).flatMap(topic=>focusedLessons(topic,existing)).map(row=>row.lesson.title);
 const generatedOutline=answers.generatedOutline ?? (answers.syllabus===starterTopics(title));
 const explicit=sections.length && !generatedOutline;
 if(!explicit && requested.length){
  const priority=row=>row.lesson.title==='Binary search trees'&&requested[0]===row ? 2 : Number(priorities.includes(row.lesson.title));
  const ordered=[...requested].sort((a,b)=>priority(b)-priority(a));
  for(const row of ordered){
   const last=modules.at(-1);
   if(last?.title===row.module.title && !used.has(normalize(row.lesson.title))){
    last.lessons.push(structuredClone(row.lesson));
    used.add(normalize(row.lesson.title));
   } else add(row.module.title,[row.lesson]);
  }
 }
 for(const topic of (explicit || !requested.length ? (explicit ? sections : [title]) : [])){
  const related=focusedLessons(topic,existing).map(row=>row.lesson);
  const lesson=grounded(topic,sources,entries);
  if(lesson||related.length){add(topic,lesson?[lesson]:related);continue;}
  const reading=importedReading(topic,sources);
  if(reading){planned.push({title:topic,lessons:[reading]});continue;}
  planned.push({title:topic,lessons:[{
   title:topic,minutes:25,ungraded:true,objective:'Add a source for '+topic+'.',
   body:'Outline only. This unit needs supporting material before it can be assessed.',
   example:'Use an example from your course notes. Explain the steps without looking, then compare.',
   quiz:{question:'Ungraded practice · How confident are you?',choices:['Ready to explain','Need a hint','Need an example','Need a source'],correct:0,explanation:'Self-review does not earn mastery.'}
  }]});
 }
 const hasAuthoredLessons=modules.length>0;
 const unavailableFocus=explicit?[]:focusTopics(title).filter(topic=>!focusedLessons(topic,existing).length);
 if(explicit || !hasAuthoredLessons)modules.push(...planned);
 return {course:validateCourse({id:'planned-'+crypto.randomUUID(),title,description,category,modules,deadline:answers.deadline}),budget,hasAuthoredLessons,unavailableFocus,duplicates:lines.length-sections.length};
}
