import { lexicalTerms, makeAcademicLexicalRanker } from './academic-lexical.js';
const concepts = [
  ['algorithms', 'computing', null, /\b(?:dsa|data structures?(?: and algorithms?)?)\b/g],
  ['search-tree', 'computing', 'algorithms', /\b(?:binar(?:y|ies) (?:search )?trees?|bsts?)\b/g],
  ['avl', 'computing', 'search-tree', /\b(?:avl(?: trees?)?|adelson velsky landis trees?)\b/g],
  ['red-black', 'computing', 'search-tree', /\b(?:(?:red black|rb) trees?|red black)\b/g],
  ['database', 'databases', null, /\b(?:dbms|sql|relational databases?|database management systems?)\b/g],
  ['genetics', 'biology', null, /\b(?:dna|genetics|genomic|chromosom(?:e|al))\b/g],
  ['decision-tree', 'machine-learning', null, /\b(?:decision trees?|classification trees?|cart algorithm)\b/g],
  ['linear-regression', 'statistics', null, /\b(?:linear regression|ordinary least squares|ols regression)\b/g],
  ['logistic-regression', 'statistics', null, /\b(?:logistic regression|logit model)\b/g],
  ['linear-algebra', 'mathematics', null, /\b(?:linear algebra|vector spaces?)\b/g],
  ['thermodynamics', 'physics', null, /\b(?:thermodynamics|thermal physics)\b/g],
  ['financial-accounting', 'accounting', null, /\b(?:financial accounting|double entry bookkeeping)\b/g],
];
const graph = new Map(concepts.map(([id, discipline, parent]) => [id, {discipline, parent}]));
const glue = new Set(['a','an','the','and','or','of','to','for','on','in','my','with','please','explain',
  'teach','help','me','review','practice','about','especially','focus','focusing','basics','fundamentals',
  'tree','trees','what','how','do','does','from','i','work','need','but','can','could','would','please']);
const operations = [
  ['deletion', /\b(?:delet(?:e|ing|ions?)|node removals?|remov(?:e|ing) (?:a |the )?(?:nodes?|keys?))\b/g],
  ['rotation', /\b(?:rotat(?:e|ing|ions?))\b/g],
  ['insertion', /\b(?:insert(?:ing|ions?)?)\b/g],
  ['normalization', /\bnormal(?:ization|isation)\b/g],
];
const normalize = value => value.normalize('NFKC').toLowerCase().replace(/[‐‑‒–—-]/g,' ')
  .replace(/[^\p{L}\p{N}]+/gu,' ').trim();

function parents(id) {
  const chain = [];
  for (let parent = graph.get(id)?.parent; parent; parent = graph.get(parent)?.parent) chain.push(parent);
  return chain;
}

function analyze(value) {
  const normalized = normalize(value);
  const ids = concepts.filter(([, , , pattern]) => [...normalized.matchAll(pattern)].length).map(([id]) => id);
  const focus = ids.filter(id => !ids.some(other => parents(other).includes(id)));
  let remaining = normalized;
  for (const [, , , pattern] of concepts) remaining = remaining.replace(pattern, ' ');
  for (const [operation, pattern] of operations) remaining = remaining.replace(pattern, operation);
  const terms = remaining.trim().split(/\s+/).filter(term => term && !glue.has(term));
  return {focus, terms, key:[...focus, ...terms].join(' ')};
}

function splitStudyConcepts(clause) {
  return clause.split(/\s+(?:and|versus|vs\.?|compared with)\s+/i)
    .map(part => part.replace(/\b(?:before|for) (?:my |the )?(?:(?:upcoming|tomorrow's|today's) )?(?:exam|test|assessment)\b.*$/i,'').trim())
    .filter(Boolean);
}

function analyzeStudyConcepts(clauses) {
  const parts = clauses.flatMap(splitStudyConcepts).map(analyze);
  for (let i = 1; i < parts.length; i++) {
    if (!parts[i].focus.length && parts[i].terms.length === 1 &&
        operations.some(([operation]) => operation === parts[i].terms[0]) && parts[i - 1].focus.length === 1) {
      parts[i].focus = [...parts[i - 1].focus];
      parts[i].key = [...parts[i].focus, ...parts[i].terms].join(' ');
    }
  }
  return parts;
}

function relation(query, memory, lexical = () => 0) {
  if (!query.key || !memory.key) return 0;
  const genericOperation = !query.focus.length && query.terms.length === 1 &&
    operations.some(([operation]) => query.terms[0] === operation);
  if (query.key === memory.key && !genericOperation) return 100;
  const hasSpecificTerms = query.terms.length > 0;
  if (query.focus.length && memory.focus.length) {
    if (hasSpecificTerms && (query.terms.length !== memory.terms.length ||
        !query.terms.every(term => memory.terms.includes(term)))) return 0;
    return Math.max(0,...query.focus.flatMap(wanted => memory.focus.map(known => {
      if (wanted === known) return 82;
      if (graph.get(wanted).discipline !== graph.get(known).discipline) return 0;
      if (parents(known).includes(wanted)) return 70;
      if (!hasSpecificTerms && parents(wanted).includes(known)) return 60;
      return 0;
    })));
  }
  // Lexical relevance supplements known relationships for technical prose.
  // A match across two explicitly different disciplines is rejected above.
  return lexical(lexicalTerms(query.terms),lexicalTerms(memory.terms));
}

