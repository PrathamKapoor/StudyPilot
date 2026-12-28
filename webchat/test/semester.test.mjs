import test from 'node:test';
import assert from 'node:assert/strict';
import {availability,allocate,meetings,propose} from '../src/semester.js';
import {resolve} from '../src/facts.js';
import {makeCourseDraft,matchLibrary} from '../src/planning.js';
import handler,{validateChat} from '../api/chat.js';

test('unseen notices preserve subject and correction regardless of order',()=>{
 const sources=['Office R7, issued 3 May 2031\nCHE402 exam: 9 May 2031\nPHY111 exam: 7 May 2031',
 'Office R8, issued 4 May 2031\nCorrection to R7. CHE402 exam moved from 9 May to 15 May 2031.',
 'Unverified CHE402 exam might be 16 May 2031'].map((text,i)=>({label:String(i),text}));
 for(const order of [sources,[...sources].reverse()]){
  const [fact]=resolve('CHE402 ka paper kab?',order);
  assert.equal(fact.choice.value,'15 May 2031');
  assert.equal(fact.hits.length,3);
  assert.ok(fact.conflict);
  assert.equal(resolve('PHY111 exam?',order)[0].choice.value,'7 May 2031');
 }
});
test('short records and inline facts have correct provenance',()=>{
 const text='ENV404\nExam: 18 Sep\nLab: 22 Sep\nRoom: A3\nAttendance: 80%';
 for(const inline of [true,false]){
  const result=resolve((inline?text+'\n':'')+'ENV404 exam lab room attendance?',inline?[]:[{text,label:'notes'}]);
  assert.deepEqual(result.map(r=>r.choice.value),['18 Sep','22 Sep','80%','A3']);
  assert.equal(result[0].choice.provenance,inline?'message':'attachment');
 }
});
test('study slots deduplicate meetings and preserve work on review',()=>{
 const now=new Date(2030,0,1,12),m={text:'Subject,Code,Day,Start,End\nArt,AR200,Wednesday,09:00,11:00'};
 const busy=meetings([m,m]);
 assert.equal(busy.length,1);
 const plan={busy,cap:30,windows:availability('2030-01-02 09:00 11:00\n2030-01-02 16:00 16:30\n2030-01-03 16:00 16:30'),tasks:[{id:'a',label:'Art',minutes:30}]};
 plan.result=allocate(plan,now);
 const before=structuredClone(plan),attempt={id:'x',topic:'Lighting'};
 const next=propose(plan,attempt,now);
 assert.deepEqual(next.result.blocks.map(b=>[b.start,b.end]),[[960,975],[975,990],[960,975]]);
 assert.equal(propose(next,attempt,now),null);
 assert.equal(propose(plan,{...attempt,correct:true},now),null);
 assert.deepEqual(plan,before);
 assert.equal(allocate({...plan,tasks:[{id:'b',minutes:90,deadline:'2030-01-02'}]},now).missing[0].minutes,60);
 assert.throws(()=>availability('2030-02-30 11:00 12:00'));
 assert.throws(()=>allocate({...plan,tasks:[{id:'a',minutes:10,deadline:'2029-01-01'}]},now));
});
test('aliases and syllabus coverage',()=>{
 for(const name of ['Python','Python programming','DBMS'])assert.ok(matchLibrary(name));
 assert.equal(matchLibrary('C'),undefined);
 assert.throws(()=>matchLibrary('DBMS and Python'));
 const answers={topic:'Science',level:'Starting out',minutes:10,syllabus:Array.from({length:13},(_,i)=>'Topic '+i).join('\n')};
 const draft=makeCourseDraft(answers);
 assert.equal(draft.course.modules.length,13);
 assert.ok(draft.course.modules.every(m=>m.lessons[0].ungraded));
 assert.throws(()=>makeCourseDraft({...answers,deadline:'2001-01-01'}));
});
test('exact approval and shared cutoff',async t=>{
 const message='  Check this Δ  ',body={message,confirm:true,tier:'1.7b',source:'demo'};
 assert.ok(validateChat(body).payload.prompt.endsWith(message));
 const cutoff=Date.parse('2026-12-31T05:00:00Z');
 let status,payload;
 const res={setHeader(){},on(){},status(n){status=n;return this},json(x){payload=x}};
 for(const delta of [-1,0,1]){
  const mock=t.mock.method(Date,'now',()=>cutoff+delta);
  await handler({method:'GET'},res);
  assert.equal(payload.demo,delta<0);
  if(delta>=0){await handler({method:'POST',body,headers:{}},res);assert.equal(status,503)}
  mock.mock.restore();
 }
});

