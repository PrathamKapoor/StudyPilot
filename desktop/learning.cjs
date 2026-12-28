'use strict';
const { randomUUID } = require('node:crypto');
const { authoredLessonSelection, matchLibrary, glossaryTopics, grounded } = require('../webchat/src/planning.js');
const { starterTopics } = require('../webchat/src/study-intent.js');
const { authoredPractice, packReferences } = require('../webchat/src/lesson-packs.js');
const { recommendedMinutes } = require('./adaptive.cjs');
const { planBeforeDeadline } = require('../webchat/src/semester.js');
const accessDate = '2026-12-25';
const physics = 'https://openstax.org/books/university-physics-volume-2/pages/';
const sources = Object.freeze({
  ...Object.fromEntries(Object.entries(packReferences).map(([key, [title, url]]) => [key, {
    title, url, publisher: title, locator: 'Optional reading', type: 'External reference',
    license: 'Linked reference only. See publisher terms.',
  }])),
  avl: { publisher: 'MIT OpenCourseWare', title: 'Introduction to Algorithms', locator: 'Lecture 7 · Binary Trees, Part 2: AVL', url: 'https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/pages/lecture-notes/', accessDate, type: 'University lecture notes', license: 'Linked reference only. See course terms.', availability: 'Checked' },
  redBlack: { publisher: 'Open Data Structures', title: 'Red-Black Trees', locator: 'Chapter 9', url: 'https://opendatastructures.org/ods-java/9_Red_Black_Trees.html', accessDate, type: 'Open textbook', license: 'Linked reference only. See book terms.', availability: 'Checked' },
  nptel: { publisher: 'NPTEL / IIT Delhi', title: 'Data Structures and Algorithms', locator: 'Lessons 11 and 12 · AVL Trees', url: 'https://nptel.ac.in/courses/106102064', accessDate, type: 'University lecture index', license: 'Linked reference only. Publisher lists CC BY-NC-SA.', availability: 'Checked' },
  systems: { publisher: 'OpenStax', title: 'University Physics Volume 2', locator: '§3.1 Thermodynamic Systems', url: physics + '3-1-thermodynamic-systems', accessDate, type: 'Open textbook', license: 'Linked reference only. See book license.', availability: 'Checked' },
  law: { publisher: 'OpenStax', title: 'University Physics Volume 2', locator: '§3.3 First Law of Thermodynamics', url: physics + '3-3-first-law-of-thermodynamics', accessDate, type: 'Open textbook', license: 'Linked reference only. See book license.', availability: 'Checked' },
  processes: { publisher: 'OpenStax', title: 'University Physics Volume 2', locator: '§3.4 Thermodynamic Processes', url: physics + '3-4-thermodynamic-processes', accessDate, type: 'Open textbook', license: 'Linked reference only. See book license.', availability: 'Checked' },
});

