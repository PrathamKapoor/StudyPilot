import { readFileSync } from 'node:fs';
import { interpretStudyRequest } from '../src/study-intent.js';
import { rankAcademicMemories } from '../src/academic-memory.js';

const dataset = JSON.parse(readFileSync(new URL('./fixtures/ps08-independent-v1.json',import.meta.url),'utf8'));
const confusion = Object.create(null);
let correct = 0;
for (const [input, expected] of dataset.intents) {
  const actual = interpretStudyRequest(input).type;
  const counts = confusion[expected] ??= Object.create(null);
  counts[actual] = (counts[actual] ?? 0) + 1;
  if (actual === expected) correct++;
}

let truePositives = 0;
let falsePositives = 0;
let falseNegatives = 0;
const failureSample = [];
for (const [query,topics,expected] of dataset.retrieval) {
  const memories = topics.map((topic,index) => ({topic,index,kind:'difficulty',value:'Study this topic'}));
  const actual = rankAcademicMemories({memories},'planner',query).map(row => row.index);
  truePositives += actual.filter(index => expected.includes(index)).length;
  falsePositives += actual.filter(index => !expected.includes(index)).length;
  falseNegatives += expected.filter(index => !actual.includes(index)).length;
  if (failureSample.length < 5 && (actual.length !== expected.length || !expected.every(index => actual.includes(index)))) {
    failureSample.push({query,expected:expected.map(index => topics[index]),actual:actual.map(index => topics[index])});
  }
}
console.log(JSON.stringify({
  intent:{cases:dataset.intents.length,correct,confusion},
  retrieval:{cases:dataset.retrieval.length,truePositives,falsePositives,falseNegatives,
    precision:truePositives/(truePositives+falsePositives)||0,recall:truePositives/(truePositives+falseNegatives)||0,failureSample},
},null,2));
