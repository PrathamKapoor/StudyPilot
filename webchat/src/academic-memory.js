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
  'tree','trees','what','how','does','work','need','but']);
const operations = [
  ['deletion', /\b(?:delet(?:e|ing|ions?)|node removals?|removing nodes?)\b/g],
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

function relation(query, memory) {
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
  // Outside the taxonomy, require several anchors and coverage of most of the
  // stored topic. Treat reversed word order and light inflection as equivalent.
  const stem = term => term.length > 4 ? term.replace(/(?:ies|s)$/,(suffix) => suffix === 'ies' ? 'y' : '') : term;
  const wanted = new Set(query.terms.map(stem));
  const known = new Set(memory.terms.map(stem));
  const shared = [...known].filter(term => wanted.has(term)).length;
  if (shared < 2 || shared / known.size < 2/3 || shared / wanted.size < .4) return 0;
  return 60 + shared / known.size * 10;
}

const roleKinds = {
  tutor: ['prior-knowledge','difficulty','study-preference'],
  planner: ['prior-knowledge','difficulty','goal'],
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

export function rankAcademicMemories(snapshot, role, topic, options = {}) {
  if (!Object.hasOwn(roleKinds,role) || typeof topic !== 'string' || topic.length > 180) return [];
  const context = {now:Date.now(), ...options};
  const positive = [], negative = [];
  for (const clause of topic.split(/[,;]/)) {
    const [included,...excluded] = clause.split(/\b(?:skip|exclude|except|not|without)\b/i);
    positive.push(included);
    negative.push(...excluded);
  }
  const query = analyze(positive.join(' '));
  const excluded = negative.map(analyze);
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
  return [...records.values()].flatMap(({row,subject,updated,ambiguous}) => {
    if (ambiguous || !roleKinds[role].includes(row.kind) ||
        excluded.some(part => part.key && (relation(part,subject) >= 65 ||
          (!part.focus.length && part.terms.length === 1 && subject.terms.includes(part.terms[0]))))) return [];
    const related = relation(query,subject);
    if (related < 60) return [];
    const confidence = Number.isFinite(row.confidence) ? Math.max(0,Math.min(1,row.confidence)) : .5;
    const recency = updated ? 1 / (1 + Math.max(0,context.now-updated)/2592000000) : 0;
    return [{row, key:subject.key, score:related + confidence*2 + recency}];
  }).sort((a,b) => b.score-a.score || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0) ||
    (a.row.kind < b.row.kind ? -1 : a.row.kind > b.row.kind ? 1 : 0) ||
    (a.row.value < b.row.value ? -1 : a.row.value > b.row.value ? 1 : 0))
    .slice(0,4).map(entry => entry.row);
}

export function academicMemoryPacket(snapshot, role, objective, options) {
  const dailyMinutes = Number(snapshot?.profile?.dailyMinutes);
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
