import { classifyStudyLanguage, intentExamples, studyLanguageCue } from './intent-language.js';
import { rankNgramIntent } from './intent-ngrams.js';

const corrections = {
  cource: 'course', corse: 'course', cors: 'course', lean: 'learn', lern: 'learn',
  leran: 'learn', strctures: 'structures', expain: 'explain', explian: 'explain',
  quizz: 'quiz', timtable: 'timetable', lernng: 'learning', treees: 'trees',
};
const studyAliases = [
  [/\bav;l\b/gi, 'AVL'],
  [/\brb\s+trees?\b/gi, 'Red-Black trees'],
  [/\bred[ -]black\b/gi, 'Red-Black'],
  [/\bavl\b/gi, 'AVL'],
  [/\bdsa\b/gi, 'Data Structures and Algorithms'],
  [/\bdbms\b/gi, 'Database Management Systems'],
];

function planningTopic(text) {
  return text
    .replace(/^(?:a\s+)?(?:course|study plan)\b/i, '')
    .replace(/^(?:(?:\s*(?:a|in|on|about|for me|for|to|learn|study|covering)\b)+\s*)/i, '')
    .replace(/\s+from scratch(?=[.!?]*$)/i, '')
    .trim();
}

const imperativeLeads = new Set(Object.entries(intentExamples).flatMap(([type, examples]) =>
  type === 'general_conversation' ? [] : examples.map(example => example.split(' ')[0].toLowerCase())
));
const learnerRequests = new Set(['need', 'want', 'would', 'could', 'wish', 'require']);

function hasRequestLead(text) {
  const [first, second] = text.toLowerCase().match(/[\p{L}]+/gu) ?? [];
  if (first === 'i' || first === 'we') return learnerRequests.has(second);
  if (first === 'can' || first === 'could' || first === 'would') return second === 'you' || second === 'we';
  return first === 'please' || imperativeLeads.has(first);
}