test('malformed timetable headings and header-only imports produce actionable warnings',()=>{
 const invalid={label:'Duplicate headers',text:'Subject,Day,Start,End,Day'};
 const empty={label:'Empty timetable',text:'Subject,Day,Start,End'};
 const warnings=[];
 assert.deepEqual(meetings([invalid,empty],warnings),[]);
 assert.deepEqual(warnings,[
  'Duplicate headers · Check timetable headings at row 1',
  'Empty timetable · Timetable has no class rows',
 ]);
 assert.throws(()=>meetings([invalid]),/headings at row 1/);
});

test('CSV headers stay attached to a subject row and local timetable',()=>{
 const text='Subject,Code,Day,Start,End,Room,Type\nGenetics,GE555,Monday,12:15,14:30,H9,Lab\nOptics,OP300,Tuesday,12:30,13:30,H1,Lecture';
 const [schedule,room]=resolve('Genetics timetable and room?', [{label:'Classes',text}]);
 assert.equal(schedule.choice.value,'Monday 12:15–14:30');
 assert.equal(room.choice.value,'H9');
 assert.match(room.choice.text,/subject, code, day/);
});
test('two distinct concepts require supporting text; titles do not confer mastery',()=>{
 const answers={topic:'Molecular biology',level:'Starting out',minutes:15,syllabus:'DNA repair\nGene regulation'};
 const titles=makeCourseDraft(answers).course.modules;
 assert.ok(titles.every(m=>m.lessons[0].ungraded));
 const notes='[Page 7]\nMismatch repair corrects mispaired bases left after copying.\nA repressor bound to an operator can reduce transcription.';
 const [a,b]=makeCourseDraft({...answers,sources:[{text:notes,label:'Lecture'}]}).course.modules.map(m=>m.lessons[0]);
 assert.notEqual(a.quiz.question,b.quiz.question);
 assert.match(a.citation,/page 7/);
 assert.equal(b.quiz.choices[b.quiz.correct],'Transcription decreases');
});

test('demo upstream failures remain bounded and never change provider',async t=>{
 const clock=t.mock.method(Date,'now',()=>Date.parse('2026-12-30T12:00:00Z'));
 const body={message:'Synthetic question',tier:'1.7b',source:'demo',confirm:true};
 for(const scenario of [429,503,'timeout','interrupted']){
  const calls=[];
  const request=t.mock.method(globalThis,'fetch',async (url,options)=>{
   calls.push(url);
   assert.equal(options.redirect,'error');
   if(scenario==='timeout')throw new DOMException('Timeout','TimeoutError');
   if(scenario==='interrupted'){
    let n=0;
    return new Response(new ReadableStream({pull(c){
     if(n++)c.error(Error('stream closed'));
     else c.enqueue(new TextEncoder().encode('data: {"event":"text","text":"partial"}\n\n'));
    }}),{headers:{'Content-Type':'text/event-stream'}});
   }
   return new Response('',{status:scenario});
  });
  const response={setHeader(){},on(){},status(code){this.code=code;return this},json(){},write(){this.headersSent=true},end(){this.ended=true}};
  await handler({method:'POST',headers:{},body},response);
  assert.deepEqual(calls,['https://pocketai-v3-caiwg.sprites.app/api/chat']);
  if(scenario==='interrupted')assert.ok(response.ended&&response.headersSent);
  else assert.equal(response.code,scenario===429?429:503);
  request.mock.restore();
 }
 clock.mock.restore();
});

