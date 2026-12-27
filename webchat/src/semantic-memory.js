import { positiveStudyQueries, rankAcademicMemories, semanticAcademicCandidates } from './academic-memory.js';
import { dotProduct, localEmbeddings } from './semantic-client.js';
import { currentLearnerContextOwner, localLearnerContext } from './learner-context.js';

export async function findRelatedLearningMemories(objective, role) {
  if (!objective.trim()) return [];
  const owner = currentLearnerContextOwner();
  const original = localLearnerContext();
  if (!owner) return [];
  const topics = [...new Set(semanticAcademicCandidates(original, role, objective).map(row => row.topic))];
  const queries = positiveStudyQueries(objective);
  const vectors = topics.length && queries.length ? await localEmbeddings([...queries, ...topics]) : null;
  const snapshot = localLearnerContext();
  if (owner !== currentLearnerContextOwner() || snapshot.revision !== original.revision) return [];
  const semanticScores = new Map();
  for (const query of (vectors ?? []).slice(0, queries.length)) {
    const scores = vectors.slice(queries.length).map(vector => dotProduct(query, vector));
    const best = Math.max(0, ...scores);
    topics.forEach((topic, index) => {
      const score = scores[index];
      if (score >= .5 && best - score <= .06) semanticScores.set(topic, Math.max(score, semanticScores.get(topic) ?? 0));
    });
  }
  return rankAcademicMemories(snapshot, role, objective, { semanticScores })
    .map(({ kind, topic }) => ({ kind, topic }));
}
