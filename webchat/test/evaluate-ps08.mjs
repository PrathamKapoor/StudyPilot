import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { interpretStudyRequest } from '../src/study-intent.js';
import { rankAcademicMemories } from '../src/academic-memory.js';

const bytes = readFileSync(new URL('./fixtures/ps08-independent-v1.json',import.meta.url));
const datasetSha256 = createHash('sha256').update(bytes.toString('utf8').replace(/\r\n/g, '\n').replace(/\n/g, '\r\n')).digest('hex');
if (datasetSha256 !== '5c287c5b88f8678bb24c37fd069493c1a253167a8d20c8f304a6abda495175e9') {
  throw new Error('The frozen PS08 fixture has changed.');
}
const dataset = JSON.parse(bytes);
const confusion = Object.create(null);
let correct = 0;
let unmatched = 0;
for (const [input, expected] of dataset.intents) {
  const actual = interpretStudyRequest(input).type;
  const counts = confusion[expected] ??= Object.create(null);
  counts[actual] = (counts[actual] ?? 0) + 1;
  if (actual === expected) correct++;
  if (actual === 'general_conversation' && expected !== actual) unmatched++;
}

const labels = new Set([...Object.keys(confusion), ...Object.values(confusion).flatMap(Object.keys)]);
const f1ByIntent = Object.fromEntries([...labels].map(label => {
  const tp = confusion[label]?.[label] ?? 0;
  const predicted = Object.values(confusion).reduce((total, row) => total + (row[label] ?? 0), 0);
  const expected = Object.values(confusion[label] ?? {}).reduce((total, count) => total + count, 0);
  return [label, 2 * tp / (predicted + expected) || 0];
}));
const macroF1 = Object.values(f1ByIntent).reduce((total, value) => total + value, 0) / labels.size;
let emptyResults = 0;
let truePositives = 0;
let falsePositives = 0;
let falseNegatives = 0;
const failureSample = [];
for (const [query,topics,expected] of dataset.retrieval) {
  const memories = topics.map((topic,index) => ({topic,index,kind:'difficulty',value:'Study this topic'}));
  const actual = rankAcademicMemories({memories},'planner',query).map(row => row.index);
  if (!actual.length) emptyResults++;
  truePositives += actual.filter(index => expected.includes(index)).length;
  falsePositives += actual.filter(index => !expected.includes(index)).length;
  falseNegatives += expected.filter(index => !actual.includes(index)).length;
  if (failureSample.length < 5 && (actual.length !== expected.length || !expected.every(index => actual.includes(index)))) {
    failureSample.push({query,expected:expected.map(index => topics[index]),actual:actual.map(index => topics[index])});
  }
}
console.log(JSON.stringify({
  datasetSha256,
  intent:{cases:dataset.intents.length,correct,accuracy:correct/dataset.intents.length,macroF1,f1ByIntent,unmatched,confusion},
  retrieval:{cases:dataset.retrieval.length,truePositives,falsePositives,falseNegatives,emptyResults,f1:2*truePositives/(2*truePositives+falsePositives+falseNegatives)||0,
    precision:truePositives/(truePositives+falsePositives)||0,recall:truePositives/(truePositives+falseNegatives)||0,failureSample},
},null,2));
