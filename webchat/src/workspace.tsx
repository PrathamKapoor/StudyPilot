import { proposeOutlineEdit } from './outline-edits.js';
import { materializeHostedCourse } from './hosted-curriculum';
import { studentInference, StudentInferenceError } from './student-inference';
import {scopedKey} from './learner.js';
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowRight, BookOpen, GraduationCap, MessageSquare, Search, SlidersHorizontal } from 'lucide-react';
import katex from 'katex';
import Grainient from './react-bits/Grainient';
import DarkVeil from './react-bits/DarkVeil';
import SpotlightCard from './react-bits/SpotlightCard';
import VendorList from './react-bits/AnimatedList';
import VendorStepper, { Step as VendorStep } from './react-bits/Stepper';
import { makeCourseDraft, planningOutline } from './planning';
import {flatten, makeDatedSchedule} from './curriculum.js';
import {coursePlanSummary} from './semester.js';
import {starterTopics} from './study-intent.js';

type ListItem = { id: string; title: string; updated: number };
type Answers = { topic: string; level: string; minutes: number; deadline: string; syllabus: string };
type LocalSource = {label:string;kind:string;text:string};
type LocalPin = {label:string;text:string};
type PublicIntent = {topic:string;level:string;sourceUrls?:string[]};
type Outline = {title:string;modules:{id:string;title:string;lessons:{id:string;title:string;minutes:number;objective:string}[]}[]};
type GeneratedModule = Parameters<typeof materializeHostedCourse>[1][number];
type HostedDraft = {intent:PublicIntent;outline:Outline;modules:GeneratedModule[];courseId:string};
type Draft = {
  unavailableFocus?: string[];
  sources?: LocalSource[];
  course: { id: string; title: string; description: string; category: string; modules: { title: string; lessons: { title: string; ungraded?:boolean; citation?:string; body?:string; example?:string; bodyCitations?:string[]; quiz?:{question:string; choices:string[]; correct:number; explanation:string} }[] }[] };
  budget: number;
  hasAuthoredLessons: boolean; duplicates?:number;
  extendHosted?: boolean;
  keepPlanner?: boolean;
};
const palette = ['#0A0A0B', '#120d0a', '#27150c', '#4e240c', '#874312'];
const today = () => new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0, 10);
const AnimatedList = VendorList as unknown as ComponentType<{
  items: ListItem[]; width: string; maxHeight: number; animation: string; frame: boolean; gap: number; radius: number;
  selectOnHover: boolean; showGradients: boolean; initialSelectedIndex: number; ariaLabel: string;
  onItemSelect: (entry: ListItem) => void; renderItem: (entry: ListItem) => ReactNode;
}>;
const Stepper = VendorStepper as unknown as ComponentType<{
  children: ReactNode; frame: boolean; width: string; step: number; onStepChange: (step: number) => void;
  onFinalStepCompleted: () => void; completeButtonText: string; accentColor: string; nextButtonProps: { disabled: boolean };
}>;
const Step = VendorStep as ComponentType<{ children: ReactNode; title: string }>;

export function mountBackdrop(node: HTMLElement) {
  const root = createRoot(node);
  return (variant: string, visible: boolean) => root.render(!visible ? null : variant === 'veil'
    ? <DarkVeil color="#8f3c12" paused speed={0} grain={0.06} quality={0.5} mouseInteraction={false} intro={false} dpr={1} />
    : <Grainient style={undefined} colors={palette} type="radial" flow={0.75} scale={1.25} silk={0.28}
        grainAmount={0.06} speed={0} grainAnimated={false} interactive={false} clickSwirl={false} intro={false} dpr={1} />);
}

export function mountWelcome(node: HTMLElement, plan: () => void, suggest: (prompt: string) => void, embedded: boolean) {
  createRoot(node).render(embedded ? <div className="lesson-welcome"><MessageSquare size={19} aria-hidden="true" />
    <h2>Ask Pip about this lesson</h2><p>Try a worked example or ask why a step matters.</p>
    <button className="secondary" onClick={() => suggest('Show me a worked example for this lesson.')}>Show an example</button></div>
    : <><span className="welcome-icon"><GraduationCap aria-hidden="true" size={29} strokeWidth={1.6} /></span>
      <h1>What do you want to learn?</h1><p>Plan a course, work through an idea, or practice with Pip.</p>
      <div className="welcome-actions">
        <SpotlightCard style={undefined} className="welcome-card" spotlightColor="#FF6B00" proximity={0} flare={false}>
          <button onClick={plan}><BookOpen size={16} /> Plan a course</button>
        </SpotlightCard>
        <SpotlightCard style={undefined} className="welcome-card" spotlightColor="#FF6B00" proximity={0} flare={false}>
          <button onClick={() => suggest('Help me understand ')}><MessageSquare size={16} /> Explore an idea</button>
        </SpotlightCard>
      </div></>);
}