function matchesExclusion(exclusion, subject) {
  if (relation(exclusion, subject) >= 65) return true;
  if (exclusion.focus.length) return false;
  if (exclusion.terms.length === 1) return subject.terms.includes(exclusion.terms[0]);
  if (subject.focus.length) return false;

  // Require a full lexical match so partial overlap cannot exclude a neighboring topic.
  const excludedTerms = lexicalTerms(exclusion.terms);
  const subjectTerms = lexicalTerms(subject.terms);
  return excludedTerms.size >= 2 && excludedTerms.size === subjectTerms.size &&
    [...excludedTerms].every(term => subjectTerms.has(term));
}

const roleKinds = {
  tutor: ['prior-knowledge','difficulty','study-preference'],
  planner: ['prior-knowledge','difficulty','goal','study-preference'],
  revision: ['prior-knowledge','difficulty','goal'],
  assessment: ['prior-knowledge','difficulty'],
  timetable: ['goal','study-preference'],
  discovery: ['goal','study-preference'],
};

function visible(row, options) {
  if (!row || typeof row.topic !== 'string' || typeof row.value !== 'string' ||
      row.approved === false || row.revoked || (row.owner != null && row.owner !== options.owner)) return false;
  if (row.expiresAt != null && !(Date.parse(row.expiresAt) > options.now)) return false;
  if (!row.scope || row.scope === 'long-term') return true;
  const keys = {course:'courseId', semester:'semesterId', session:'sessionId', interaction:'interactionId'};
  return Object.hasOwn(keys,row.scope) && Boolean(row.scopeId) && row.scopeId === options[keys[row.scope]];
}

function academicClauses(topic) {
  const positive = [], negative = [];
  let excluding = false, exclusionItems = 0, listExclusion = false;
  for (const clause of topic.split(/(,|;)/)) {
    if (clause === ';') { excluding = false; exclusionItems = 0; listExclusion = false; continue; }
    if (clause === ',') continue;
    const [included,...excluded] = clause.split(/\b(?:skip|exclude|except|not|without)\b/i);
    if (excluding && (!/^\s*and\b/i.test(included) || exclusionItems >= 2 || listExclusion)) {
      negative.push(included.replace(/^\s*and\s+/i, ''));
      exclusionItems++;
    } else { positive.push(included); excluding = false; exclusionItems = 0; listExclusion = false; }
    negative.push(...excluded);
    if (excluded.length) {
      excluding = true;
      exclusionItems += excluded.length;
      listExclusion = /\b(?:except|exclude|without)\b/i.test(clause);
    }
  }
  return { positive, negative };
}

export function positiveStudyQueries(topic) {
  const { positive } = academicClauses(topic);
  return [...new Set(positive.flatMap(splitStudyConcepts))].slice(0, 4);
}

function academicContext(snapshot, role, topic, options) {
  if (!Object.hasOwn(roleKinds,role) || typeof topic !== 'string' || topic.length > 180) return null;
  const context = {now:Date.now(), ...options};
  const { positive, negative } = academicClauses(topic);
  const combined = analyze(positive.join(' '));
  const parts = analyzeStudyConcepts(positive);
  const queries = parts.length > 1 && parts.every(part => part.focus.length || part.terms.length >= 2)
    ? parts : [analyze(splitStudyConcepts(positive.join(' ')).join(' '))];
  // The complete canonical phrase still covers names such as Data Structures and Algorithms.
  if (!combined.terms.length && combined.focus.length === 1) queries.push(combined);
  const excluded = negative.flatMap(clause => analyzeStudyConcepts([clause]));
  const records = new Map();
  const versions = new Map();
  const legacy = [];
  for (const row of Array.isArray(snapshot?.memories) ? snapshot.memories : []) {
    if (!row || (row.owner != null && row.owner !== context.owner)) continue;
    if (typeof row.id !== 'string') { legacy.push(row); continue; }
    if (!row.id || !Number.isSafeInteger(row.revision) || row.revision < 1) continue;
    const key = JSON.stringify([row.owner ?? null,row.id]);
    const previous = versions.get(key);
    if (!previous || row.revision > previous.revision) versions.set(key,{revision:row.revision,row});
    else if (row.revision === previous.revision) previous.row = null;
  }
  for (const row of [...legacy,...[...versions.values()].map(version => version.row)]) {
    if (!visible(row,context) || !['prior-knowledge','difficulty','study-preference','goal'].includes(row.kind) ||
        (row.roles != null && (!Array.isArray(row.roles) || !row.roles.includes(role)))) continue;
    const subject = analyze(row.topic);
    if (!subject.key) continue;
    const mastery = row.kind === 'difficulty' || row.kind === 'prior-knowledge';
    const key = JSON.stringify([mastery ? 'mastery' : row.kind, subject.key, row.scope ?? 'long-term', row.scopeId ?? null]);
    const updated = Date.parse(row.updatedAt) || 0;
    const prior = records.get(key);
    // Conflicting facts without ordering evidence are ambiguous.
    if (prior && updated === prior.updated && (row.kind !== prior.row.kind || row.value !== prior.row.value)) {
      prior.ambiguous = true;
      continue;
    }
    if (!prior || updated > prior.updated) records.set(key,{ row, subject, updated });
  }
  const eligible = [...records.values()].filter(({row,subject,ambiguous}) =>
    !ambiguous && roleKinds[role].includes(row.kind) &&
    !excluded.some(part => matchesExclusion(part,subject)));
  return {eligible, queries, context, combined};
}

