import { academicTopicKey } from './academic-memory.js';

const statement = /^(?:i\s+)?(?:(already\s+(?:know|understand)|(?:know|understand))\s+(.+)|(?:struggle with|have trouble with|always mess up)\s+(.+))$/i;

export function suggestStudyMemories(text) {
  if (typeof text !== 'string' || text.length > 500 || !/^\s*i\s+/i.test(text) ||
      /[\r\n"“”<>]|https?:|@|\b(?:today|this session|temporarily|just for)\b/i.test(text)) return [];
  const candidates = text.split(/(?:[.!?]\s+|\s+(?:but|and i)\s+)/i).slice(0,8).flatMap(clause => {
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
  const availability = /\bi\s+have\s+(\d{1,3})\s+minutes?\s+(?:each|every)\s+(day|evening|morning)\b/i.exec(text);
  if (availability && !/\b(?:except|but not|other than)\b/i.test(text) &&
      Number(availability[1]) >= 5 && Number(availability[1]) <= 120) {
    candidates.push({kind:'study-preference', topic:'Study availability',
      value:`${Number(availability[1])} minutes every ${availability[2].toLowerCase()}`});
  }
  if (/^\s*i prefer (?:worked )?examples(?: (?:first|over (?:theory|theoretical explanations)))?[.!]?\s*$/i.test(text)) {
    candidates.push({kind:'study-preference',topic:'Explanation style',value:'Worked examples'});
  }
  return candidates;
}

export function applyReviewedMemories(existing, approved) {
  const isMastery = memory => ['prior-knowledge','difficulty'].includes(memory.kind);
  const retained = existing.filter(memory => {
    const matching = approved.some(next => academicTopicKey(next.topic) === academicTopicKey(memory.topic) &&
      (next.kind === memory.kind || (isMastery(next) && isMastery(memory))));
    return !matching;
  });
  const reviewed = approved.map(memory => {
    const key = academicTopicKey(memory.topic);
    const restrictions = existing.filter(previous => (previous.kind === memory.kind ||
      (isMastery(previous) && isMastery(memory))) && academicTopicKey(previous.topic) === key && Array.isArray(previous.roles));
    if (!restrictions.length) return memory;
    // Correcting a fact must not widen any of its existing permissions.
    return { ...memory, roles: restrictions[0].roles.filter(role =>
      restrictions.every(previous => previous.roles.includes(role))) };
  });
  return [...retained, ...reviewed];
}
