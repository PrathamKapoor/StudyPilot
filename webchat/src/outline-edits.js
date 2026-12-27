const clean = value => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();

export function proposeOutlineEdit(request, draft) {
  if (typeof request !== 'string' || request.length > 160) return null;
  const text = request.trim().replace(/[.!]$/,'');
  const time = /^(?:i (?:can study|only have)|set(?: it to)?) (\d{1,3}) minutes (?:a day|per day|each day)$/i.exec(text);
  if (time) {
    const minutes = Number(time[1]);
    return minutes >= 5 && minutes <= 120 && minutes !== draft.minutes
      ? {patch:{minutes},changes:[draft.minutes + ' to ' + minutes + ' minutes per day']} : null;
  }
  const skip = /^skip (.+)$/i.exec(text);
  const practice = /^(?:add|give me)(?: more| additional)? (?:practice|exercises) (?:on|for|with) (.+)$/i.exec(text);
  const subject = clean(skip?.[1] ?? practice?.[1] ?? '');
  if (!subject) return null;
  const lines = draft.syllabus.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const matching = lines.filter(line => (' ' + clean(line) + ' ').includes(' ' + subject + ' '));
  if (skip && matching.length === 1 && lines.length > 1) {
    return {patch:{syllabus:lines.filter(line => line !== matching[0]).join('\n')},
      changes:['Remove ' + matching[0], 'Check prerequisite coverage before approving.']};
  }
  if (practice && matching.length && lines.length < 20 && practice[1].length <= 78) {
    const lesson = 'Extra practice with ' + practice[1];
    if (lines.some(line => clean(line) === clean(lesson))) return null;
    return {patch:{syllabus:[...lines,lesson].join('\n')},changes:['Add ' + lesson]};
  }
  return null;
}
