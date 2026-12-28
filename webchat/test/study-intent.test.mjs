import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretStudyRequest, starterTopics } from '../src/study-intent.js';

const exact = 'plan a cource for me to lean DSA especially AV;L and RB treees';

test('the production failure keeps the original text and both requested emphases', () => {
 for (const input of [exact, 'plan a course for me to lean DSA especially AV;L and RB treees']) {
  const result = interpretStudyRequest(input);
  assert.equal(result.original, input);
  assert.equal(result.type, 'create_course');
  assert.equal(result.topic, 'Data Structures and Algorithms especially AVL and Red-Black trees');
  assert.match(starterTopics(result.topic), /Compare AVL and Red-Black trees/);
 }
});

test('technical syntax, ambiguity, and multilingual requests are treated explicitly', () => {
 assert.equal(interpretStudyRequest('explain red black deletion').type, 'explain_concept');
 assert.equal(interpretStudyRequest('teach me avl n rb trees').type, 'create_course');
 assert.equal(interpretStudyRequest('kal exam hai avl samjha de').type, 'explain_concept');
 assert.equal(interpretStudyRequest('i wanna lern data strctures').topic, 'data structures');
 assert.equal(interpretStudyRequest('make a 5 day plan for SE').needsClarification, true);
 assert.equal(interpretStudyRequest('learn os').needsClarification, true);
 assert.equal(interpretStudyRequest('study tips for exams').type, 'general_conversation');
 const code = interpretStudyRequest('explain x=y+1');
 assert.equal(code.codeLike, true);
 assert.equal(code.topic, 'x=y+1');
 assert.equal(interpretStudyRequest('explain that', {topic:'heat transfer'}).topic, 'heat transfer');
});

const subjects = [
 'AVL deletion', 'behavioural economics', 'photon polarization', 'soil mechanics', 'fiscal federalism',
 'French prosody', 'visual perception', 'SQL normalization', 'tourism policy', 'vector calculus',
 'Fouling in heat exchangers', 'accounting reserves', 'queueing networks', 'document provenance', 'ritual history',
 'labor economics', 'digital logic', 'ornithology', 'public health statistics', 'operational research',
];
const scenarios = [
 ['create_course', topic => 'i wanna lern '+topic],
 ['create_course', topic => 'make me a cource on '+topic],
 ['explain_concept', topic => 'could you expain '+topic],
 ['compare_topics', topic => 'compare '+topic+' with its closest alternative'],
 ['generate_quiz', topic => 'quiz me on '+topic],
 ['revise_topic', topic => 'recap '+topic],
 ['solve_question', topic => 'calculate a basic '+topic+' example'],
 ['find_resources', topic => 'recommend resources for '+topic],
 ['create_timetable', topic => 'build a timetable for '+topic],
 ['analyse_syllabus', topic => 'review the syllabus for '+topic],
 ['general_conversation', topic => 'I liked my class about '+topic],
];
test('220 varied local benchmark utterances retain their subject and route safely', () => {
 let correct = 0, total = 0;
 for (const topic of subjects) for (const [expected, sentence] of scenarios) {
  const input = sentence(topic);
  const result = interpretStudyRequest(input);
  total++;
  correct += Number(result.type === expected);
  assert.equal(result.original, input);
  if (expected === 'explain_concept' || expected === 'create_course') assert.equal(result.topic, topic);
 }
 assert.equal(total, 220);
 assert.ok(correct/total >= 0.95, 'correct routes: '+correct+' / '+total);
 console.log('Locally authored benchmark: '+correct+' / '+total+' matching intents.');
});

test('local classifier recognizes indirect requests across unseen subjects without rewriting the message', () => {
 for (const [type,query] of [
  ['create_course','I would appreciate a beginner curriculum in marine ecology'],
  ['generate_quiz','Could you put my knowledge of medieval textiles to the test?'],
  ['modify_course','Could we drop the introductory unit from our current ceramics course?'],
  ['analyse_syllabus','What does my printed syllabus expect me to cover?'],
  ['explain_concept','Mujhe plate tectonics samjhao please'],
 ]) {
  const result=interpretStudyRequest(query);
  assert.equal(result.type,type,query);
  assert.equal(result.original,query);
 }
});

test('embedding confidence alone cannot create a workflow', () => {
  const input = 'Could you design progressively harder work on spectral mixtures?';
  assert.equal(interpretStudyRequest(input).type, 'general_conversation');
  assert.equal(interpretStudyRequest(input, {semanticIntent:{type:'generate_quiz',score:.8,margin:.3}}).type, 'general_conversation');
  const request = interpretStudyRequest(input, {semanticIntent:{type:'create_course',score:.54,margin:.18}});
  assert.equal(request.type, 'create_course');
  assert.equal(request.topic, 'spectral mixtures');
  assert.equal(request.original, input);
  assert.equal(request.confirmCourseRoute, true);
  assert.equal(interpretStudyRequest('x = sin(t)', {semanticIntent:'create_course'}).codeLike, true);
});

test('an unseen learning-path request receives a local course suggestion before navigation', () => {
  const input = 'Can you organise a learning path on sediment transport?';
  const result = interpretStudyRequest(input);
  assert.equal(result.type, 'create_course');
  assert.equal(result.topic, 'sediment transport');
  assert.equal(result.confirmCourseRoute, true);
  assert.equal(result.semanticEligible, false);
});

