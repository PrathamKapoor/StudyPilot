import { interpretStudyRequest, starterTopics } from '../webchat/src/study-intent.js';
import { useEffect, useState, type ComponentType, type FormEvent, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { ArrowRight, BookOpen, GraduationCap, MessageSquare, Paperclip, PanelLeft, Plus, Search, Settings, SlidersHorizontal } from 'lucide-react';
import katex from 'katex';
import Grainient from '../webchat/src/react-bits/Grainient';
import DarkVeil from '../webchat/src/react-bits/DarkVeil';
import SpotlightCard from '../webchat/src/react-bits/SpotlightCard';
import VendorAnimatedList from '../webchat/src/react-bits/AnimatedList';
import VendorStepper, { Step as VendorStep } from '../webchat/src/react-bits/Stepper';

type Thread = { id: string; title: string; courseId: string | null; archived: boolean; updated: number; turns: { text: string }[] };
type DraftInput = { topic: string; goal: string; level: string; minutes: number; deadline: string; syllabus: string; syllabusName: string };
type Syllabus = { name: string; text: string; truncated?: boolean };
type ShelfItem = { id: string; title: string };
const AnimatedList = VendorAnimatedList as unknown as ComponentType<{
  items: ShelfItem[]; initialSelectedIndex: number; onItemSelect: (item: ShelfItem) => void;
  width: string; maxHeight: string; animation: string; gap: number; radius: number; frame: boolean;
  showGradients: boolean; selectOnHover: boolean; displayScrollbar: boolean;
  ariaLabel: string;
  renderItem: (item: ShelfItem) => ReactNode;
}>;
const Stepper = VendorStepper as unknown as ComponentType<{
  children: ReactNode; step: number; onStepChange: (step: number) => void;
  onFinalStepCompleted: () => void; linear: boolean; frame: boolean; width: string;
  accentColor: string; completeButtonText: string; nextButtonProps: { disabled: boolean };
}>;
const Step = VendorStep as ComponentType<{ children: ReactNode; title: string }>;
type PlannerProps = {
  initial: DraftInput;
  onChange: (value: DraftInput) => void;
  onDraft: (value: DraftInput) => Promise<void>;
  pickSyllabus: () => Promise<Syllabus | null>;
};

const palette = ['#0A0A0B', '#100d0c', '#20120c', '#46210b', '#794016'];
const iconSize = 16;

function Backdrop({ variant }: { variant: string }) {
  if (variant === 'veil') {
    return <DarkVeil color="#97420e" paused speed={0} grain={0.06} quality={0.5} mouseInteraction={false} intro={false} dpr={1} />;
  }
  return <Grainient style={undefined} colors={palette} type="radial" flow={0.84} scale={1.4} silk={0.28} grainAmount={0.062}
    speed={0} grainAnimated={false} interactive={false} clickSwirl={false} intro={false} dpr={1} />;
}

function ConversationShelf({ threads, active, onOpen }: { threads: Thread[]; active?: string; onOpen: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(preference.matches);
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);
  const term = query.trim().toLocaleLowerCase();
  const items = threads.filter(thread => !thread.archived && (thread.title.toLocaleLowerCase().includes(term)
    || thread.turns.some(turn => turn.text.toLocaleLowerCase().includes(term))))
    .sort((left, right) => right.updated - left.updated).map(thread => ({ id: thread.id, title: thread.title }));
  const selection = items.findIndex(item => item.id === active);
  return <>
    <label className="shelf-search"><Search size={15} aria-hidden="true" />
      <input id="conversation-search" type="search" aria-label="Search conversations" placeholder="Search conversations" value={query}
        onChange={event => setQuery(event.target.value)} />
    </label>
    <h2>Recent conversations</h2>
    {items.length ? <AnimatedList key={`${query}:${active}`} items={items} initialSelectedIndex={selection}
      onItemSelect={(item: { id: string }) => onOpen(item.id)} width="100%" maxHeight="100%" animation={reduced ? 'none' : 'slide'}
      gap={2} radius={7} frame={false} showGradients={false} selectOnHover={false} displayScrollbar={false} ariaLabel="Recent conversations"
      renderItem={(item: { title: string }) => <><MessageSquare size={14} aria-hidden="true" /><span className="shelf-title">{item.title}</span></>} />
      : <p className="shelf-empty">{term ? 'No matching conversations' : 'New chats will appear here.'}</p>}
  </>;
}

function ChatStart({ name, academic, lesson, due, today, exams, onContinue, onPlan, onRevision, onFocus, onSemester, onOnce }: {
  name: string; academic: string; lesson?: string; due: number; today: string[]; exams: string[]; onContinue: () => void; onPlan: () => void;
  onRevision: () => void; onFocus: () => void; onSemester: () => void; onOnce: () => void;
}) {
  return <section className="chat-start" aria-labelledby="home-heading">
    <span className="hero-mark" aria-hidden="true"><GraduationCap size={28} strokeWidth={1.6} /></span>
    <h1 id="home-heading">Welcome, {name}.</h1>
    <p>{academic || 'Your learning workspace'}</p>
    {lesson && <div><button type="button" className="primary" onClick={onContinue}>Continue learning · {lesson}</button></div>}
    <div className="start-actions">
      <SpotlightCard style={undefined} className="start-card" spotlightColor="#FF6B00" flare={false} proximity={0}>
        <button type="button" onClick={onPlan}><BookOpen size={iconSize} /> Plan a course</button>
      </SpotlightCard>
      <SpotlightCard style={undefined} className="start-card" spotlightColor="#FF6B00" flare={false} proximity={0}>
        <button type="button" onClick={onOnce}><MessageSquare size={iconSize} /> One-time learning</button>
      </SpotlightCard>
      <SpotlightCard style={undefined} className="start-card" spotlightColor="#FF6B00" flare={false} proximity={0}>
        <button type="button" onClick={onRevision}>Quick revision{due > 0 ? ' · ' + due + ' due' : ''}</button>
      </SpotlightCard>
      <SpotlightCard style={undefined} className="start-card" spotlightColor="#FF6B00" flare={false} proximity={0}>
        <button type="button" onClick={onFocus}>Focus session</button>
      </SpotlightCard>
      <SpotlightCard style={undefined} className="start-card" spotlightColor="#FF6B00" flare={false} proximity={0}>
        <button type="button" onClick={onSemester}>My semester</button>
      </SpotlightCard>
    </div>
    {today.length > 0 && <section aria-label="Today's study plan">
      <h2>Today’s study plan</h2><ul>{today.map(item => <li key={item}>{item}</li>)}</ul>
    </section>}
    {exams.length > 0 && <section aria-label="Upcoming examinations">
      <h2>Upcoming examinations</h2><ul>{exams.map(item => <li key={item}>{item}</li>)}</ul>
    </section>}
  </section>;
}

function Planner({ initial, onChange, onDraft, pickSyllabus }: PlannerProps) {
  const [answers, setAnswers] = useState(initial);
  const [step, setStep] = useState(initial.topic ? 2 : 1);
  const [advanced, setAdvanced] = useState(Boolean(initial.syllabus && initial.goal && !initial.syllabusName));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const questions = ['What would you like to learn?', 'How much experience do you have?', 'How much time can you study each day?', 'Is there a deadline to work toward?', 'Do you have a syllabus to follow?'];
  function edit(patch: Partial<DraftInput>) {
    const next = { ...answers, ...patch };
    setAnswers(next);
    onChange(next);
  }
  async function pick() {
    try {
      const material = await pickSyllabus();
      if (material) {
        edit({ syllabus: material.text, syllabusName: material.name.slice(0, 150) });
        setError(material.truncated ? 'The preview shows the first part of this document.' : '');
      }
    } catch (reason) { setError((reason as Error).message); }
  }
  async function build(event?: FormEvent) {
    event?.preventDefault();
    if (!answers.topic.trim() || busy || answers.minutes < 5 || answers.minutes > 120) return;
    setBusy(true);
    setError('');
    try { await onDraft(answers); }
    catch (reason) { setError((reason as Error).message); setBusy(false); }
  }
  const fields = [
    <label key="topic">Subject or topic<input id="topic" value={answers.topic} maxLength={100} required placeholder="e.g. Learn how AVL trees stay balanced" onChange={event => edit({ topic: event.target.value })} /></label>,
    <label key="level">Experience<select aria-label="Experience" value={answers.level} onChange={event => edit({ level: event.target.value })}><option>Starting out</option><option>Some experience</option><option>Reviewing</option></select></label>,
    <label key="time">Minutes per day<input type="number" value={answers.minutes || ''} min={5} max={120} required onChange={event => edit({ minutes: Number(event.target.value) })} /></label>,
    <label key="date">Target date (optional)<input type="date" value={answers.deadline} onChange={event => edit({ deadline: event.target.value })} /></label>,
    <div key="syllabus" className="syllabus-input"><label>Syllabus outline (optional)<textarea value={answers.syllabus} maxLength={16000} rows={3} placeholder="Paste a topic or section on each line" onChange={event => edit({ syllabus: event.target.value })} /></label><button type="button" className="quiet icon-button" onClick={pick}><Paperclip size={iconSize} /> Choose syllabus file</button></div>,
  ];
  return <div className="planning-conversation">
    {answers.topic && step > 1 && <div className="planning-answer"><span>You</span>{answers.topic}</div>}
    <div className="planning-turn">
      <div className="planning-speaker"><span className="pip-dot" /> Pip</div>
      {!advanced && <>
        <h2>{questions[step - 1]}</h2>
        <Stepper step={step} onStepChange={setStep} onFinalStepCompleted={build} linear={!answers.topic.trim()} frame={false} width="100%" accentColor="#FF6B00"
          completeButtonText="Review course draft" nextButtonProps={{ disabled: busy || (step === 1 && !answers.topic.trim()) || (step === 3 && (answers.minutes < 5 || answers.minutes > 120)) }}>
          {fields.map((field, index) => <Step key={field.key} title={['Topic', 'Experience', 'Time', 'Deadline', 'Syllabus'][index]}>{field}</Step>)}
        </Stepper>
      </>}
      <button type="button" className="quiet icon-button advanced-toggle" aria-expanded={advanced} onClick={() => setAdvanced(!advanced)}>
        <SlidersHorizontal size={iconSize} /> {advanced ? 'Use guided planning' : 'Advanced settings'}
      </button>
      {advanced && <form className="advanced-planner" onSubmit={build}>
        <div className="field-grid">{fields.slice(0, 4)}
          <label className="full">Learning goal or exam<input value={answers.goal} maxLength={300} onChange={event => edit({ goal: event.target.value })} /></label>
          <div className="full">{fields[4]}</div>
        </div>
        <button className="primary icon-button" disabled={busy || !answers.topic.trim()}>Review course draft <ArrowRight size={iconSize} /></button>
      </form>}
      {error && <p role="alert" className="error">{error}</p>}
    </div>
  </div>;
}

const roots = new Map<HTMLElement, Root>();
function mount(element: HTMLElement, child: React.ReactNode) {
  let root = roots.get(element);
  if (!root) { root = createRoot(element); roots.set(element, root); }
  root.render(child);
}
function unmount(element: HTMLElement) {
  roots.get(element)?.unmount();
  roots.delete(element);
}

const icons = { book: BookOpen, chat: MessageSquare, panel: PanelLeft, plus: Plus, settings: Settings, arrow: ArrowRight };
Object.assign(window, {
  StudyVisuals: {
    interpretStudyRequest, starterTopics,
    backdrop: (element: HTMLElement, variant: string) => mount(element, <Backdrop variant={variant} />),
    shelf: (element: HTMLElement, props: React.ComponentProps<typeof ConversationShelf>) => mount(element, <ConversationShelf {...props} />),
    start: (element: HTMLElement, props: React.ComponentProps<typeof ChatStart>) => mount(element, <ChatStart {...props} />),
    planner: (element: HTMLElement, props: PlannerProps) => mount(element, <Planner {...props} />),
    icons: () => document.querySelectorAll<HTMLElement>('[data-icon]').forEach(element => {
      const Icon = icons[element.dataset.icon as keyof typeof icons];
      if (Icon) mount(element, <Icon size={iconSize} aria-hidden="true" />);
    }),
    math: (element: HTMLElement, expression: string, displayMode: boolean) => katex.render(expression, element, {
      displayMode, throwOnError: false, trust: false, maxExpand: 200, maxSize: 10, output: 'mathml',
    }),
    unmount,
  },
});
