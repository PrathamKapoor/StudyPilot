export type Level = 'beginner' | 'intermediate' | 'review';
export type Intent = { topic: string; level: Level };
export type LessonOutline = { id: string; title: string; objective: string; minutes: number };
export type ModuleOutline = { id: string; title: string; objective: string; requires: string[]; lessons: LessonOutline[] };
export type Outline = { title: string; modules: ModuleOutline[] };
export type Calculation = { operation: 'add' | 'subtract' | 'multiply' | 'divide'; left: number; right: number; result: number };
export type Citation = { sourceId: string; quote: string };
export type Assessment = {
  question: string; choices: string[]; correct: number; explanation: string; calculation: Calculation | null;
};
export type Source = {
  id: string; publisher: string; title: string; url: string; locator: string; excerpt: string;
  accessedAt: string; type: 'html' | 'text' | 'pdf'; usage: string; availability: 'retrieved';
};
export type Module = {
  moduleId: string;
  lessons: Array<{ id: string; body: string; citations: Citation[]; example: { text: string; calculation: Calculation | null }; assessment: Assessment }>;
};
export type Questions = { questions: Array<{ assessment: Assessment; citations: Citation[] }> };
export type Validation = {
  complete: boolean; missing: string[]; calculations: number; reviewRequired: true;
  checks: string[]; limitations: string[];
};
interface Inputs {
  identity: Record<string, never>;
  intent: Intent;
  chat: { question: string; sourceUrls?: string[]; topic?: string; conversation?: { version: 1; turns: { role: 'user' | 'assistant'; text: string }[] } };
  research: { topic: string; urls?: string[] };
  outline: Intent & { sourceUrls?: string[] };
  module: Intent & { outline: Outline; moduleId: string; sourceUrls?: string[] };
  questions: Intent & { sourceUrls?: string[] };
  validate: { outline: Outline; modules: Module[] };
}
export type Request = {
  [K in keyof Inputs]: { version: 1; requestId: string; publicOnly: true; type: K; input: Inputs[K] };
}[keyof Inputs];
export type Failure = { code: string; message: string; recoverable: boolean; retryAfterSeconds?: number };
interface Events {
  start: { operation: keyof Inputs };
  identity: { mode: 'hosted' | 'development'; accountId?: string };
  intent: Intent & { publicOnly: true; purpose: 'learn' | 'review' | 'practice'; objective?: string };
  source: Source;
  research_warning: { url: string; reason: 'source_unverified' };
  chat_delta: { text: string };
  outline: { draft: Outline; reviewRequired: true };
  module: { draft: Module; reviewRequired: true };
  questions: { draft: Questions; reviewRequired: true };
  validation: Validation;
  complete: { sourceCount?: number; provider?: 'nvidia' | 'openrouter'; model?: string; citations?: string[]; reviewRequired?: true };
  failure: Failure;
}
export type StreamEvent = {
  [K in keyof Events]: { version: 1; requestId: string; sequence: number; type: K; data: Events[K] };
}[keyof Events];
export type Approval = {
  approve: true; courseId?: string; minutes: number; outline: Outline; module: Module; sources: Source[];
};
export type Timing = { courseId: string; lessonId: string; event: 'start' | 'heartbeat' | 'stop' };
