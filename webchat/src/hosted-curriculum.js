import { publicSourceUrl } from './student-inference.js';
import { validateCourse } from './curriculum.js';

export function materializeHostedCourse(outline, modules, answers) {
  if (modules.length !== outline.modules.length || new Set(modules.map(row => row.draft.moduleId)).size !== modules.length) {
    throw Error('Generate and review every module before approving this course.');
  }
  const sources = new Map();
  const normalize = text => text.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
  const course = {
    id: 'hosted-' + crypto.randomUUID(), title: outline.title,
    description: 'Online course draft · Review the lessons and citations before studying.',
    category: 'Public source course', deadline: answers.deadline,
    modules: outline.modules.map(module => {
      const generated = modules.find(row => row.draft.moduleId === module.id);
      if (!generated || generated.draft.lessons.length !== module.lessons.length) throw Error('The module does not match the outline.');
      return {
        title: module.title,
        lessons: module.lessons.map(stub => {
          const lesson = generated.draft.lessons.find(row => row.id === stub.id);
          if (!lesson?.citations?.length) throw Error('A lesson has no verified evidence.');
          const citations = lesson.citations.map(({sourceId,quote})=>{
            const source = generated.sources.find(row => row.id === sourceId);
            if (!source || typeof source.excerpt !== 'string' || typeof quote !== 'string' ||
              !normalize(quote) || !normalize(source.excerpt).includes(normalize(quote))) {
              throw Error('A citation does not match a retrieved source.');
            }
            const url = publicSourceUrl(source.url);
            if (!url || typeof source.title !== 'string' || typeof source.locator !== 'string') {
              throw Error('A citation has invalid public source details.');
            }
            const key = JSON.stringify([url, source.locator, source.excerpt]);
            let evidence = sources.get(key);
            if (!evidence) {
              evidence = { label: 'Public evidence · '+(sources.size+1)+' · '+sourceId, kind:'text',
                text:source.title+'\n'+url+'\n'+source.excerpt };
              sources.set(key,evidence);
            }
            const { label } = evidence;
            return {label,url,text:label+' · '+source.title+' · '+source.locator+' · '+url+' · “'+quote+'”'};
          });
          const {question, choices, correct, explanation} = lesson.assessment;
          return { title:stub.title, minutes:stub.minutes, objective:stub.objective, body:lesson.body, example:lesson.example.text,
            citation:citations[0].text, evidenceLabels:[...new Set(citations.map(row=>row.label))],
            publicSources:[...new Set(citations.map(row=>row.url))].slice(0,3),
            bodyCitations:citations.map(row=>row.text), quiz:{question,choices,correct,explanation} };
        }),
      };
    }),
  };
  if(sources.size>20) throw Error('This course has too many evidence sources for a single local course.');
  return {course:validateCourse(course), sources:[...sources.values()], budget:answers.minutes, hasAuthoredLessons:false, duplicates:0};
}
