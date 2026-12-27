export const learnerContextKey = 'studypilot-approved-context-v1';
const activeKey = 'studypilot-current-learner';

export function localLearnerContext() {
  try {
    const current = sessionStorage.getItem(activeKey);
    const cached = JSON.parse(sessionStorage.getItem(learnerContextKey) || 'null');
    if (current?.startsWith('account-') && cached?.owner === current && localStorage.getItem(activeKey) === current) {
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
  const words = new Set(topic.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);
  return snapshot.memories.filter(row => fieldsFor[role].has(row.kind) &&
    (row.topic.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []).some(word => words.has(word))).slice(0, 4);
}