function lesson(title, objective, body, example, question, choices, correct, explanation, source, type = 'Reading', minutes = 25) {
  return { title, objective, body, example, minutes, type, sources: [source], quiz: { question, choices, correct, explanation } };
}
const avl = [
  lesson('Tree height and balance', 'Calculate a balance factor and locate the first unbalanced ancestor.',
    'An AVL tree is a binary search tree with a height constraint at every node. The search ordering still holds: smaller keys go left and larger keys go right. We will count edges, so a leaf has height 0 and a missing child has height −1. A node has height one plus the larger of its child heights.\n\nSubtract the right height from the left height to get the balance factor. Values −1, 0 and 1 satisfy the AVL constraint. After an insertion, follow the search path back toward the root. Recalculate heights along that path and stop at the lowest node whose factor has magnitude two. That is the first point that needs a repair.',
    'Suppose the left child has height 2 and the right child has height 0. The balance factor is +2 and the node height is 3. Investigate the left child to choose a repair.',
    'A node has left height 0 and right height 2. What is its factor?', ['+2', '−2', '0'], 1,
    'Left minus right is 0 − 2 = −2. The right subtree is too tall.', 'avl'),
  lesson('AVL rotations', 'Distinguish a left–left imbalance from a left–right imbalance and choose the repair.',
    'A rotation repairs height without changing the order in which a search tree lists its keys. In a right rotation, the old root’s left child becomes the new root. The old root moves to its right. The middle subtree moves to the old root’s left because its keys fall between the two root keys.\n\nStart at the lowest unbalanced node. If the insertion path goes left and then left again, the heavy branch leans outward. Rotate right once. If it goes left and then right, the heavy branch bends inward. Rotate the left child left to straighten the path, then rotate the unbalanced node right. The mirrored cases use the opposite directions.',
    'Insert 30, 20, 10. The path from 30 is left then left; rotate right at 30. Insert 30, 10, 20 instead. The path is left then right; rotate left at 10 and right at 30. Both repairs produce root 20 with children 10 and 30.',
    'Which operations repair the insertion order 30, 10, 20?', ['Right at 30 only', 'Left at 10, then right at 30', 'Left at 30 only'], 1,
    'The heavy path bends inward. The first rotation straightens the left subtree, and the second rotates around the unbalanced node.', 'avl', 'Reading', 30),
  lesson('Diagnose and check a repair', 'Verify both the ordering and height constraints after a rotation.',
    'Check a proposed repair in two passes. First, traverse left subtree, root and right subtree. The resulting keys should still be sorted. This catches a common mistake: moving the middle subtree to the wrong side of the old root.\n\nSecond, recompute heights from the leaves upward and check each changed node. Fixing the root’s balance alone proves little if a child remains unbalanced. For deletion, continue checking ancestors because the repaired subtree may have become shorter.',
    'Insert 10, 30, 20. The heavy path is right then left. Rotate right at 30 and left at 10. An in-order traversal gives 10, 20, 30, and the new root has equal child heights.',
    'After a repair the keys are sorted, but a node still has factor +2. Is the AVL repair finished?', ['Yes, sorting is sufficient', 'No, all nodes also need acceptable balance', 'Yes, if the root is balanced'], 1,
    'The AVL constraint applies at every node. Sorted keys establish search order, not balance.', 'avl', 'Practice', 18),
];
const thermo = [
  lesson('Systems and boundaries', 'Choose a system boundary and identify which quantities can cross it.',
    'Before writing an energy equation, say what belongs to the system. Everything outside the chosen boundary is the surroundings. The boundary can be a physical surface or a line you imagine for the purpose of bookkeeping. Choose it so each relevant transfer crosses the boundary only once.\n\nA closed system can exchange energy but keeps the same matter. An open system can exchange both matter and energy. An isolated system exchanges neither. A sealed container is therefore closed; whether heat can cross its walls is a separate question.',
    'Consider air trapped in a cylinder with a movable piston. Choose only the air as the system. The piston can transfer energy by motion and the cylinder wall can transfer heat, even when no air escapes.',
    'A sealed vessel with warm walls is most accurately described as what?', ['Closed, with possible energy transfer', 'Open, because heat crosses', 'Necessarily isolated'], 0,
    'The seal prevents matter exchange. It does not prevent heat transfer.', 'systems', 'Reading', 18),
  lesson('The first law', 'Compute a change in internal energy with an explicit sign convention.',
    'Use an energy ledger for a closed system. Let Q be positive when heat enters the system, and W be positive when the system does work on its surroundings. With these conventions, ΔU = Q − W. When compression transfers work into a gas, W is negative. Subtracting that negative number adds energy to the gas.\n\nInternal energy belongs to the state. Heat and work describe transfers along a process. Two routes to the same final state can exchange different amounts of heat and work while giving the same change in internal energy.',
    'Heat adds 180 J to a gas while the gas pushes a piston and does 70 J of work. Its internal energy rises by 180 − 70 = 110 J.',
    'An insulated gas is compressed. Heat transfer is zero and W is −60 J. What is ΔU?', ['−60 J', '0 J', '+60 J'], 2,
    'ΔU = 0 − (−60 J) = +60 J. The work transferred into the gas increases its internal energy.', 'law', 'Reading', 27),
  lesson('Read a process diagram', 'Interpret expansion work and distinguish constant-volume from insulated changes.',
    'On a pressure–volume diagram, volume increases to the right. During a quasi-static expansion, the area under the pressure curve over the volume change gives the work done by the gas. Reversing the direction reverses the sign of that work. A vertical line represents constant volume, so it encloses zero width and contributes no pressure–volume work.\n\nInsulation is a condition on heat transfer, not on motion. An insulated piston can still move and change the gas’s internal energy by doing work. Check which physical constraint applies before setting either Q or W to zero.',
    'At a constant pressure of 100 kPa, a system expands by 0.002 m³. W = pΔV = 200 J. A change at fixed volume would instead have zero pressure–volume work.',
    'Which statement is true for a constant-volume process?', ['Heat transfer is always zero', 'Pressure–volume work is zero', 'Pressure cannot change'], 1,
    'Volume does not change, so the pressure–volume work term is zero. Heat and pressure can change.', 'processes', 'Practice', 21),
];

