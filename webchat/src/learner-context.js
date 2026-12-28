export const learnerContextKey = 'studypilot-approved-context-v1';
const activeKey = 'studypilot-current-learner';
const revisionKey = owner => 'studypilot-context-revision:' + owner;

export function currentLearnerContextOwner() {
  try {
    const owner = sessionStorage.getItem(activeKey);
    return owner?.startsWith('account-') && localStorage.getItem(activeKey) === owner ? owner : null;
  } catch { return null; }
}

export function cacheLearnerContext(owner, record) {
  if (currentLearnerContextOwner() !== owner || !Number.isInteger(record?.revision) ||
      !Array.isArray(record.memories)) return;
  try {
    const revision = Number(localStorage.getItem(revisionKey(owner)));
    if (revision > record.revision) return;
    const current = JSON.parse(sessionStorage.getItem(learnerContextKey) || 'null');
    if(current?.owner===owner&&current.record?.revision===record.revision)return;
    localStorage.setItem(revisionKey(owner), String(record.revision));
    sessionStorage.setItem(learnerContextKey, JSON.stringify({owner,record}));
    document.dispatchEvent(new Event('studypilot:learner-context-changed'));
  } catch { /* Sync works if the device cannot cache the record. */ }
}

export function localLearnerContext() {
  try {
    const owner = currentLearnerContextOwner();
    const cached = JSON.parse(sessionStorage.getItem(learnerContextKey) || 'null');
    if (owner && cached?.owner === owner && Array.isArray(cached.record?.memories) &&
        !(Number(localStorage.getItem(revisionKey(owner))) > cached.record.revision)) return cached.record;
  } catch { /* Session context is optional for local study. */ }
  return { profile: {}, memories: [] };
}

export { academicMemoryPacket, rankAcademicMemories as relevantMemories } from './academic-memory.js';
