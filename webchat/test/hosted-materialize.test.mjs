import test from 'node:test';
import assert from 'node:assert/strict';
import { materializeHostedCourse } from '../src/hosted-curriculum.js';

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
});
