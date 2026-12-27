export const learningMemoryRoles = Object.freeze({
  tutor: 'Pip Tutor',
  planner: 'Course Planner',
  revision: 'Revision Coach',
  assessment: 'Assessment Agent',
  timetable: 'Timetable Agent',
  discovery: 'Resource Discovery',
});

export const memorySourceLabels = Object.freeze({
  profile: 'Entered in the Memory Center',
  conversation: 'Approved from a conversation',
});

export function validMemoryPermissions(roles) {
  return Array.isArray(roles) && roles.length <= Object.keys(learningMemoryRoles).length &&
    new Set(roles).size === roles.length && roles.every(role => typeof role === 'string' && Object.hasOwn(learningMemoryRoles, role));
}
