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
  const stillCurrent = () => owner === currentLearnerContextOwner() &&
    localLearnerContext().revision === original.revision;
  const queryVectors = topics.length && queries.length ? await localEmbeddings(queries) : null;
  const topicVectors = [];
  if (queryVectors) {
    for (let offset = 0; offset < topics.length; offset += 128) {
      if (!stillCurrent()) return [];
      const batch = await localEmbeddings(topics.slice(offset, offset + 128));
      if (!batch) break;
      topicVectors.push(...batch);
    }
  }
  if (!stillCurrent()) return [];
  const snapshot = localLearnerContext();
  const semanticScores = new Map();
  for (const query of queryVectors ?? []) {
    const scores = topicVectors.map(vector => dotProduct(query, vector));
    const best = Math.max(0, ...scores);
    topics.slice(0, topicVectors.length).forEach((topic, index) => {
      const score = scores[index];
      if (score >= .5 && best - score <= .06) semanticScores.set(topic, Math.max(score, semanticScores.get(topic) ?? 0));
    });
  }
  return rankAcademicMemories(snapshot, role, objective, { semanticScores })
    .map(({ kind, topic }) => ({ kind, topic }));
}
