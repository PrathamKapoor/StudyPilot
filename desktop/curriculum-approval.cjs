'use strict';
const { randomUUID } = require('node:crypto');
const { cleanCourse, integer, text } = require('./learning.cjs');

const externalId = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,31}$/.test(value);
const sentence = value => value.normalize('NFKC').replace(/\s+/g, ' ').trim();
const fail = () => { throw Error('The module, citations or prerequisite order do not match the reviewed outline.'); };
const domain = /(?:^|\.)(?:nptel\.ac\.in|swayam\.gov\.in|openstax\.org|python\.org|developer\.mozilla\.org|nodejs\.org|w3\.org|rfc-editor\.org|oceanservice\.noaa\.gov)$|(?:\.edu|\.ac\.uk|\.ac\.in|\.edu\.au|\.edu\.sg)$/i;

function readableSource(source) {
  const url = new URL(source.url);
  if (!/^s-[0-9a-f]{14}$/.test(source.id) || url.protocol !== 'https:' || !domain.test(url.hostname) || url.username || url.password || url.port || url.search
    || source.availability !== 'retrieved' || typeof source.accessedAt !== 'string' || !Number.isFinite(Date.parse(source.accessedAt))) fail();
  return { id: source.id, url: url.href, title: text(source.title, 200, true), publisher: text(source.publisher, 200, true),
    locator: text(source.locator, 200, true), excerpt: text(source.excerpt, 1000, true), accessedAt: source.accessedAt,
    usage: text(source.usage, 240, true), type: text(source.type, 20, true), availability: 'retrieved' };
}

function reviewedUrls(values) {
  if (!Array.isArray(values) || values.length > 3) fail();
  return values.map(value => {
    if (typeof value !== 'string' || value.length > 2000) fail();
    let url;
    try { url = new URL(value); } catch { fail(); }
    if (url.protocol !== 'https:' || !domain.test(url.hostname) || url.username || url.password || url.port || url.search) fail();
    return value;
  });
}

function normalizeOutline(outline) {
  if (!Array.isArray(outline?.modules) || outline.modules.length < 1 || outline.modules.length > 5) fail();
  const names = new Set(), lessonNames = new Set();
  return { title: text(outline.title, 100, true), modules: outline.modules.map(row => {
    if (!externalId(row?.id) || names.has(row.id) || !Array.isArray(row.requires) || new Set(row.requires).size !== row.requires.length
      || row.requires.some(key => !names.has(key)) || !Array.isArray(row.lessons) || !row.lessons.length || row.lessons.length > 4) fail();
    names.add(row.id);
    return { id: row.id, title: text(row.title, 100, true), objective: text(row.objective, 240, true),
      requires: row.requires, lessons: row.lessons.map(item => {
        if (!externalId(item?.id) || lessonNames.has(item.id)) fail();
        lessonNames.add(item.id);
        return { id: item.id, title: text(item.title, 100, true), objective: text(item.objective, 240, true), minutes: integer(item.minutes, 5, 90) };
      }) };
  }) };
}

function approveModule(input, previous) {
  if (input.approve !== true || !input.outline || !input.module || !Array.isArray(input.sources) || input.sources.length > 5) fail();
  if (input.reviewedSourceUrls !== undefined) reviewedUrls(input.reviewedSourceUrls);
  const normalized = normalizeOutline(input.outline);
  if (previous && JSON.stringify(previous.gatewayOutline) !== JSON.stringify(normalized)) fail();
  const module = normalized.modules.find(row => row.id === input.module.moduleId);
  const accepted = previous?.gatewayModules || [];
  if (!module || accepted.some(row => row.remoteId === module.id) || module.requires.some(id => !accepted.some(row => row.remoteId === id))
      || !Array.isArray(input.module.lessons) || input.module.lessons.length !== module.lessons.length) fail();
  const refs = [];
  const sources = input.sources.map(readableSource);
  const approved = module.lessons.map((lesson, i) => {
    const generated = input.module.lessons[i], localId = randomUUID();
    if (generated?.id !== lesson.id || !Array.isArray(generated.citations) || !generated.citations.length || generated.citations.length > 4) fail();
    const citations = generated.citations.map(citation => {
      const source = sources.find(item => item.id === citation.sourceId);
      const quote = sentence(text(citation.quote, 350, true));
      if (!source || quote.length < 18 || !sentence(source.excerpt).includes(quote)) fail();
      return { ...source, quote };
    });
    refs.push([localId, citations]);
    const quiz = generated.assessment;
    return { id: localId, title: lesson.title, objective: lesson.objective, minutes: lesson.minutes,
      type: 'Reading', body: text(generated.body, 5500, true), example: text(generated.example?.text, 1100, true),
      requires: module.requires.map(id => accepted.find(row => row.remoteId === id).lastLesson),
      sources: [], quiz: { question: quiz?.question, choices: quiz?.choices, correct: quiz?.correct, explanation: quiz?.explanation } };
  });
  const localModule = { id: randomUUID(), title: module.title, lessons: approved };
  const clean = cleanCourse({
    ...previous, title: previous?.title || normalized.title, id: previous?.id || randomUUID(),
    minutes: previous?.minutes || integer(input.minutes, 5, 120),
    modules: [...(previous?.modules || []), localModule],
  });
  return {
    ...previous, ...clean, created: previous?.created || Date.now(), activeLesson: previous?.activeLesson || approved[0].id,
    progress: previous?.progress || {}, materials: previous?.materials || [], gatewayOutline: normalized,
    gatewaySourceUrls: previous?.gatewaySourceUrls || input.reviewedSourceUrls,
    gatewayIntent: previous?.gatewayIntent || { level: ['beginner', 'intermediate', 'review'].includes(input.level) ? input.level : 'beginner',
      topic: text(input.topic || normalized.title, 180, true) },
    gatewayModules: [...accepted, { remoteId: module.id, localId: localModule.id, lastLesson: approved.at(-1).id }],
    gatewayEvidence: { ...previous?.gatewayEvidence, ...Object.fromEntries(refs) },
  };
}
module.exports = { approveModule, normalizeOutline, reviewedUrls };
