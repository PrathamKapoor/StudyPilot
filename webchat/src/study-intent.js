import { classifyStudyLanguage, studyLanguageCue } from './intent-language.js';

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

/** Classify locally without sending the original or rewriting code and mathematical symbols. */
export function interpretStudyRequest(original, { topic: currentTopic = '', semanticIntent = null } = {}) {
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
      ['modify_course', /^(?:skip|remove|expand|add)\s+(?:that |the |this )?(?:chapter|module|lesson|unit)\b|^skip\s+.+\bi already know\b|^make (?:it|this) (?:a |an )?\d+\b/i],
      ['generate_quiz', /^(?:quiz|test)\s+me\b|^(?:create|generate|give me)\s+(?:a |some |harder |practice )?(?:quiz|questions|checkpoints?)\b/i],
      ['reschedule_session', /^(?:reschedule|move|postpone)\b|^i only have \d+ minutes today\b/i],
      ['create_timetable', /^(?:create|plan|make|build)\s+.*\b(?:timetable|schedule|calendar)\b/i],
      ['analyse_syllabus', /^(?:analyse|analyze|review|summarize|read|import)\s+.*\b(?:syllabus|curriculum)\b/i],
      ['find_resources', /^(?:find|recommend|show me|suggest)\s+.*\b(?:resources|books|references|sources|lectures)\b/i],
      ['revise_topic', /^(?:revise|recap|review|refresh)\b/i],
      ['compare_topics', /^(?:compare|contrast|what is the difference between|difference between)\b/i],
      ['solve_question', /^(?:solve|calculate|compute|evaluate|derive|prove)\b/i],
      ['explain_concept', /^(?:explain|describe|define|what (?:is|are)|how (?:does|do)|why (?:is|does)|i (?:don'?t|do not) understand)\b|\bsamjha\s+(?:de|do)\b/i],
    ];
    for (const [kind, pattern] of rules) {
      if (pattern.test(request)) { type = kind; break; }
    }
    if (type !== 'general_conversation') {
      subject = request.replace(/^(?:explain|describe|define|compare|contrast|solve|calculate|revise|review|what is|what are)\s+/i, '');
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
  const lexicalType = classified?.type;
  const semanticType = typeof semanticIntent === 'string' ? semanticIntent : semanticIntent?.type;
  let interpretedType = lexicalType;
  if (!codeLike && !explicit && !cue && semanticType && lexicalType !== semanticType) {
    if (!lexicalType || (semanticIntent?.margin >= .12 && classified.margin < .05)) interpretedType = semanticType;
    else if (classified.margin < .06) interpretedType = null;
  }
  if (interpretedType) {
    type = interpretedType;
    const explicitSubject = /\b(?:in|on|about|covering)\s+(.+)$/i.exec(request)?.[1];
    subject = type === 'create_course' ? explicitSubject || currentTopic : request;
  }
  if (!subject || /^(?:this|that|it|again|what we just studied|this explain again)[.!?]*$/i.test(subject)) subject = currentTopic;
  const normalized = codeLike ? subject : studyAliases.reduce((text, [pattern, label]) => text.replace(pattern, label), subject);
  const topic = normalized.replace(/[?!]+$/, '').trim();
  return {
    type, original, topic, codeLike, explicit, ...(instructor ? {instructor} : {}),
    ...(classified ? { classification: classified } : {}),
    needsClarification: type === 'create_course' && (!topic || /^[a-z]{2,3}$/i.test(topic) && !/^(AVL|SQL|HTML|CSS|DSA|TCP)$/i.test(topic)),
  };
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