test('focused courses start with authored lessons and do not append unrelated content',()=>{
 const draft=(topic,extra={})=>makeCourseDraft({topic,level:'Starting out',minutes:25,...extra}).course.modules.flatMap(m=>m.lessons);
 for(const topic of ['AVL rotations','DSA focusing on AVL rotations']){
  const lessons=draft(topic);
  assert.deepEqual(lessons.map(l=>l.title),['AVL rotations']);
  assert.ok(lessons[0].body && lessons[0].example && lessons[0].quiz && !lessons[0].ungraded);
 }
 const combined=draft('DSA especially AVL and Red-Black trees',{difficulties:['Red-Black deletion']});
 assert.equal(combined[0].title,'Binary search trees');
 assert.equal(combined[1].title,'Red-Black deletion');
 assert.deepEqual(new Set(combined.map(l=>l.title)),new Set(['Binary search trees','AVL rotations','Red-Black insertion','Red-Black deletion',
  'AVL and Red-Black tradeoffs','AVL deletion and rebalancing','Repairing a bent AVL insertion path']));
 for(const topic of ['DSA','Python','DBMS','quantum computing'])assert.ok(draft(topic).every(l=>!l.ungraded));
 assert.deepEqual(draft('Python',{syllabus:'A topic from my notes\nFunctions'}).map(l=>[l.title,Boolean(l.ungraded)]),
  [['Functions',false],['A topic from my notes',true]]);
 assert.ok(draft('Python for machine learning').every(l=>l.ungraded));
});

test('an attached chapter provides a traceable optional reading without creating a graded claim',()=>{
 const topic='Network congestion control';
 const prose='A sender adjusts its sending window after receiving signals about network conditions. A growing queue increases delay and can eventually cause loss. Compare the observations across several round trips before drawing a conclusion.';
 const request={topic,level:'Starting out',minutes:25,sources:[{label:'Private textbook',text:'1. '+topic+'\n'+prose+'\n2. Address translation\nUnrelated chapter.'}]};
 const lesson=makeCourseDraft(request).course.modules[0].lessons[0];
 assert.equal(lesson.body,prose);
 assert.equal(lesson.citation,'Private textbook · line 1');
 assert.ok(lesson.ungraded);
 assert.match(lesson.quiz.explanation,/does not earn mastery/);
 const ambiguous=makeCourseDraft({...request,sources:[...request.sources,{label:'Another book',text:request.sources[0].text}]}).course.modules[0].lessons[0];
 assert.match(ambiguous.body,/Outline only/);
});

test('imported reading spans page markers and does not mistake a bullet outline for prose',()=>{
 const topic='Network congestion control';
 const passage='A sender adjusts its sending window after receiving signals about network conditions and estimates the risk of packet loss.';
 const lessonFor=text=>makeCourseDraft({topic,level:'Starting out',minutes:25,
  sources:[{label:'Textbook',text}]}).course.modules[0].lessons[0];
 const chapter=lessonFor('[Page 3]\n1. '+topic+'\nCongestion changes delivery.\n[Page 4]\n'+passage+'\n2. Network addresses\nUnrelated passage.');
 assert.match(chapter.body,/Congestion changes delivery/);
 assert.ok(chapter.body.includes(passage));
 assert.doesNotMatch(chapter.body,/Unrelated|\[Page/);
 assert.equal(chapter.citation,'Textbook · pages 3–4');
 assert.ok(chapter.ungraded);
 const outline=lessonFor('1. '+topic+'\n- Analyze factors influencing changes to network throughput and delay over time.\n- Compare different transport mechanisms and limitations under congestion in real networks.');
 assert.match(outline.body,/Outline only/);
 const shortSentences='Queues grow when input exceeds output capacity. Rising delay can indicate a growing queue. A sender observes feedback and adjusts its window. Compare results across multiple round trips.';
 const bounded=lessonFor('[Page 3]\n1. '+topic+'\n'+shortSentences+'\n[Page 4]\n'+(passage+' ').repeat(50));
 assert.ok(bounded.body.startsWith(shortSentences));
 assert.ok(bounded.body.length<=2200);
 assert.match(bounded.citation,/pages 3–4/);
});
