import {catalog,validateCourse} from './curriculum.js';

export const PLANNED_COURSE_KEY='studypilot-approved-plan';

export function makeCourseDraft(answers) {
  const title=answers.topic.trim().slice(0,100);
  if (!title) throw Error('Enter a learning topic first.');
  const budget=Math.min(120,Math.max(5,Math.round(answers.minutes)||25));
  const category=`Personal course · ${answers.level}`;
  const description=`${answers.level} · ${budget} minutes per day${answers.deadline ? ` · Target ${answers.deadline}` : ''}`;
  const sections=[...new Set(answers.syllabus.split('\n').map(line=>line.replace(/^\s*(?:#+|[-*]|\d+\.)\s*/,'').trim()).filter(Boolean))].slice(0,12);
  const query=title.replace(/^(?:learn|study)\s+/i,'').toLowerCase();
  const existing=catalog.find(course=>course.title.toLowerCase()===query || course.modules.some(module=>module.lessons.some(lesson=>lesson.title.toLowerCase().includes(query))));
  const modules=existing && !sections.length ? structuredClone(existing.modules) : (sections.length ? sections : [title]).map(topic=>({
    title:topic.slice(0,100), lessons:[{
      title:topic.slice(0,100), minutes:budget, objective:`Explain ${topic.slice(0,120)} in your own words and work through one example.`,
      body:'Use a trusted course reference or your syllabus to study this topic. Capture the key definition, check a worked example, then try to explain the idea from memory. This is a study outline for you to complete with source material.',
      example:'Choose a worked example from your source. Cover the explanation, predict the next step, then compare your reasoning with the reference.',
      quiz:{question:'Which action best checks whether you understood this lesson?',choices:['Explain it from memory and verify it against the source','Read the title again','Mark it complete without checking','Copy an answer without reviewing it'],correct:0,explanation:'Retrieval and source checking reveal what you can explain and what needs more practice.'},
    }],
  }));
  return {course:validateCourse({id:`planned-${crypto.randomUUID()}`,title,description,category,modules}),budget,hasAuthoredLessons:Boolean(existing && !sections.length)};
}
