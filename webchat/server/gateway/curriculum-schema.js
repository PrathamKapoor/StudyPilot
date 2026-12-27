const text = maxLength => ({ type: 'string', minLength: 1, maxLength });
const integer = (minimum, maximum) => ({ type: 'integer', minimum, maximum });
const array = (items, minItems, maxItems) => ({ type: 'array', minItems, maxItems, items });
const fields = properties => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const ids = choices => ({ type: 'string', enum: choices });
const identifier = text(32);

const calculation = {
  anyOf: [{ type: 'null' }, fields({
    operation: ids(['add', 'subtract', 'multiply', 'divide']),
    left: { type: 'number' }, right: { type: 'number' }, result: { type: 'number' },
  })],
};
const assessment = fields({
  question: text(400), choices: array(text(160), 2, 5), correct: integer(0, 4),
  explanation: text(650), calculation,
});
const outlineLesson = fields({ id: identifier, title: text(100), objective: text(240), minutes: integer(5, 90) });
const outline = fields({
  title: text(100),
  modules: array(fields({ id: identifier, title: text(100), objective: text(240),
    requires: array(identifier, 0, 4), lessons: array(outlineLesson, 1, 4) }), 1, 5),
});
const passageIds = Array.from({ length: 16 }, (_, index) => 'q' + (index + 1));

export function curriculumSchema(type, input, sources) {
  if (type === 'outline') return outline;
  const citations = array(fields({ sourceId: ids(sources.map(source => source.id)), quoteId: ids(passageIds) }), 1, 4);
  if (type === 'questions') return fields({ questions: array(fields({ assessment, citations }), 1, 3) });
  const lessons = input.module.lessons;
  const lesson = fields({
    id: ids(lessons.map(row => row.id)), body: { type: 'string', minLength: 120, maxLength: 5500 },
    citations, example: fields({ text: text(1100), calculation }), assessment,
  });
  return fields({ moduleId: ids([input.module.id]), lessons: array(lesson, lessons.length, lessons.length) });
}
