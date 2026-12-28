'use strict';
const DAY = 86400000;

function revisionDays(record) {
  const recent = (record.attempts || []).slice(-4);
  if (record.difficulty === 'Hard' || recent.at(-1)?.correct === false) return 1;
  if (recent.at(-1)?.assisted) return 1;
  if (recent.length >= 3 && recent.slice(-3).every(attempt => attempt.correct && attempt.assisted === false)) return 7;
  if ((recent.at(-1)?.correct && recent.at(-1).assisted === false) || record.difficulty === 'Easy') return 3;
  return 2;
}
function recommendedMinutes(lesson, record, revising) {
  if (!record) return lesson.minutes;
  const attempts = (record.attempts || []).slice(-4);
  const misses = attempts.filter(result => !result.correct).length;
  if (revising) return Math.min(20, 8 + misses * 2 + (record.difficulty === 'Hard' ? 3 : 0));
  const observed = Number.isFinite(record.studySeconds) ? record.studySeconds / 60 : 0;
  const blended = observed >= 3 ? Math.min(120, Math.max(lesson.minutes, Math.round(lesson.minutes * .65 + observed * .35))) : lesson.minutes;
  const feedback = record.timingFeedback === 'more-time' ? 5 : record.timingFeedback === 'less-time' ? -4 : 0;
  return Math.min(150, Math.max(5, blended + Math.min(10, misses * 3) + (record.difficulty === 'Hard' ? 5 : 0) + feedback));
}
function reviewDue(record, at) { return at + DAY * revisionDays(record); }
module.exports = { recommendedMinutes, reviewDue };