export function mountHistory(node: HTMLElement, onOpen: (id: string) => void) {
  const root = createRoot(node);
  function History({ items, active, enabled }: { items: ListItem[]; active: string; enabled: boolean }) {
    const [search, setSearch] = useState('');
    const filtered = items.filter(item => item.title.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
    return <><label className="history-search"><Search size={15} aria-hidden="true" />
      <input id="thread-search" type="search" aria-label="Search conversations" placeholder="Search conversations" value={search} onChange={e => setSearch(e.target.value)} /></label>
      <h2>Recent conversations</h2>
      {filtered.length ? <AnimatedList key={`${active}:${search}`} items={filtered} width="100%" maxHeight={510}
        animation={matchMedia('(prefers-reduced-motion: reduce)').matches ? 'none' : 'slide'} frame={false} gap={3} radius={7} selectOnHover={false} showGradients={false}
        initialSelectedIndex={filtered.findIndex(item => item.id === active)} ariaLabel="Recent conversations" onItemSelect={item => onOpen(item.id)}
        renderItem={item => <><MessageSquare size={14} aria-hidden="true" /><span>{item.title}</span></>} />
        : <p className="hint">{search ? 'No matching conversations.' : enabled ? 'Saved chats will appear here.' : 'Chats stay in this tab. Turn on history in Settings to keep them.'}</p>}</>;
  }
  return (items: ListItem[], active: string, enabled: boolean) => root.render(<History items={items} active={active} enabled={enabled} />);
}

import {academicMemoryPacket, currentLearnerContextOwner, localLearnerContext} from './learner-context.js';
import {findRelatedLearningMemories} from './semantic-memory.js';

const draftKey = scopedKey('studypilot-web-planning-v1');
const defaults: Answers = { topic: '', level: 'Starting out', minutes: 25, deadline: '', syllabus: '' };
function savedDraft() {
  try {
    const value = JSON.parse(localStorage.getItem(draftKey) || 'null');
    if (value && Date.now() - value.updated < 7 * 86400000 && typeof value.answers?.topic === 'string' && typeof value.answers?.syllabus === 'string') return value;
    localStorage.removeItem(draftKey);
  } catch { /* Storage may be unavailable. */ }
  return null;
}

function Planner({ topic, original, onClose }: { topic: string; original: string; onClose: () => void }) {
  const [stored] = useState(savedDraft);
  const revision = useRef(stored?.updated);
  function checkRevision(){
    if(savedDraft()?.updated!==revision.current)throw Error('This draft changed in another tab. Reopen the planner.');
  }
  function removeSaved(){
    checkRevision();
    localStorage.removeItem(draftKey);
    revision.current=undefined;
  }
  const resume = stored && (!topic || stored.answers.topic.toLocaleLowerCase() === topic.toLocaleLowerCase());
  const quickOutline = Boolean(original && /\b(?:especially|focusing on|focus on|with emphasis on)\b/i.test(topic));
  const [context] = useState(() => academicMemoryPacket(localLearnerContext(), 'planner', topic));
  const practice = context.memories.filter(memory => memory.kind === 'difficulty');
  const [memoryStatus, setMemoryStatus] = useState('');
  const [related, setRelated] = useState<{topic:string; kind:string}[]>([]);
  const [searchingMemories, setSearchingMemories] = useState(false);
  const memoryRequest = useRef(0);
  const [memoryRevision, setMemoryRevision] = useState(0);
  const practiceLines = useRef(quickOutline && !resume
    ? practice.map(memory => 'Guided practice with ' + memory.topic) : []);
  const suggestedMinutes = useRef(resume ? undefined : context.preferences.dailyMinutes);
  const personalizeOutline = useRef(quickOutline && !resume);
  const [answers, setAnswers] = useState<Answers>(() => resume ? stored.answers : {
    ...defaults, minutes: context.preferences.dailyMinutes ?? defaults.minutes, topic, syllabus: quickOutline ? [planningOutline(topic)||starterTopics(topic),
      ...practice.map(memory => 'Guided practice with ' + memory.topic)].join('\n') : '',
  });
  const [step, setStep] = useState(() => resume ? stored.step : topic ? 2 : 1);
  const [remember, setRemember] = useState(Boolean(resume));
  const [priorTopic, setPriorTopic] = useState<string>(resume?'':stored?.answers.topic||'');
  function deletePrior(){
    try{
      if(savedDraft()?.answers.topic!==priorTopic)throw Error();
      removeSaved();
      setPriorTopic('');
    }catch{setError('Could not delete the earlier draft. Check storage or reload.')}
  }
  const [sources] = useState(() => {
    const detail: { label:string; text:string; kind:string }[] = [];
    document.dispatchEvent(new CustomEvent('studypilot:sources',{detail}));
    return detail;
  });
  const [chosen, choose] = useState<number[]>([]);
  const selected = sources.filter((_,i)=>chosen.includes(i));
  const [advanced, setAdvanced] = useState(quickOutline);
  const [draft, setDraft] = useState<Draft>();
  const [outlineEdit,setOutlineEdit] = useState<ReturnType<typeof proposeOutlineEdit>>();
  const [undoOutline,setUndoOutline] = useState<{before:Answers; after:Answers}>();
  useEffect(() => {
    const clear = (event: Event) => {
      if (event instanceof StorageEvent && event.key &&
          event.key !== 'studypilot-current-learner' && !event.key.startsWith('studypilot-context-revision:')) return;
      memoryRequest.current++;
      setRelated([]);
      setMemoryStatus('');
      setSearchingMemories(false);
      const lines = new Set(practiceLines.current);
      const previousMinutes = suggestedMinutes.current;
      practiceLines.current = [];
      suggestedMinutes.current = undefined;
      if (lines.size || previousMinutes !== undefined) {
        setAnswers(current => ({...current,
          minutes: current.minutes === previousMinutes ? defaults.minutes : current.minutes,
          syllabus: current.syllabus.split('\n').filter(line => !lines.has(line)).join('\n')}));
        setDraft(undefined);
        setOutlineEdit(undefined);
        setUndoOutline(undefined);
      }
      setMemoryRevision(value => value + 1);
    };
    window.addEventListener('storage', clear);
    document.addEventListener('studypilot:learner-context-changed', clear);
    return () => {
      memoryRequest.current++;
      window.removeEventListener('storage', clear);
      document.removeEventListener('studypilot:learner-context-changed', clear);
    };
  }, []);
  useEffect(() => {
    if (!personalizeOutline.current || !currentLearnerContextOwner() || !answers.topic) return;
    let active = true;
    const objective = answers.topic;
    void findRelatedLearningMemories(objective, 'planner').then(result => {
      if (!active || !personalizeOutline.current) return;
      const existing = new Set(practiceLines.current);
      const added = result.filter(memory => memory.kind === 'difficulty')
        .map(memory => 'Guided practice with ' + memory.topic)
        .filter(line => !existing.has(line));
      if (!added.length) return;
      practiceLines.current.push(...added);
      setAnswers(current => current.topic === objective
        ? {...current, syllabus: [...new Set([...current.syllabus.split('\n'), ...added])].filter(Boolean).join('\n')}
        : current);
    });
    return () => { active = false; };
  }, [answers.topic, memoryRevision]);
  const [editRequest,setEditRequest] = useState('');
  const [error, setError] = useState('');
  const [online, setOnline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [publicTopic, setPublicTopic] = useState('');
  const [publicUrls,setPublicUrls] = useState('');
  const [hosted,setHosted] = useState<HostedDraft | undefined>(() => resume ? stored.hosted : undefined);
  const [progress,setProgress] = useState('');
  const [retryUntil,setRetryUntil] = useState(0);
  useEffect(() => {
    if(!retryUntil)return;
    const timer=window.setTimeout(()=>setRetryUntil(0),Math.max(0,retryUntil-Date.now()));
    return ()=>window.clearTimeout(timer);
  }, [retryUntil]);
  function showOnlineFailure(problem: unknown) {
    if(problem instanceof StudentInferenceError && problem.retryAfterSeconds) {
      setRetryUntil(Date.now()+problem.retryAfterSeconds*1000);
    }
    setError((problem as Error).message);
  }
  const nextModule=hosted?.outline.modules[hosted.modules.length];
  const moduleInput=hosted&&nextModule?{...hosted.intent,moduleId:nextModule.id,outline:hosted.outline}:null;

  async function findMemories() {
    const requestId = ++memoryRequest.current;
    const objective = answers.topic;
    setSearchingMemories(true);
    setRelated([]);
    setMemoryStatus('Checking approved memories on this device.');
    const result = await findRelatedLearningMemories(objective, 'planner');
    if (requestId !== memoryRequest.current) return;
    setRelated(result);
    setSearchingMemories(false);
    setMemoryStatus(result.length ? 'Related approved memories' : 'No related approved memories found.');
  }

  const level = answers.level === 'Reviewing' ? 'review' : answers.level === 'Some experience' ? 'intermediate' : 'beginner';
  const urls = publicUrls.trim().split(/\s+/).filter(Boolean);
  const outlineInput: PublicIntent = {topic:publicTopic.trim(),level,...(urls.length ? {sourceUrls:urls} : {})};
  const levelLabel = {review:'Reviewing',intermediate:'Some experience',beginner:'Starting out'}[level];
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  async function onlineOutline() {
    if (busy || request.current || retryUntil > Date.now() || !outlineInput.topic || urls.length > 3) return;
    try { if(remember)checkRevision(); }
    catch(problem){setError((problem as Error).message);return}
    const intent = outlineInput;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError('');
    setProgress('Requesting online outline…');
    try {
      const { events, result } = await studentInference('outline', intent, { signal: controller.signal });
      const outline = events.find(event => event.type === 'outline')?.data.draft;
      if (controller.signal.aborted) return;
      if (!outline?.modules?.length) throw Error('No complete outline was received.');
      const titles: string[] = outline.modules.flatMap((module: { lessons: { title: string }[] }) => module.lessons.map(lesson => lesson.title));
      const next = outline.modules.every((row: {id?:string})=>typeof row.id==='string')
        ? {intent,outline,modules:[],courseId:'hosted-'+crypto.randomUUID()} : undefined;
      const syllabus = titles.join('\n');
      edit({ syllabus }, true, next);
      setHosted(next);
      setAdvanced(true);
      setOnline(false);
      setProgress(result.provisional ? 'Provisional outline ready. Review it while we look for evidence for individual lessons.' : result.provider ? 'Online outline added. Review it before building your course.' :
        'StudyPilot library outline added. Review it before building your course.');
    } catch (problem) {
      if (controller.signal.aborted) setProgress('Outline request stopped.');
      else {
        setProgress('');
        showOnlineFailure(problem);
      }
    } finally {
      request.current = null;
      setBusy(false);
    }
  }
  async function generateModule() {
    if(!hosted||!moduleInput||busy||request.current||retryUntil>Date.now())return;
    if(navigator.locks) {
      return navigator.locks.request(draftKey + ':generation', {ifAvailable:true}, async lock => {
        if(!lock){setError('A module is already being generated in another tab.');return}
        await requestModule();
      });
    }
    await requestModule();
  }
  async function requestModule() {
    if(!hosted||!moduleInput||request.current)return;
    try { if(remember)checkRevision(); }
    catch(problem){setError((problem as Error).message);return}
    const controller=new AbortController();
    request.current=controller;
    setBusy(true);
    setError('');
    setProgress('Finding public evidence and drafting '+nextModule?.title+'…');
    try{
      const {events,result}=await studentInference('module',moduleInput,{signal:controller.signal});
      if(controller.signal.aborted)return;
      const generated=events.find(e=>e.type==='module')?.data.draft;
      if(!result.provider||generated?.moduleId!==moduleInput.moduleId)throw Error('No complete online module was received.');
      const sources=events.filter(e=>e.type==='source').map(e=>e.data);
      const next={...hosted,modules:[...hosted.modules,{draft:generated,sources}]};
      materializeHostedCourse(next.outline,next.modules,answers,next.courseId);
      setHosted(next);
      setProgress('Module ready for review.');
      if(remember)save(answers,step,true,next);
    }catch(problem){
      if (controller.signal.reason === 'preferences-changed') return;
      setProgress(controller.signal.aborted?'Generation stopped. Completed modules are still here.':
        remember&&savedDraft()?.hosted ? 'Your course draft is saved on this device. Resume generation later.' :
          'Your course draft is still open. Save it on this device to resume later.');
      if(!controller.signal.aborted)showOnlineFailure(problem);
    }finally{request.current=null;setBusy(false)}
  }
  function reviewHosted() {
    if(!hosted||!valid)return;
    try{
      const remaining=hosted.modules.length<hosted.outline.modules.length;
      if(remaining&&!remember)throw Error('Turn on local draft saving before opening a partly generated course.');
      const ready=materializeHostedCourse(hosted.outline,hosted.modules,answers,hosted.courseId);
      if(ready.sources.length+selected.length>20)throw Error('Select fewer local attachments to fit the course limit.');
      setDraft({...ready,sources:[...ready.sources,...selected],extendHosted:true,keepPlanner:remaining});
      setError('');
    }catch(problem){setError((problem as Error).message)}
  }
  const labels = ['Topic', 'Experience', 'Availability', 'Deadline', 'Syllabus'];
  const questions = ['What would you like to learn?', 'How much experience do you have?', 'How much time can you study each day?', 'Is there a deadline?', 'Do you have a syllabus to follow?'];
  function save(next: Answers, at: number, enabled: boolean, generation: HostedDraft | null = hosted ?? null) {
    try {
      checkRevision();
      if (enabled) {
        const updated=Math.max(Date.now(), (revision.current || 0) + 1);
        const syllabus = next.syllabus.split('\n').filter(line => !practiceLines.current.includes(line)).join('\n');
        const minutes = next.minutes === suggestedMinutes.current ? defaults.minutes : next.minutes;
        localStorage.setItem(draftKey, JSON.stringify({ answers: {...next, syllabus, minutes}, step: at, updated,
          ...(generation ? {hosted:generation} : {}) }));
        revision.current=updated;
      } else if(remember) removeSaved();
    } catch { setError('The browser could not save this draft.'); }
  }
  function edit(patch: Partial<Answers>, fromOnlineOutline = false, generated?: HostedDraft) {
    if (patch.minutes !== undefined) suggestedMinutes.current = undefined;
    if (patch.topic !== undefined || patch.syllabus !== undefined) personalizeOutline.current = false;
    if (patch.topic !== undefined && patch.topic !== answers.topic) {
      memoryRequest.current++;
      setRelated([]);
      setMemoryStatus('');
      setSearchingMemories(false);
    }
    const invalidates = !fromOnlineOutline && (['topic','level','syllabus'] as const)
      .some(key=>patch[key] !== undefined && patch[key] !== answers[key]);
    if (invalidates) {
      request.current?.abort('preferences-changed');
      if (hosted) {
        setHosted(undefined);
        setProgress('Planning preferences changed. Request a new online outline before generating modules.');
      }
    }
    const next = { ...answers, ...patch };
    if (patch.topic !== undefined && patch.topic !== answers.topic) {
      next.syllabus = next.syllabus.split('\n').filter(line => !practiceLines.current.includes(line)).join('\n');
      practiceLines.current = [];
    }
    setAnswers(next);
    if(remember && resume && patch.topic!==undefined && next.topic!==stored?.answers.topic){
      setPriorTopic(stored.answers.topic); setRemember(false);return;
    }
    save(next, step, remember, fromOnlineOutline ? generated ?? null : invalidates ? null : hosted ?? null);
  }
  const valid = Boolean(answers.topic.trim() && Number.isInteger(answers.minutes) && answers.minutes >= 5 && answers.minutes <= 120);
  function build() {
    personalizeOutline.current = false;
    try {
      const lines=answers.syllabus.split('\n').filter(line=>!practiceLines.current.includes(line));
      const syllabus=lines.join('\n');
      const generatedOutline=quickOutline && (syllabus===planningOutline(answers.topic)||syllabus===starterTopics(answers.topic));
      const difficulties=practiceLines.current.map(line=>line.slice('Guided practice with '.length));
      setDraft(makeCourseDraft({...answers,syllabus,sources:selected,generatedOutline,difficulties}));
      setError('');
    }
    catch (reason) { setError((reason as Error).message); }
  }
  async function approve() {
    if (!draft?.course.title.trim()) return;
    const approvedDraft=draft;
    const approvedRevision=revision.current;
    const learnerScope=()=>{
      try{
        const key='studypilot-current-learner';
        return JSON.stringify([localStorage.getItem(key),sessionStorage.getItem(key)]);
      }catch{return ''}
    };
    const scope=learnerScope();
    const stillCurrent=()=>learnerScope()===scope&&(!remember||savedDraft()?.updated===approvedRevision);
    const staleMessage='The learner or saved draft changed. Reopen the planner to review before approving.';
    const transferDetail=()=>{
      const sources=approvedDraft.sources??selected;
      const pins: LocalPin[]=[];
      document.dispatchEvent(new CustomEvent('studypilot:collect-pins',{detail:{sources,pins}}));
      return {...approvedDraft,remember,sources,pins,accepted:false,error:''};
    };
    setProgress('Opening approved course…');
    setError('');
    try {
      if(remember)checkRevision();
      const id=crypto.randomUUID();
      const child=window.open('/course.html#transfer-'+id,'_blank');
      if(!child){
        const response=await fetch('/course.html',{redirect:'error'});
        if(!response.ok)throw Error('Course unavailable');
        const html=await response.text();
        if(!html.includes('/dist/course.js'))throw Error('Course unavailable');
        if(!stillCurrent()){setProgress('');setError(staleMessage);return;}
        const detail={...transferDetail(),sameTab:true};
        // Reuse the same in-memory transfer contract. No draft in storage or the URL.
        history.replaceState(null,'','/course.html#transfer-'+id);
        window.dispatchEvent(new Event('studypilot:leave'));
        document.open();
        document.write(html.replaceAll('.js">','.js?view='+id+'">'));
        window.addEventListener('load',()=>setTimeout(()=>{
          if(!stillCurrent()){
            const notice=document.createElement('p');
            notice.textContent=staleMessage;
            document.body.replaceChildren(notice);
            document.body.hidden=false;
            return;
          }
          document.dispatchEvent(new CustomEvent('studypilot:transfer',{detail}));
          if(detail.accepted&&remember&&!approvedDraft.keepPlanner&&savedDraft()?.updated===revision.current)removeSaved();
        },0),{once:true});
        document.close();
        return;
      }
      // Keep the draft in this tab. The same-origin player signals readiness
      // synchronously so background-tab message throttling cannot lose the request.
      const ready='studypilot:ready-'+id;
      const timer=setTimeout(()=>{
        window.removeEventListener(ready,receive);
        setProgress('');
        setError('Course did not open. Your draft remains here.');
      },30000);
      function receive(event:Event){
        if(!child||child.closed||(event as CustomEvent).detail!==child||
           child.location.origin!==location.origin||child.location.pathname!=='/course.html'||
           child.location.hash!=='#transfer-'+id)return;
        clearTimeout(timer);
        window.removeEventListener(ready,receive);
        if(!stillCurrent()){child.close();setProgress('');setError(staleMessage);return;}
        const detail=transferDetail();
        child.document.dispatchEvent(new CustomEvent('studypilot:transfer',{detail}));
        if(!detail.accepted){child.close();setProgress('');setError(detail.error||'Course transfer failed. Review the draft.');return}
        if(remember&&!approvedDraft.keepPlanner)try{removeSaved()}catch{setError('Could not remove the saved draft.')}
        onClose();
      }
      window.addEventListener(ready,receive);
    } catch { setProgress(''); setError('This browser blocked the course handoff.'); }
  }
  const fields = [
    <label key="topic">Learning topic<input aria-label="Learning topic" value={answers.topic} maxLength={100} onChange={e => edit({ topic: e.target.value })} /></label>,
    <label key="level">Experience<select aria-label="Experience" value={answers.level} onChange={e => edit({ level: e.target.value })}><option>Starting out</option><option>Some experience</option><option>Reviewing</option></select></label>,
    <label key="minutes">Minutes per day<input aria-label="Minutes per day" type="number" min={5} max={120} value={answers.minutes || ''} onChange={e => edit({ minutes: Number(e.target.value) })} /></label>,
    <label key="deadline">Target date (optional)<input aria-label="Target date" type="date" min={today()} value={answers.deadline} onChange={e => edit({ deadline: e.target.value })} /></label>,
    <label key="syllabus">Syllabus outline (optional)<textarea aria-label="Syllabus outline" maxLength={4000} rows={4} placeholder="One topic or section per line" value={answers.syllabus} onChange={e => edit({ syllabus: e.target.value })} /></label>,
  ];
  const draftFeasibility = draft && answers.deadline
    ? makeDatedSchedule(flatten(draft.course),draft.budget,{}, {deadline:answers.deadline}).feasibility : undefined;
  return <section className="web-planner" aria-label="Course planning">
    <button className="quiet" onClick={onClose}>Back to chat</button>
    {answers.topic && <p className="planning-response"><small>You</small>{original || answers.topic}</p>}
    <div className="web-plan-turn"><span className="planning-pip">Pip</span>
      {draft ? <><h2>Review your curriculum</h2><p>{draft.course.modules.length} {draft.course.modules.length === 1 ? "module" : "modules"} · {draft.budget} minutes per day</p><p className="hint">{draft.sources ? 'Online lessons and checkpoints. Inspect every explanation and citation before approval.' : draft.hasAuthoredLessons ? 'Ready to study. Planned entries and ungraded readings are optional.' : draft.course.modules.some(module=>module.lessons.some(lesson=>lesson.citation)) ? 'Your imported readings are ready. Self-checks on these readings do not earn mastery.' : 'No lesson is available for this topic yet. Edit answers to attach source material, or try the course library.'}</p>
        {draft.unavailableFocus?.length ? <p className="hint">Attach a source to cover {draft.unavailableFocus.join(', ')}.</p> : null}
        {draftFeasibility && <p className="hint">{coursePlanSummary(draftFeasibility)}</p>}
        <label>Course title<input value={draft.course.title} maxLength={100} onChange={e => setDraft({ ...draft, course: { ...draft.course, title: e.target.value } })} /></label>
        {draft.course.modules.map((module, i) => <details key={i} open={i === 0}><summary>{module.title}</summary>
          <label>Module title<input value={module.title} maxLength={100} onChange={e => {
            const copy = structuredClone(draft); copy.course.modules[i].title = e.target.value; setDraft(copy);
          }} /></label>{module.lessons.map((lesson, j) => <div key={j}><label>Lesson {j + 1} · {lesson.ungraded?(lesson.citation?"Imported reading":"Planned"):lesson.citation||"Library"}<input value={lesson.title} maxLength={100} onChange={e => {
            const copy = structuredClone(draft); copy.course.modules[i].lessons[j].title = e.target.value; setDraft(copy);
          }} /></label>{(draft.sources || lesson.ungraded && lesson.citation) && <div><p>{lesson.body}</p><p>{lesson.example}</p>
          <p>{lesson.quiz?.question}</p><ol>{lesson.quiz?.choices.map((choice,k)=><li key={k}>{choice}{!lesson.ungraded&&k===lesson.quiz?.correct?' (answer)':''}</li>)}</ol>
          <p>{lesson.quiz?.explanation}</p><ul>{lesson.bodyCitations?.map(cite=><li key={cite}>{cite}</li>)}</ul></div>}</div>)}</details>)}
        <footer><button className="secondary" onClick={() => setDraft(undefined)}>Edit answers</button>
          {!draft.sources && (quickOutline || !draft.hasAuthoredLessons) && <button className="primary" onClick={() => {
            setDraft(undefined);setPublicTopic(answers.topic);setOnline(true);
          }}>Generate complete course</button>}
          <button className={quickOutline && !draft.sources ? "secondary" : "primary"} disabled={!draft.course.title.trim() || draft.course.modules.some(module => !module.title.trim() || module.lessons.some(lesson => !lesson.title.trim()))} onClick={approve}>Approve course in new tab <ArrowRight size={15} /></button></footer>
      </> : <>
        <h2>{advanced ? 'Planning preferences' : questions[step - 1]}</h2>
        {quickOutline && <p>Let’s plan a course on <strong>{answers.topic}</strong>. Review the provisional outline and adjust it to fit your goals.</p>}
        {practiceLines.current.some(line => answers.syllabus.split('\n').includes(line)) && <p>Added practice based on your approved learning memories. It stays in the local outline.</p>}
        {currentLearnerContextOwner() && answers.topic && <div>
          <button type="button" className="secondary" disabled={searchingMemories} onClick={findMemories}>Find related learning memories</button>
          <p role="status">{memoryStatus}</p>
          {related.length > 0 && <ul>{related.map((memory, index) => <li key={index}>{memory.topic}</li>)}</ul>}
        </div>}
        {quickOutline && !hosted && !online && <fieldset>
          <legend>Tell Pip what to change</legend>
          <label>Change this outline<input value={editRequest} maxLength={160} onChange={event => {
            setEditRequest(event.target.value);setOutlineEdit(undefined);
          }} placeholder="Add practice on AVL rotations"/></label>
          <button type="button" className="secondary" disabled={!editRequest.trim()} onClick={() => {
            const proposed=proposeOutlineEdit(editRequest,answers);
            setOutlineEdit(proposed);
            setError(proposed?'':'Name one outline topic to skip or practise, or specify minutes per day.');
          }}>Preview change</button>
          {outlineEdit && <>
            <ul>{outlineEdit.changes.map((change: string) => <li key={change}>{change}</li>)}</ul>
            <button type="button" className="primary" onClick={() => {
              const after={...answers,...outlineEdit.patch};
              setUndoOutline({before:answers,after});edit(outlineEdit.patch);setOutlineEdit(undefined);
            }}>Apply change</button>
            <button type="button" className="quiet" onClick={() => setOutlineEdit(undefined)}>Decline</button>
          </>}
          {undoOutline && Object.keys(answers).every(key => answers[key as keyof Answers] === undoOutline.after[key as keyof Answers]) &&
            <button type="button" className="quiet" onClick={() => {edit(undoOutline.before);setUndoOutline(undefined)}}>Undo change</button>}
        </fieldset>}
        {advanced ? <><div className="advanced-fields">{fields}</div><button className="primary" disabled={!valid} onClick={build}>Review course draft</button></>
          : <Stepper step={step} onStepChange={next => { setStep(next); save(answers, next, remember); }} onFinalStepCompleted={build}
            frame={false} width="100%" accentColor="#FF6B00" completeButtonText="Review course draft" nextButtonProps={{ disabled: !valid }}>
            {fields.map((field, index) => <Step key={labels[index]} title={labels[index]}>{field}</Step>)}
          </Stepper>}
        {!hosted && <button className="secondary" type="button" disabled={busy} onClick={() => { setPublicTopic(answers.topic); setOnline(!online); }}>Suggest an outline online</button>}
        {online && <fieldset><legend>Review public topic</legend>
          <p>StudyPilot sends the public topic, experience level and any public URLs listed below. It retrieves those URLs as possible sources and may send the reviewed topic to a public index to find references. Your syllabus text and private files stay on this device.</p>
          <label>Public topic<input value={publicTopic} maxLength={100} disabled={busy} onChange={e=>setPublicTopic(e.target.value)} /></label>
          <label>Public educational URLs (optional)<textarea rows={2} maxLength={2000} value={publicUrls} disabled={busy} onChange={e=>setPublicUrls(e.target.value)} /></label>
          <div role="group" aria-label="Outbound outline details">
            <p>Topic · {outlineInput.topic || 'Enter a topic'}</p>
            <p>Experience · {levelLabel}</p>
            {urls.length ? <ul>{urls.map((url,index)=><li className="gateway-input" key={index}>{url}</li>)}</ul> : <p>No public URLs included.</p>}
            {urls.length > 3 && <p role="alert">Choose up to three public URLs.</p>}
          </div>
          <button className="secondary" disabled={busy || !!retryUntil || !outlineInput.topic || urls.length > 3} onClick={onlineOutline}>Send reviewed topic</button>
          {busy && <button className="secondary" onClick={() => request.current?.abort()}>Stop outline request</button>}
        </fieldset>}
        {hosted && <fieldset><legend>Generate lessons from the public outline</legend>
          <p>{hosted.modules.length} of {hosted.outline.modules.length} modules generated. Local files are available to attach at approval.</p>
          {moduleInput && <>
            <p>Next module · {nextModule?.title}</p>
            <details><summary>Review exact module input</summary><pre className="hint gateway-input">{JSON.stringify(moduleInput,null,2)}</pre></details>
            <button className="secondary" disabled={busy||!!retryUntil} onClick={generateModule}>Generate reviewed module</button>
            {busy && <button className="secondary" onClick={()=>request.current?.abort()}>Stop module generation</button>}
          </>}
          {hosted.modules.length>0 && <button className="primary" disabled={!valid||busy} onClick={reviewHosted}>
            {nextModule ? 'Review available lessons' : 'Review complete online course'}</button>}
          {nextModule && hosted.modules.length>0 && <p>Save this draft on this device to study the available lessons and return for the next module.</p>}
          <button className="quiet" disabled={busy} onClick={()=>{if(remember)save(answers,step,true,null);setHosted(undefined);setProgress('')}}>Discard online generation</button>
        </fieldset>}
        {sources.length>0 && <fieldset><legend>Attach {selected.length} of {sources.length} local materials</legend>
          {sources.map((source,i)=><label key={i}><input type="checkbox" checked={chosen.includes(i)} onChange={e=>choose(e.target.checked?[...chosen,i]:chosen.filter(x=>x!==i))}/>{source.label}</label>)}
        </fieldset>}
        <button className="quiet planner-advanced"  onClick={() => setAdvanced(!advanced)}><SlidersHorizontal size={15} /> {advanced ? 'Use guided planning' : 'Advanced settings'}</button>
        {priorTopic && <p role="status">Previous draft saved separately · {priorTopic}. Saving here replaces it. <button className="quiet" onClick={deletePrior}>Delete previous draft</button></p>}
        <label className="checkbox-row"><input type="checkbox" checked={remember} onChange={e => {
          const enabled=e.target.checked;
          if(enabled && priorTopic && !confirm('Replace the previous saved draft?'))return;
          save(answers, step, enabled);setRemember(enabled);if(enabled)setPriorTopic('');
        }} /> Save this draft, approved course and selected extracts for 7 days since last save. Otherwise kept in memory until exit.</label>
      </>}
      <p className="planner-live-status" role="status" aria-live="polite" aria-atomic="true">{progress}</p>
      <p className="planner-live-status" role="alert" aria-atomic="true">{error}</p>
    </div>
  </section>;
}

export function mountPlanner(node: HTMLElement, onClose: () => void) {
  const root = createRoot(node);
  return (topic?: string, original = '') => root.render(topic === undefined ? null : <Planner key={topic + original} topic={topic} original={original} onClose={onClose} />);
}

export function renderReply(node: HTMLElement, source: string) {
  node.replaceChildren();
  for (const [index, block] of source.split('```').entries()) {
    if (!block.trim()) continue;
    const line = document.createElement(index % 2 ? 'pre' : 'p');
    if (index % 2) {
      const code = document.createElement('code'); code.textContent = block.trim(); line.append(code);
    } else for (const span of block.trim().split(/(\*\*[^*\n]+\*\*|`[^`\n]+`|\$[^$\n]{1,240}\$)/g)) {
      if (span.startsWith('**') && span.endsWith('**') && span.length > 4) {
        const term = document.createElement('strong'); term.textContent = span.slice(2, -2); line.append(term);
      } else if (span.startsWith('`') && span.endsWith('`') && span.length > 2) {
        const code = document.createElement('code'); code.textContent = span.slice(1, -1); line.append(code);
      } else if (span.startsWith('$') && span.endsWith('$') && span.length > 2) {
        const math = document.createElement('span');
        katex.render(span.slice(1, -1), math, { output: 'mathml', throwOnError: false, trust: false, maxExpand: 100 });
        line.append(math);
      } else line.append(document.createTextNode(span));
    }
    node.append(line);
  }
}