/** Classify locally without sending the original or rewriting code and mathematical symbols. */
function interpretStudyClause(original, { topic: currentTopic = '', semanticIntent = null } = {}) {
  const input = original.trim();
  const codeLike = /[\x60=]|(?:^|\s)(?:def |function |SELECT )|https?:\/\//i.test(input);
  const words = codeLike ? input : input.replace(/[a-z]+/gi, word => {
    const corrected = corrections[word.toLowerCase()];
    return corrected && (word.toLowerCase() !== 'lean' || /\b(?:course|cource|want to)\b/i.test(input))
      ? corrected : word;
  });
  const plain = words.trim();
  const request = plain.replace(/^(?:please |can you |could you |i (?:want to|wanna|need to|would like to) |help me )+/i, '');
  let type = 'general_conversation', subject = '', instructor = '';
  const courseCard = /^(?:open(?: up)?|create|make|add|start)\s+(?:(?:a|an|the|new|me)\s+)*course(?:\s+card)?\s+(?:for|in|on|about)\s+(.+)/i.exec(request);
  const course = /^(?:(?:plan|create|build|make|design|prepare)\s+(?:(?:a|me|for me)\s+)*(?:course|study plan)\b|(?:make|build|plan)\s+(?:me\s+)?(?:a\s+)?\d+\s*[- ]?day\s+plan\b|learn\b|study\b(?!\s+(?:tips|habits|skills|methods)\b)|teach me\b)/i.exec(request);
  if (courseCard) {
    type = 'create_course';
    subject = courseCard[1];
    const teacher = /\s+with\s+((?:professor|prof\.?|dr\.?)\s+[\p{L}][\p{L}'’-]*(?:\s+[\p{L}][\p{L}'’-]*)*)[.!?]*$/iu.exec(subject);
    if (teacher) {
      instructor = teacher[1];
      subject = subject.slice(0, teacher.index).trim();
    }
  } else if (course) {
    type = 'create_course';
    subject = planningTopic(request.slice(course[0].length));
  } else {
    const rules = [
      ['modify_course', /^(?:skip|remove|drop|delete|expand|add|swap|replace|reorder|shorten|trim|extend|update|change|adjust|modify|revise)\s+(?:the |this |that |my |our |an |a )?(?:intro(?:ductory)?(?: material| unit| section| module)?|chapter|module|lesson|unit|section|course|curriculum|plan|outline)\b|^skip\s+.+\bi already know\b|^make (?:it|this|the course|my course|this course|the plan)\s+(?:a |an )?(?:\d+|harder|easier|shorter|longer|deeper|faster|slower|more advanced|more practical|simpler)\b|\b(?:from|in|to) (?:this|the|my) (?:course|plan|outline)\b/i],
      ['generate_quiz', /^(?:quiz|test|drill|assess)\s+me\b|^(?:create|generate|give me|make|prepare|build|write)\s+(?:a |some |new |harder |quick |practice |mock )?(?:quiz|test|assessment|questions?|mcqs?|flashcards?|checkpoints?)\b|\bcheck my understanding\b/i],
      ['reschedule_session', /^(?:reschedule|move|postpone|shift|push|bump|delay|swap|change|adjust)\s+(?:my |the |this |that )?(?:planned |scheduled |today'?s |tomorrow'?s )?(?:[a-z0-9 &/-]+\s+)?(?:session|revision|review|study|block|slot|class|practice)\b|^i (?:only have|can'?t make|cannot make|missed)\b/i],
      ['create_timetable', /^(?:create|plan|make|build|organi[sz]e|set up|generate|draft|prepare|map out|arrange|block out|give me|put together)\s+.*\b(?:timetable|schedule|calendar|study plan|study routine|study slots?|study hours|weekly plan)\b|\bfit my (?:subjects|courses|classes)\b|\bwhen should i study\b/i],
      ['analyse_syllabus', /^(?:analyse|analyze|review|summarize|summarise|read|import|break down|extract|check)\s+.*\b(?:syllabus|curriculum|course policy|grading policy|course outline)\b|\bwhat (?:does|is in) (?:my|the) syllabus\b/i],
      ['find_resources', /^(?:find|recommend|show me|suggest|share|give me|point me to)\s+.*\b(?:resources?|books?|textbooks?|references?|sources?|lectures?|papers?|videos?|tutorials?|notes|readings?)\b|^where can i (?:read|find|learn|study)\b/i],
      ['revise_topic', /^(?:revise|recap|review|refresh|brush up|go over|revisit)\b|\brevision plan\b|\bprepare for my\b.*\bexam\b/i],
      ['compare_topics', /^(?:compare|contrast|what(?:'s| is) the difference between|difference between|how (?:does|do) .+ differ from|which is better)\b|\b(?:vs\.?|versus)\b/i],
      ['solve_question', /^(?:solve|calculate|compute|evaluate|derive|prove|simplify|trace|work out|find the value)\b|\b(?:remove|delete|insert|balance)\s+(?:a |the )?(?:key|node|element)\s+(?:from|in|into)\b/i],
      ['explain_concept', /^(?:explain|describe|define|what (?:is|are)|how (?:does|do)|why (?:is|does|are|do)|i (?:don'?t|do not) understand|walk me through)\b|\bsamjha\s+(?:de|do)\b/i],
    ];
    for (const [kind, pattern] of rules) {
      if (pattern.test(request)) { type = kind; break; }
    }
    if (type !== 'general_conversation') {
      subject = request.replace(/^(?:explain|describe|define|compare|contrast|solve|calculate|revise|review|what is|what are|(?:quiz|test|drill|assess)\s+me(?:\s+(?:on|about|over))?)\s+/i, '');
    }
  }
  const explicit = type !== 'general_conversation';
  const cue = explicit ? null : studyLanguageCue(plain, {codeLike});
  if (cue) {
    type = cue.type;
    subject = cue.topic || input;
  }
  const classified = !codeLike && type === 'general_conversation'
    ? classifyStudyLanguage(request, {topic:currentTopic}) : null;
  const ngram = !codeLike && !explicit && !cue && hasRequestLead(plain) ? rankNgramIntent(request) : null;
  const learned = ngram?.score >= .65 && ngram.margin >= .24 ? ngram : null;
  let interpretedType = classified?.type ?? learned?.type;
  const semanticEligible = !learned && ngram?.score >= .38 && ngram.margin >= .08 &&
    (!classified || classified.margin < .07);
  if (semanticEligible && semanticIntent?.score >= .42 && semanticIntent.margin >= .09 &&
      ngram.type === semanticIntent.type) {
    // The encoder can match the same academic topic for several different actions.
    // Require independent evidence of the action before using an embedding to break a tie.
    interpretedType = semanticIntent.type;
  }
  if (interpretedType) {
    type = interpretedType;
    const explicitSubject = /\b(?:for|in|on|about|covering)\s+(?!(?:me|us|myself)\b)(.+)$/i.exec(request)?.[1];
    subject = type === 'create_course' ? explicitSubject || currentTopic : request;
  }
  if (!subject || /^(?:this(?: material| lesson| topic)?|that|it|again|what (?:i|we) just studied|this explain again)[.!?]*$/i.test(subject)) subject = currentTopic;
  const normalized = codeLike ? subject : studyAliases.reduce((text, [pattern, label]) => text.replace(pattern, label), subject);
  const topic = normalized.replace(/[?!]+$/, '').trim();
  return {
    type, original, topic, codeLike, explicit, semanticEligible: Boolean(semanticEligible), ...(instructor ? {instructor} : {}),
    ...(classified ? { classification: classified } : {}),
    ...(type === 'create_course' && interpretedType && classified?.type !== type ? {confirmCourseRoute: true} : {}),
    needsClarification: type === 'create_course' && (!topic || /^[a-z]{2,3}$/i.test(topic) && !/^(AVL|SQL|HTML|CSS|DSA|TCP)$/i.test(topic)),
  };
}

function requestParts(input) {
  const segments = input.split(/(?:\s*;\s+|(?:,\s*)?\s+(?:and then|then|but(?: instead)?|instead)\s+)/i);
  const parts = [];
  for (const segment of segments.slice(0, 6)) {
    // A bare conjunction also joins subject names. Separate it only when
    // what follows is independently recognized as an explicit request.
    const boundary = [...segment.matchAll(/(?:\s+and\s+|,\s*(?:just\s+)?)/gi)]
      .find(match => interpretStudyClause(segment.slice(match.index + match[0].length)).explicit);
    if (boundary) {
      parts.push(segment.slice(0, boundary.index), segment.slice(boundary.index + boundary[0].length));
    } else {
      parts.push(segment);
    }
  }
  return parts.map(part => part.trim()).filter(Boolean);
}

const refusal = /^(?:please\s+)?(?:(?:do not|don['’]t|never)\s+|i\s+(?:do not|don['’]t)\s+(?:want|need|intend)\b)/i;

/** Keep independent instructions in order. Only the first affirmative request drives routing. */
export function interpretStudyRequest(original, options = {}) {
  if (/[\x60=]|(?:^|\s)(?:def |function |SELECT )|https?:\/\//i.test(original)) {
    return interpretStudyClause(original, options);
  }
  const parts = requestParts(original.trim());
  if (parts.length === 1 && !refusal.test(parts[0])) return interpretStudyClause(original, options);
  const actions = [];
  for (const part of parts) {
    if (refusal.test(part)) continue;
    const context = actions.at(-1)?.topic || options.topic;
    const action = interpretStudyClause(part, {topic: context});
    if (action.type !== 'general_conversation') actions.push(action);
  }
  const primary = actions[0] ?? interpretStudyClause('', {topic: options.topic});
  return {...primary, original, semanticEligible:false, ...(actions.length > 1 ? {additionalIntents: actions.slice(1)} : {})};
}

export function starterTopics(topic) {
  const [foundation, focus] = topic.split(/\s+(?:especially|focusing on|focus on|with emphasis on)\s+/i, 2);
  const areas = focus ? focus.split(/\s*(?:,|\s+(?:and|n|&)\s+)\s*/i).filter(Boolean).slice(0, 5) : [foundation];
  return [
    'Prerequisites and readiness for ' + foundation,
    ...areas.flatMap(area => [area + ' fundamentals', 'Worked examples and practice with ' + area]),
    ...(areas.length > 1 ? ['Compare ' + areas.join(' and ')] : []),
    'Checkpoint and revision plan',
  ].join('\n');
}