function semanticCandidate(queries, subject) {
  return queries.some(query => query.key &&
    (query.focus.length === 0 || subject.focus.length === 0 ||
      query.focus.some(wanted => subject.focus.some(known =>
        wanted === known || parents(known).includes(wanted) || parents(wanted).includes(known)))) &&
    !(!query.focus.length && query.terms.length < 2));
}

export function semanticAcademicCandidates(snapshot, role, topic, options = {}) {
  const state = academicContext(snapshot, role, topic, options);
  if (!state) return [];
  return state.eligible.filter(({subject}) => semanticCandidate(state.queries, subject))
    .map(({row}) => row);
}

export function rankAcademicMemories(snapshot, role, topic, options = {}) {
  const state = academicContext(snapshot, role, topic, options);
  if (!state) return [];
  const {eligible, queries, context, combined} = state;
  const lexical = makeAcademicLexicalRanker(eligible.map(({subject}) => lexicalTerms(subject.terms)));
  return eligible.flatMap(({row,subject,updated}) => {
    const related = Math.max(0,...queries.map(query => {
      const direct=relation(query,subject,lexical);
      const prerequisite=row.kind==='prior-knowledge' && query.focus.some(wanted=>
        subject.focus.some(known=>parents(wanted).includes(known)));
      return Math.max(direct,prerequisite?61:0);
    }));
    // A complete label spanning a conjunction remains useful even when
    // the objective was split into narrower comparison clauses.
    const exactSpan = !subject.focus.length && subject.terms.length >= 2 &&
      combined.terms.some((_, index) => subject.terms.every((term, offset) => combined.terms[index + offset] === term));
    const semantic = semanticCandidate(queries, subject) ? options.semanticScores?.get(row.topic) : null;
    const relevance = Math.max(related >= 60 ? related : 0, exactSpan ? 64 : 0,
      Number.isFinite(semantic) && semantic >= .5 ? 52 + semantic * 7 : 0);
    if (!relevance) return [];
    const confidence = Number.isFinite(row.confidence) ? Math.max(0,Math.min(1,row.confidence)) : .5;
    const recency = updated ? 1 / (1 + Math.max(0,context.now-updated)/2592000000) : 0;
    return [{row, key:subject.key, score:relevance + confidence*2 + recency}];
  }).sort((a,b) => b.score-a.score || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0) ||
    (a.row.kind < b.row.kind ? -1 : a.row.kind > b.row.kind ? 1 : 0) ||
    (a.row.value < b.row.value ? -1 : a.row.value > b.row.value ? 1 : 0))
    .slice(0,4).map(entry => entry.row);
}

export function academicMemoryPacket(snapshot, role, objective, options) {
  let dailyMinutes = Number(snapshot?.profile?.dailyMinutes);
  if (!Number.isInteger(dailyMinutes) && role === 'planner') {
    const candidates = academicContext(snapshot, role, objective, options ?? {})?.eligible
      .filter(({row}) => row.kind === 'study-preference' && row.topic.toLowerCase() === 'study availability') ?? [];
    const scopeOrder=['long-term','semester','course','session','interaction'];
    const highest=Math.max(0,...candidates.map(({row})=>scopeOrder.indexOf(row.scope||'long-term')));
    const preferred=candidates.filter(({row})=>scopeOrder.indexOf(row.scope||'long-term')===highest);
    if (preferred.length === 1) {
      const match = /^(\d{1,3}) minutes every (?:day|evening|morning)$/i.exec(preferred[0].row.value);
      if (match) dailyMinutes = Number(match[1]);
    }
  }
  const preferences = {};
  if (['planner','revision','timetable'].includes(role) &&
      Number.isInteger(dailyMinutes) && dailyMinutes >= 5 && dailyMinutes <= 120) {
    preferences.dailyMinutes = dailyMinutes;
  }
  return {
    version: 1,
    role,
    objective: typeof objective === 'string' ? objective.slice(0,180) : '',
    preferences,
    memories: rankAcademicMemories(snapshot,role,objective,options)
      .map(({kind,topic,value}) => ({kind,topic:topic.slice(0,80),value:value.slice(0,160)})),
  };
}

export function academicTopicKey(topic) {
  return typeof topic === 'string' && topic.length <= 180 ? analyze(topic).key : '';
}
