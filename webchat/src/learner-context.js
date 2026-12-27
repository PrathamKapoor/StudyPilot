export const learnerContextKey = 'studypilot-approved-context-v1';
const activeKey = 'studypilot-current-learner';

export function localLearnerContext() {
  try {
    const current = sessionStorage.getItem(activeKey);
    const cached = JSON.parse(sessionStorage.getItem(learnerContextKey) || 'null');
    if (current?.startsWith('account-') && cached?.owner === current && Array.isArray(cached.record?.memories) && localStorage.getItem(activeKey) === current) {
      return cached.record;
    }
  } catch { /* Session context is optional for local study. */ }
  return { profile: {}, memories: [] };
}

const fieldsFor = {
  tutor: new Set(['prior-knowledge', 'difficulty', 'study-preference']),
  planner: new Set(['prior-knowledge', 'difficulty', 'goal']),
  revision: new Set(['difficulty', 'goal']),
  assessment: new Set(['prior-knowledge', 'difficulty']),
};
export function relevantMemories(snapshot, role, topic) {
  if (!Object.hasOwn(fieldsFor, role) || typeof topic !== 'string' || topic.length > 180) return [];
  const generic = new Set(['the','and','for','study','basics','design','fundamentals','learning']);
  const terms = value => (value.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) || []).filter(word => !generic.has(word));
  const words = new Set(terms(topic));
  return snapshot.memories.filter(row => typeof row?.topic === 'string' && typeof row.value === 'string' && fieldsFor[role].has(row.kind) &&
    terms(row.topic).some(word => words.has(word))).slice(0, 4);
}
