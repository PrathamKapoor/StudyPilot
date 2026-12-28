import {catalog, flatten} from './curriculum.js';

export function catalogCheckpointIds(courseId) {
  const course = catalog.find(entry => entry.id === courseId);
  return course ? flatten(course).filter(lesson => !lesson.ungraded).map(lesson => lesson.id) : null;
}
