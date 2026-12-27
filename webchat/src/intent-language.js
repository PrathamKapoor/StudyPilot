/* Development exemplars describe capabilities, with no evaluation utterances. */
export const intentExamples = {
  create_course: [
    'I would like a beginner curriculum in a new subject', 'put together a course for a complete beginner',
    'set up a course with weekly lessons', 'design an introductory learning pathway',
    'lay out a self paced program from the foundations', 'turn this topic into a structured course',
    'mujhe poora course shuru se padhna hai',
  ],
  modify_course: [
    'drop the introductory unit from our current course', 'remove this chapter from the lesson plan',
    'swap the next module for a deeper lesson', 'make the existing course shorter',
    'revise the contents of the current course', 'add harder exercises to the current lesson',
    'is course se pehla chapter hata do',
  ],
  explain_concept: [
    'walk me through how this works', 'I am confused about the basic idea',
    'why is this true in a simple example', 'put this concept into simpler words',
    'mujhe yeh samjhao please', 'ye samajh nahi aaya dobara batao',
    'make sense of this unfamiliar idea in plain language',
  ],
  solve_question: [
    'work out the answer step by step', 'find the value and show your working',
    'calculate the result using the given values', 'prove that the expression is true',
    'solve this exercise with an explanation', 'iska answer nikal do',
  ],
  generate_quiz: [
    'put my knowledge of this topic to the test', 'give me a few questions to check my understanding',
    'challenge me with some practice problems', 'prepare multiple choice questions and an answer key',
    'make a practice test for the chapter', 'ask me questions one by one', 'mera test lo',
  ],
  revise_topic: [
    'brush up on a topic that I already studied', 'help me remember what we covered',
    'go over the key points again before my exam', 'run a quick recap of the material',
    'help me review this topic again', 'kal ke exam ke liye revision karao',
  ],
  compare_topics: [
    'show the similarities and differences between the two', 'which one is better under these conditions',
    'put both ideas side by side', 'contrast the advantages of the two options',
    'how does one differ from the other', 'dono mein farak kya hai',
  ],
  create_timetable: [
    'fit my subjects into a weekly schedule', 'set up a calendar around my fixed commitments',
    'map out when I should study each subject', 'build a timetable with time for breaks',
    'block out study slots over the next few days', 'mera padhai ka timetable bana do',
  ],
  reschedule_session: [
    'move the planned session to another day', 'push the scheduled review back to tomorrow',
    'I cannot make this time slot so rearrange it', 'move the appointment to the weekend',
    'change the time of my existing study block', 'kal wala session saturday ko kar do',
  ],
  analyse_syllabus: [
    'what does the syllabus expect me to learn', 'make sense of my syllabus for this class',
    'extract the requirements and grading from this outline', 'identify the major units in the curriculum document',
    'break down what is covered by my syllabus', 'syllabus dekh kar topics batao',
  ],
  find_resources: [
    'point me to good reading on the subject', 'where can I find useful textbooks and readings',
    'recommend reliable sources to learn from', 'give me links to lectures and papers',
    'can you suggest something to read next', 'padhne ke liye resources batao',
  ],
  general_conversation: [
    'I had a really interesting day in class', 'hello how are you doing',
    'I appreciate the help thank you', 'my professor talked about something funny',
    'I feel great about the exam now', 'what a busy week at school',
  ],
};

const stop = new Set(['a','an','the','to','of','for','in','my','me','i','it','this','that','please','is','you','could','can','would','do','our']);
const stem = word => word.length > 4 ? word.replace(/(?:ing|ed|s)$/,'') : word;

// Intent evidence uses shared action and academic object categories across
// paraphrases. Subject vocabulary plays a smaller role than their combination.
const requestVocabulary = {
  build: 'assemble author build construct create design develop draft form generate make organise organize outline plan prepare produce set structure',
  course: 'course curriculum lesson module pathway program programme roadmap sequence track',
  starting: 'begin beginner foundations fundamental introductory introduction novice scratch start zero',
  change: 'adapt add adjust alter change cut delete drop edit expand extend insert merge modify omit remove reorder replace revise shorten skip split swap tailor trim update',
  existing: 'chapter content current existing first last lesson module next previous section unit',
  explain: 'clarify describe illustrate interpret explain paraphrase simplify understand visualize visualise',
  conceptual: 'analogy concept intuition idea meaning principle theory',
  solve: 'calculate compute derive determine evaluate prove resolve solve trace',
  exercise: 'answer equation exercise expression integral problem result solution value',
  assess: 'assess challenge drill examine grade quiz test',
  assessment: 'assessment checkpoints flashcards mcq mcqs prompts questions quiz quizzes test tests',
  review: 'brush recap refresh rehearse remember review revise revisit summarize summarise',
  recall: 'again exam examination forgotten memory recall revision studied',
  compare: 'compare contrast distinguish differ difference versus vs',
  alternatives: 'advantages differences disadvantages pros cons similarities tradeoffs',
  schedule: 'agenda calendar routine schedule timetable',
  timing: 'availability day days hours slots time weekend week weekly',
  move: 'bump defer delay postpone push rearrange reschedule shift move',
  appointment: 'block class meeting practice review session slot',
  syllabus: 'grading outline policy requirements syllabus topics units',
  extract: 'analyse analyze break extract identify list read summarise summarize',
  discover: 'find recommend refer share suggest',
  source: 'book citation documentary lecture literature manual paper reading resource source textbook tutorial video',
};
const conceptByWord = new Map();
for (const [concept, vocabulary] of Object.entries(requestVocabulary)) {
  for (const word of vocabulary.split(' ')) {
    const key = stem(word);
    const group = conceptByWord.get(key) ?? new Set();
    group.add(concept);
    conceptByWord.set(key, group);
  }
}
const frames = [
  ['create_course', 'build', 'course'],
  ['create_course', 'starting', 'course'],
  ['modify_course', 'change', 'existing'],
  ['modify_course', 'change', 'course'],
  ['explain_concept', 'explain', 'conceptual'],
  ['solve_question', 'solve', 'exercise'],
  ['generate_quiz', 'assess', 'assessment'],
  ['generate_quiz', 'build', 'assessment'],
  ['revise_topic', 'review', 'recall'],
  ['compare_topics', 'compare', 'alternatives'],
  ['create_timetable', 'build', 'schedule'],
  ['create_timetable', 'schedule', 'timing'],
  ['reschedule_session', 'move', 'appointment'],
  ['reschedule_session', 'move', 'timing'],
  ['analyse_syllabus', 'extract', 'syllabus'],
  ['find_resources', 'discover', 'source'],
];

