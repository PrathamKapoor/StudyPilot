'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { recommendedMinutes, reviewDue } = require('./adaptive.cjs');
const { approveModule } = require('./curriculum-approval.cjs');
const { gatewayRequest } = require('./gateway-client.cjs');

test('time, quiz outcomes, difficulty and feedback influence bounded schedules and reviews', () => {
  const lesson = { minutes: 25 };
  const observed = { studySeconds: 2700, attempts: [{ correct: false }], difficulty: 'Hard', timingFeedback: 'more-time' };
  assert.ok(recommendedMinutes(lesson, compared(observed), false) > recommendedMinutes(lesson, undefined, false));
  assert.ok(recommendedMinutes(lesson, observed, false) > recommendedMinutes(lesson, { ...observed, timingFeedback: 'less-time' }, false));
  assert.ok(reviewDue(observed, 0) < reviewDue({ attempts: [{ correct: true }, { correct: true }, { correct: true }] }, 0));
  function compared(data) { return { ...data, timingFeedback: 'about-right' }; }
});

test('approved modules accumulate locally in dependency order and keep existing progress', () => {
  const listed = (id, requires) => ({ id, title: 'Energy ' + id, objective: 'Explain energy transfer.', requires,
    lessons: [{ id: id + '-lesson', minutes: 20, title: 'Energy transfer', objective: 'Describe the energy transfer.' }] });
  const outline = { title: 'Thermodynamics', modules: [listed('m1', []), listed('m2', ['m1'])] };
  const excerpt = 'Energy crosses the boundary when work is done on the system.';
  const sources = [{ id: 's-1234567890abcd', url: 'https://openstax.org/reference', title: 'Energy',
    publisher: 'OpenStax', locator: 'Energy transfer', excerpt, accessedAt: '2026-12-25T12:00:00Z',
    usage: 'Linked reference.', type: 'html', availability: 'retrieved' }];
  const module = id => ({ moduleId: id, lessons: [{ id: id + '-lesson', body: excerpt,
    example: { text: 'Compressing a gas transfers energy.' }, assessment: { question: 'Does work transfer energy?', choices: ['Yes', 'No'], correct: 0,
      explanation: 'Work transfers energy across the boundary.' }, citations: [{ sourceId: sources[0].id, quote: excerpt }] }] });
  const input = { approve: true, outline, sources, minutes: 20 };
  assert.throws(() => approveModule({ ...input, module: module('m2') }), /prerequisite/i);
  assert.throws(() => approveModule({ ...input, approve: false, module: module('m1') }));
  const first = approveModule({ ...input, module: module('m1') });
  const lessonId = first.activeLesson;
  first.progress[lessonId] = { complete: true };
  const second = approveModule({ ...input, module: module('m2') }, first);
  assert.equal(second.progress[lessonId].complete, true);
  assert.equal(second.modules.at(-1).lessons[0].requires[0], lessonId);
  assert.equal(second.gatewayEvidence[lessonId][0].quote, excerpt);
});

test('desktop treats a gateway disconnect without a terminal event as incomplete', async () => {
  const request = { version: 1, publicOnly: true, requestId: '2cdcba8c-061d-48d0-a7df-f83593f17895' };
  const event = { version: 1, requestId: request.requestId, sequence: 1, type: 'chat_delta', data: { text: 'partial' } };
  const emitted = [];
  await assert.rejects(gatewayRequest('https://example.test/api/v1/inference', request, {
    token: 'test', signal: new AbortController().signal, emit: item => emitted.push(item),
    fetcher: async () => new Response('data: ' + JSON.stringify(event) + '\n\n', { headers: { 'content-type': 'text/event-stream' } }),
  }), /closed before/);
  assert.deepEqual(emitted, [event]);
});
