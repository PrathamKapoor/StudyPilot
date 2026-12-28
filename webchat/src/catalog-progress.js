import {catalog, flatten} from './curriculum.js';

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export const portableCourseId = value => typeof value === 'string' && value.startsWith('portable-') && uuid.test(value.slice(9));
export const portableCheckpointId = value => typeof value === 'string' && uuid.test(value);

export function catalogCheckpointIds(courseId) {
  const course = catalog.find(entry => entry.id === courseId);
  return course ? flatten(course).filter(lesson => !lesson.ungraded).map(lesson => lesson.id) : null;
}

export function identifyPortableCheckpoints(course) {
  if (!portableCourseId(course.checkpointSyncId)) course.checkpointSyncId = 'portable-' + crypto.randomUUID();
  const seen = new Set();
  for (const module of course.modules) for (const lesson of module.lessons) {
    if (lesson.ungraded) continue;
    if (!portableCheckpointId(lesson.checkpointSyncId) || seen.has(lesson.checkpointSyncId)) lesson.checkpointSyncId = crypto.randomUUID();
    seen.add(lesson.checkpointSyncId);
  }
  return course.checkpointSyncId;
}