const text = (value, limit, required = false) => {
  if (typeof value !== 'string' || value.length > limit || value.includes('\0') || (required && !value.trim())) throw Error('A text field is missing or too long.');
  return value.trim();
};
const id = value => {
  if (typeof value !== 'string' || !/^[a-z0-9-]{1,60}$/i.test(value)) throw Error('Invalid item identifier.');
  return value;
};
function integer(value, minimum, maximum) {
  if (!Number.isInteger(value) || value < minimum || value > maximum) throw Error('Choose a number within the displayed range.');
  return value;
}
function cleanCourse(data) {
  const known = new Set();
  if (!Array.isArray(data?.modules) || data.modules.length < 1 || data.modules.length > 10) throw Error('Include between one and ten modules.');
  const modules = data.modules.map(module => {
    if (!Array.isArray(module.lessons) || !module.lessons.length || module.lessons.length > 20) throw Error('Every module needs one to twenty lessons.');
    return { id: id(module.id), title: text(module.title, 100, true), lessons: module.lessons.map(row => {
      const lessonId = id(row.id);
      if (known.has(lessonId)) throw Error('Duplicate lesson.');
      if (!Array.isArray(row.requires) || row.requires.some(key => !known.has(key))) throw Error('Place each prerequisite before the lesson that uses it.');
      known.add(lessonId);
      if (!Array.isArray(row.sources) || row.sources.length > 4 || row.sources.some(key => !Object.hasOwn(sources, key))) throw Error('Use a verified course source.');
      let quiz = null;
      if (row.quiz) {
        const q = row.quiz;
        if (!Array.isArray(q.choices) || q.choices.length < 2 || q.choices.length > 5) throw Error('A quiz needs two to five choices.');
        quiz = { question: text(q.question, 450, true), choices: q.choices.map(value => text(value, 200, true)),
          correct: integer(q.correct, 0, q.choices.length - 1), explanation: text(q.explanation, 900, true) };
      }
      if (!['Reading', 'Practice', 'Quiz'].includes(row.type)) throw Error('Unknown lesson type.');
      return { id: lessonId, title: text(row.title, 100, true), type: row.type, minutes: integer(row.minutes, 5, 120),
        objective: text(row.objective, 450, true), body: text(row.body, 14000, true), example: text(row.example, 4000),
        locator: text(row.locator || '', 100), requires: [...new Set(row.requires)], sources: [...new Set(row.sources)],
        quiz, ...(authoredPractice(row) ? { practice: authoredPractice(row) } : {}) };
    }) };
  });
  if (known.size > 60 || new Set(modules.map(module => module.id)).size !== modules.length) throw Error('Too many lessons or duplicate modules.');
  const deadline = text(data.deadline || '', 10);
  if (deadline && (!/^\d{4}-\d{2}-\d{2}$/.test(deadline) || !Number.isFinite(Date.parse(deadline))
    || new Date(deadline).toISOString().slice(0, 10) !== deadline)) throw Error('Enter a valid exam date.');
  return { id: id(data.id), title: text(data.title, 100, true), goal: text(data.goal || '', 300), deadline, syllabusName: text(data.syllabusName || '', 150),
    level: text(data.level || 'Starting out', 32), minutes: integer(data.minutes, 5, 120), modules };
}
function buildDraft(input) {
  const topic = text(input?.topic, 100, true);
  const suppliedSyllabus = text(input.syllabus || '', 16000);
  const syllabus = suppliedSyllabus === starterTopics(topic) ? '' : suppliedSyllabus;
  const library = matchLibrary(topic);
  const balancedTrees = /\bavl\b/i.test(topic) && /\bred[ -]black\b/i.test(topic);
  const focused = balancedTrees ? authoredLessonSelection(topic) : [];
  const selected = focused.length ? focused.map(({lesson, module})=>({
    ...lesson, type:'Reading', locator:module.title,
    sources: /red[ -]black/i.test(lesson.title) ? ['redBlack'] : ['avl'],
  })) : /\bavl\b/i.test(topic) ? avl : /\bthermodynamics\b/i.test(topic) ? thermo :
    library?.modules.flatMap(module => module.lessons.map(item => ({
      ...item, type: 'Reading', sources: item.practice ? [item.practice.reference] : [], locator: library.title + ' · ' + module.title,
    })));
  const reading = [{label:input.syllabusName || 'Syllabus',text:syllabus}];
  const topics = /^\s*(?:\d+[.)]\s+|#{1,4}\s+|(?:module|unit|week|chapter|lecture)\s+\d+\b)/im.test(syllabus)
    ? [] : glossaryTopics(reading);
  if (topics.length > 20) throw Error('Split this glossary into groups of up to 20 terms.');
  const sections = topics.length ? topics.map(title=>({title,body:''})) : syllabusSections(syllabus);
  if (input.deadline) {
    const now = new Date();
    const today = new Date(+now - now.getTimezoneOffset() * 60000).toISOString().slice(0,10);
    if (input.deadline < today) throw Error('Choose today or a future target.');
  }
  const rows = selected && !sections.length ? selected : (sections.length ? sections : [{ title: topic, body: '' }]).map(section => ({
    title: section.title, type: 'Reading', minutes: 25, objective: 'Explain ' + section.title + ' in your own words.',
    body: section.body || 'Add an explanation from your course notes or an authoritative reference before studying this lesson.',
    example: '', locator: section.locator || '', sources: [], quiz: null,
  }));
  for (const [index, section] of sections.entries()) {
    const lesson = grounded(section.title,reading);
    if (lesson) rows[index] = {...rows[index], ...lesson, locator:lesson.citation.slice(0,100)};
  }
  if (selected && sections.length) {
    const unused = new Set(selected);
    for (const [index, section] of sections.entries()) {
      const matched = selected.find(item => section.title.toLowerCase() === item.title.toLowerCase());
      if (!matched) continue;
      rows[index] = { ...matched, locator: section.locator };
      unused.delete(matched);
    }
    rows.push(...unused);
  }
  const lessons = structuredClone(rows).map(row => ({ ...row, id: randomUUID(), requires: [] }));
  if (selected === avl && !sections.length) lessons[1].sources.push('nptel');
  lessons.forEach((row, i) => { if (i) row.requires.push(lessons[i - 1].id); });
  const modules = lessons.length > 20 ? Array.from({ length: Math.ceil(lessons.length / 20) }, (_, i) => ({
    id: randomUUID(), title: 'Study outline ' + (i + 1), lessons: lessons.slice(i * 20, (i + 1) * 20)
  })) : selected && !sections.length && lessons.length > 1 ? [
    { id: randomUUID(), title: 'Foundations', lessons: lessons.slice(0, 1) },
    { id: randomUUID(), title: 'Apply the concept', lessons: lessons.slice(1) },
  ] : [{ id: randomUUID(), title: 'Study outline', lessons }];
  return cleanCourse({ id: randomUUID(), title: topic, level: input.level, goal: input.goal,
    deadline: input.deadline, minutes: input.minutes ?? 25, syllabusName: input.syllabusName, modules });
}
function syllabusSections(content) {
  const lines = content.split(/\r?\n/);
  const numbered = lines.filter(line => /^\s*\d+[.)]\s+/.test(line));
  if (numbered.length && (lines.find(line=>line.trim())===numbered[0] || lines.some(line => /^\[Page \d+\]/.test(line)))) {
    const sections = [];
    for (const line of lines) {
      if (/^\s*\d+[.)]\s+/.test(line)) {
        sections.push({title:text(line.replace(/^\s*\d+[.)]\s+/, ''),100,true),body:'',locator:'Outline entry '+(sections.length+1)});
      } else if (sections.length && !/^\[Page \d+\]/.test(line)) sections.at(-1).body += line+'\n';
    }
    return sections.map(section=>({...section,body:text(section.body.trim(),14000)}));
  }
  const headingText = line => line.match(/^#{1,4}\s+(\S.*)/)?.[1]
    || line.match(/^\s*((?:module|unit|week|chapter|lecture)\s+\d+\b.{0,95})$/i)?.[1]
    || line.match(/^\s*\[((?:page|section|paragraph)\s+\d+)\]\s*$/i)?.[1];
  if (!lines.some(headingText)) {
    return lines.map(line => line.trim()).filter(Boolean)
      .map((line, index) => ({ title: text(line, 100, true), body: line, locator: 'Outline entry ' + (index + 1) }));
  }
  const result = [];
  for (const line of lines) {
    const heading = headingText(line);
    if (heading) {
      if (result.length === 20) throw Error('Split this outline into groups of up to 20 units.');
      result.push({ title: text(heading,100,true), body: '', locator: heading.slice(0, 100) });
    } else if (result.length) result.at(-1).body += line + '\n';
  }
  return result.map(section => ({ ...section, body: text(section.body.trim(),14000) }));
}
function studyPlanDetails(course, progress, now = Date.now(), options = {}) {
  const items = course.modules.flatMap(module => module.lessons).flatMap(lesson => {
    const record = progress[lesson.id];
    const revision = Boolean(record?.complete);
    if (revision && !(record.reviewAt && record.reviewAt <= now)) return [];
    return [{ lessonId:lesson.id,title:lesson.title,minutes:recommendedMinutes(lesson,record,revision),revision }];
  });
  const deadline=options.deadline ?? course.deadline;
  if(deadline){
    const lessons=new Map(items.map(item=>[item.lessonId,item]));
    const tasks=items.map(item=>({id:item.lessonId,label:item.title,minutes:item.minutes,review:item.revision}));
    const feasibility=planBeforeDeadline(tasks,course.minutes,{...options,deadline,now:new Date(now)});
    const dated=new Map();
    for(const block of feasibility.blocks){
      if(!dated.has(block.date))dated.set(block.date,{date:block.date,minutes:0,items:[]});
      const day=dated.get(block.date),minutes=block.end-block.start;
      day.items.push({...lessons.get(block.id),minutes,start:block.start,end:block.end});
      day.minutes+=minutes;
    }
    return {days:[...dated.values()],feasibility};
  }
  const days = [];
  let day = { minutes: 0, items: [] };
  for (const item of items) {
    let remaining = item.minutes;
    while (remaining > 0) {
      const minutes = Math.min(remaining, course.minutes - day.minutes);
      day.items.push({...item,minutes});
      day.minutes += minutes;
      remaining -= minutes;
      if (day.minutes === course.minutes) { days.push(day); day = { minutes: 0, items: [] }; }
    }
  }
  if (day.items.length) days.push(day);
  return {days};
}
function studyPlan(course, progress, now, options){
  return studyPlanDetails(course,progress,now,options).days;
}
module.exports = { sources, buildDraft, cleanCourse, studyPlan, studyPlanDetails, text, integer };
