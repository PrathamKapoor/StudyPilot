import { academicTopicKey } from './academic-memory.js';

const statement = /^(?:i\s+)?(?:(already\s+(?:know|understand)|(?:know|understand))\s+(.+)|(?:struggle with|have trouble with|always mess up)\s+(.+))$/i;

export function suggestStudyMemories(text) {
  if (typeof text !== 'string' || text.length > 500 || !/^\s*i\s+/i.test(text) ||
      /[\r\n"“”<>]|https?:|@|\b(?:today|this session|temporarily|just for)\b/i.test(text)) return [];
  return text.split(/(?:[.!?]\s+|\s+(?:but|and i)\s+)/i).slice(0,8).flatMap(clause => {
    const match = statement.exec(clause.trim().replace(/[.!]$/,''));
    if (!match) return [];
    const topics = (match[2] || match[3]).replace(/\s+now$/i,'').split(/\s+and\s+/i);
    return topics.flatMap(value => {
      const topic = value.trim();
      if (!/^[\p{L}\p{N}][\p{L}\p{N} .+&/-]{1,79}$/u.test(topic) || !academicTopicKey(topic)) return [];
      return [{kind:match[3] ? 'difficulty' : 'prior-knowledge', topic,
        value:match[3] ? 'I would like more practice with this topic.' : 'I already understand this topic.'}];
    });
  });
}

export function applyReviewedMemories(existing, approved) {
  const keys = new Set(approved.map(memory => academicTopicKey(memory.topic)));
  const isMastery = memory => ['prior-knowledge','difficulty'].includes(memory.kind);
  const retained = existing.filter(memory => !isMastery(memory) || !keys.has(academicTopicKey(memory.topic)));
  const reviewed = approved.map(memory => {
    const key = academicTopicKey(memory.topic);
    const restrictions = existing.filter(previous => isMastery(previous) &&
      academicTopicKey(previous.topic) === key && Array.isArray(previous.roles));
    if (!restrictions.length) return memory;
    // Correcting a fact must not widen any of its existing permissions.
    return { ...memory, roles: restrictions[0].roles.filter(role =>
      restrictions.every(previous => previous.roles.includes(role))) };
  });
  return [...retained, ...reviewed];
}