function terms(text) {
  return (text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter(word => !stop.has(word)).map(stem);
}
function features(text) {
  const words = terms(text);
  const output = new Map();
  const concepts = new Map();
  function set(value, weight) { output.set(value,Math.max(output.get(value) ?? 0,weight)); }
  words.forEach((word,index) => {
    set('w:' + word,1);
    if (index) set('b:' + words[index-1] + ' ' + word,1.5);
    const framed = '^' + word + '$';
    if (word.length >= 4) for (let i=0;i<=framed.length-3;i++) set('c:' + framed.slice(i,i+3),.3);
    for (const concept of conceptByWord.get(word) ?? []) {
      const occurrences = concepts.get(concept) ?? new Set();
      occurrences.add(index);
      concepts.set(concept, occurrences);
      set('s:' + concept,.9);
    }
  });
  return {vector:output, concepts};
}

const prototypes = Object.entries(intentExamples).flatMap(([type,examples]) =>
  examples.map(example => ({type,vector:features(example).vector})));
const frequencies = new Map();
for (const {vector} of prototypes) for (const feature of vector.keys()) {
  frequencies.set(feature,(frequencies.get(feature) ?? 0) + 1);
}
const idf = key => Math.log(1 + (prototypes.length+1)/((frequencies.get(key) ?? 0)+1));
const norm = vector => Math.hypot(...[...vector].map(([key,value]) => value*idf(key)));
for (const prototype of prototypes) prototype.norm = norm(prototype.vector);

const doubtLead = /^(?:(?:can|could|would) you\s+)?(?:i(?:(?:\s+am|['’]m) (?:stuck|confused)\b| (?:have (?:a doubt|a question|trouble)\b|(?:don['’]t|do not) get\b|(?:need|want) help\b))|(?:help me|walk me through)\b)/i;
const courseHelp = /^(?:with\s+)?(?:creating|planning|building|designing|preparing)\s+(?:a\s+)?(?:course|study plan)\s+(?:for|in|on|about)\s+(.+)$/i;
const exerciseLead = /^(?:(?:with|on|by|about|through)\s+)?(?:(?:a|an|the|this|that|my|our)\s+)?(?:(?:homework|practice|quiz|exam)\s+)?(?:question|exercise|problem|equation)\b/i;
const mistakeLead = /^where did i (?:go wrong|make a mistake)\b/i;
const roadmapRequest = /^i (?:need|want|would like|could use)\s+(?:(?:a|an)\s+)?(?:structured\s+)?(?:study roadmap|learning plan)\s+(?:for|in|on|about)\s+(.+)$/i;
const basicsRequest = /^(?:can we|could we|let['’]s|i (?:want|need|would like) to)\s+start (?:with|from|at) the (?:basics|fundamentals) of\s+(.+)$/i;

export function studyLanguageCue(text, {codeLike = false} = {}) {
  const request = text.replace(/^please\s+/i, '');
  const doubt = doubtLead.exec(request);
  if (doubt) {
    const remainder = request.slice(doubt[0].length).trim();
    const requestedCourse = !codeLike && courseHelp.exec(remainder);
    if (requestedCourse) return {type: 'create_course', topic: requestedCourse[1]};
    return {type: exerciseLead.test(remainder) ? 'solve_question' : 'explain_concept'};
  }
  if (mistakeLead.test(request)) return {type: 'solve_question'};

  const course = !codeLike && (roadmapRequest.exec(request) || basicsRequest.exec(request));
  return course ? {type: 'create_course', topic: course[1]} : null;
}

export function classifyStudyLanguage(text, {topic = ''} = {}) {
  const {vector:query, concepts} = features(text);
  const length = norm(query);
  if (!length) return null;
  const supported = new Set(frames.flatMap(([type, action, object]) => {
    const actions = concepts.get(action);
    const objects = concepts.get(object);
    // A word like 'quiz' can name an action and an object. It is one cue.
    return actions && objects && [...actions].some(actionIndex =>
      [...objects].some(objectIndex => objectIndex !== actionIndex)) ? [type] : [];
  }));
  const scores = new Map();
  for (const {type,vector,norm:referenceLength} of prototypes) {
    let dot = 0;
    for (const [key,value] of query) if (vector.has(key)) dot += value*vector.get(key)*idf(key)**2;
    const score = dot/(length*referenceLength) + (supported.has(type) ? .14 : 0) +
      (topic && type === 'modify_course' && dot > 0 ? .025 : 0);
    scores.set(type,Math.max(scores.get(type) ?? 0,score));
  }
  const [[type,score], [,runnerUp]] = [...scores].sort((a,b)=>b[1]-a[1]);
  if (score < .14 || score-runnerUp < .025) return null;
  return {type,score,margin:score-runnerUp};
}
