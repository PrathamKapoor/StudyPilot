import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanModule, coverage } from '../server/gateway/curriculum.js';

const outline = { title: 'Energy', modules: [
  { id: 'm1', title: 'Energy accounting', objective: 'Calculate the change in energy.',
    requires: [], lessons: [{ id: 'l1', title: 'Energy transfer', objective: 'Calculate the change in energy.', minutes: 20 }] },
] };
const excerpt = 'For a closed system, the change in internal energy equals heat added minus work done by the system.';
const source = { id: 's1', excerpt };
const lesson = {
  id: 'l1', body: excerpt + ' Work done by the system reduces its stored energy. A negative value for work describes work done on the system.',
  citations: [{ sourceId: 's1', quote: excerpt }],
  example: { text: 'Ten joules of heat minus four joules of work.', calculation: { operation: 'subtract', left: 10, right: 4, result: 6 } },
  assessment: { question: 'What is the change in energy?', choices: ['6 J', '14 J'], correct: 0, explanation: 'Subtract work done by the system from the heat added.', calculation: { operation: 'subtract', left: 10, right: 4, result: 6 } },
};

test('outline-only lesson bodies are rejected at generation and coverage', () => {
  for (const body of [
    '## Energy transfer fundamentals\n## Heat and work in closed systems\n## Internal energy and sign conventions\n## Applications and practice exercises',
    '1. Energy transfer fundamentals\n2. Heat and work in closed systems\n3. Internal energy and sign conventions\n4. Applications and practice exercises',
  ]) {
    const draft = { moduleId: 'm1', lessons: [{ ...lesson, body }] };
    assert.throws(() => cleanModule(draft, outline, 'm1', [source]), /explanation/i);
    assert.throws(() => coverage(outline, [draft]), /explanation/i);
  }
});

test('explanatory bullets and worked steps remain valid lesson bodies', () => {
  for (const body of [
    '- Heat entering a closed system increases its internal energy when no work is performed.\n- Work done by the system transfers energy out, so subtract it from the heat added.',
    'Worked example:\n1. Add 10 J of heat to the system.\n2. Subtract 4 J of work done by the system.\n3. The internal energy therefore increases by 6 J.',
    lesson.body + '\n- Heat transfer\n- Work',
  ]) {
    const draft = { moduleId: 'm1', lessons: [{ ...lesson, body }] };
    const cleaned = cleanModule(draft, outline, 'm1', [source]);
    assert.equal(coverage(outline, [cleaned]).complete, true);
  }
});