test('course cards retain the requested subject and instructor', () => {
  const input = 'Open up a new course card for Introductory Marine Ecology with Professor Alvarez.';
  const result = interpretStudyRequest(input);
  assert.equal(result.type, 'create_course');
  assert.equal(result.topic, 'Introductory Marine Ecology');
  assert.equal(result.instructor, 'Professor Alvarez');
  assert.equal(result.needsClarification, false);
});

test('a beginner course keeps its subject while retaining the original request', () => {
  const input = 'Teach me thermodynamics from scratch.';
  const result = interpretStudyRequest(input);
  assert.equal(result.type, 'create_course');
  assert.equal(result.topic, 'thermodynamics.');
  assert.equal(result.original, input);
});

test('course subjects omit the introductory preposition', () => {
  assert.equal(interpretStudyRequest('Plan a course in behavioural economics.').topic, 'behavioural economics.');
});

test('semantic evidence can resolve an implicit request while explicit commands retain precedence', () => {
  const inferred = interpretStudyRequest('Can you organise a learning path on sediment transport?', {
    semanticIntent: {type:'create_course', score:.48, margin:.09},
  });
  assert.equal(inferred.topic, 'sediment transport');
  const explicit = interpretStudyRequest('Explain normalization in DBMS.', {
    semanticIntent: {type:'create_course', score:.8, margin:.4},
  });
  assert.equal(explicit.type, 'explain_concept');
  const lexical = interpretStudyRequest('Put together an introductory curriculum on coastal geomorphology', {
    semanticIntent: {type:'modify_course', score:.42, margin:.07},
  });
  assert.equal(lexical.type, 'create_course');
});

test('implicit requests for a course retain the entire subject', () => {
  for (const [input, topic] of [
    ['I need a study roadmap for linear algebra', 'linear algebra'],
    ['Can we start from the basics of heat transfer in buildings?', 'heat transfer in buildings'],
    ['I want a structured learning plan for organic chemistry', 'organic chemistry'],
  ]) {
    const result = interpretStudyRequest(input, {topic: 'calculus'});
    assert.equal(result.type, 'create_course', input);
    assert.equal(result.topic, topic, input);
    assert.equal(result.original, input);
    assert.equal(result.explicit, false);
  }
});

test('a study roadmap mention alone does not request a course', () => {
  assert.equal(interpretStudyRequest('I saw a structured learning plan for organic chemistry').type, 'general_conversation');
  assert.equal(interpretStudyRequest('What is a study roadmap for linear algebra?').type, 'explain_concept');
});

test('doubts stay in chat when course and quiz wording suggests another route', () => {
  for (const [input, type] of [
    ['I need help with a question from my beginner curriculum in statistics.', 'solve_question'],
    ['I have a doubt about how to set up a course with weekly lessons in the portal.', 'explain_concept'],
    ['I don’t get how the answer key got 12.', 'explain_concept'],
    ['Where did I go wrong in question 7 from the quiz we just studied?', 'solve_question'],
  ]) {
    assert.equal(interpretStudyRequest(input).type, type, input);
    for (const suggested of ['create_course', 'generate_quiz']) {
      const result = interpretStudyRequest(input, {semanticIntent: {type: suggested, score: .8, margin: .4}});
      assert.equal(result.type, type, input);
      assert.equal(result.original, input);
      assert.equal(result.explicit, false);
    }
  }
});

test('a doubt about an equation preserves technical syntax', () => {
  const input = 'I am stuck on this equation: 2x + 3 = 9';
  const result = interpretStudyRequest(input, {semanticIntent: 'create_course'});
  assert.equal(result.type, 'solve_question');
  assert.equal(result.codeLike, true);
  assert.equal(result.topic, input);
});

test('explicit commands take precedence when their subjects mention doubts', () => {
  for (const [input, type] of [
    ['Create a course on how to help students who are stuck on a problem', 'create_course'],
    ['Quiz me on this material because I have a doubt about matrix rank', 'generate_quiz'],
    ['Solve this question from my study roadmap for linear algebra', 'solve_question'],
  ]) {
    const result = interpretStudyRequest(input);
    assert.equal(result.type, type, input);
    assert.equal(result.explicit, true);
  }
});

test('asking for help creating a course still starts planning',()=>{
 const result=interpretStudyRequest('I need help creating a course on physics');
 assert.equal(result.type,'create_course');
 assert.equal(result.topic,'physics');
});

test('negated instructions cannot trigger an inferred workflow', () => {
  const semanticIntent = {type:'create_course',score:.81,margin:.42};
  const denied = interpretStudyRequest("I don't want a course with weekly lessons about textile conservation.", {semanticIntent});
  assert.equal(denied.type, 'general_conversation');
  assert.equal(denied.semanticEligible, false);
  const redirected = interpretStudyRequest("Don't prepare a quiz, just explain phase transitions.", {semanticIntent});
  assert.equal(redirected.type, 'explain_concept');
  assert.equal(redirected.topic, 'phase transitions.');
});

test('compound commands preserve order and resolve a follow-up subject without dropping the original', () => {
  const input = 'Explain Markov chains and quiz me on this material.';
  const request = interpretStudyRequest(input);
  assert.equal(request.type, 'explain_concept');
  assert.equal(request.topic, 'Markov chains');
  assert.equal(request.additionalIntents[0].type, 'generate_quiz');
  assert.equal(request.additionalIntents[0].topic, 'Markov chains');
  assert.equal(request.original, input);
  assert.equal(interpretStudyRequest('Explain rock strata and sedimentary basins').topic, 'rock strata and sedimentary basins');
});
