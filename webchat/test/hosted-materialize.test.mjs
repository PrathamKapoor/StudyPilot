import test from 'node:test';
import assert from 'node:assert/strict';
import { appendHostedModules, materializeHostedCourse } from '../src/hosted-curriculum.js';

test('approval shares identical evidence across course modules and retains all lesson links', () => {
  const sources = Array.from({length:5}, (_, index) => ({
    id: 's-'+index, url: 'https://example.edu/book',
    title: 'Network Engineering', locator: 'Chapter '+index,
    excerpt: 'An approved reading used throughout the course.',
  }));
  const outline = {title:'Network Engineering',modules:[]};
  const generated = [];
  for (let module = 0; module < 5; module++) {
    const id = 'm'+module;
    const stubs = Array.from({length:2}, (_, index) => ({
      id: id+'-l'+index,title:'Lesson '+index,objective:'Review the chapter material.',minutes:20,
    }));
    outline.modules.push({id,title:'Module '+module,lessons:stubs});
    generated.push({sources,draft:{moduleId:id,lessons:stubs.map((stub,index)=>({
      id:stub.id, body:'A local lesson in a synthetic course fixture.',
      example:{text:'Trace the example using the supplied reading.'},
      citations:sources.slice(index===0?0:3,index===0?3:5).map(source=>({
        sourceId:source.id,quote:'An approved reading used throughout the course.',
      })),
      assessment:{question:'Which document is the approved reading?',choices:['The source','An unrelated note'],correct:0,explanation:'Use the approved source.'},
    }))}});
  }
  const result = materializeHostedCourse(outline, generated, {minutes:45});
  assert.equal(result.sources.length,5);
  assert.equal(result.course.modules.length,5);
  const expected = result.course.modules[0].lessons.map(lesson=>lesson.evidenceLabels);
  for (const module of result.course.modules) assert.deepEqual(module.lessons.map(lesson=>lesson.evidenceLabels),expected);

  const courseId = 'hosted-58629cbc-89e4-4aba-a2c8-2a22ac909450';
  const downloaded = materializeHostedCourse(outline,generated.slice(0,1),{minutes:45},courseId);
  assert.equal(downloaded.course.modules.length,1);
  assert.match(downloaded.course.description,/1 of 5 modules ready/);
  const completed = materializeHostedCourse(outline,generated,{minutes:45},courseId);
  const prior = {...downloaded.course,sources:downloaded.sources};
  const next = {...completed.course,sources:completed.sources};
  assert.deepEqual(appendHostedModules(prior,next),next);
  const renamed = {...prior.modules[0],title:'Locally edited',lessons:prior.modules[0].lessons.map(lesson=>({...lesson,title:'Edited: '+lesson.title}))};
  assert.deepEqual(appendHostedModules({...prior,modules:[renamed]},next).modules[0],renamed);
  const changed = {...renamed,lessons:renamed.lessons.map(lesson=>({...lesson,body:'Locally changed explanation'}))};
  assert.throws(()=>appendHostedModules({...prior,modules:[changed]},next),/saved lessons changed/);
  assert.throws(()=>materializeHostedCourse(outline,generated.slice(1,2),{minutes:45},courseId),/Generate and review/);
});
