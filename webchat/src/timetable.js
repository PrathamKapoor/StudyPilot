// Offsets are UTF-16 indices into the original document, including any BOM.
export function csvRows(text) {
  const rows = [];
  let start = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  let quoted = false, closed = false, invalid = false, field = '', fields = [];
  let line = 1, firstLine = 1;
  for (let i = start; i <= text.length; i++) {
    const ch = text[i];
    if (quoted && ch !== undefined) {
      if (ch === '"') {
        if (text[i+1] === '"') { field += '"'; i++; }
        else { quoted = false; closed = true; }
      } else {
        field += ch;
        if (ch === '\n' || (ch === '\r' && text[i+1] !== '\n')) line++;
      }
    } else if (ch === ',' || ch === '\r' || ch === '\n' || ch === undefined) {
      fields.push(field.trim());
      field = ''; closed = false;
      if (ch === ',') continue;
      const raw = text.slice(start, i);
      if (raw.trim()) rows.push({fields, start, end:i, raw, line:firstLine, invalid:invalid || quoted});
      fields = []; invalid = false;
      if (ch === '\r' && text[i+1] === '\n') i++;
      start = i+1;
      firstLine = ++line;
    } else if (ch === '"' && !field.trim() && !closed) {
      field = ''; quoted = true;
    } else {
      if (ch === '"' || (closed && ch.trim())) invalid = true;
      field += ch;
    }
  }
  return rows;
}

const weekdays = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
function minutes(value) {
  const clock = /^(0?[1-9]|1[0-2])(?::([0-5]\d))?\s*(am|pm)$/i.exec(value);
  if (clock) return (Number(clock[1]) % 12 + (clock[3].toLowerCase() === 'pm' ? 12 : 0)) * 60 + Number(clock[2] || 0);
  if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(value)) return NaN;
  return Number(value.split(':')[0])*60 + Number(value.slice(-2));
}

export function timetable(text) {
  if (!text.includes(',')) return null;
  const [heading,...rows] = csvRows(text);
  const headers = heading?.fields.map(v=>v.toLowerCase().replace(/^course$/, 'subject')) || [];
  if (!headers.includes('subject') || !headers.includes('day')) return null;
  const entries = [], errors = [];
  if (heading.invalid || new Set(headers).size !== headers.length) {
    errors.push('Check timetable headings at row '+heading.line);
    return {entries, errors, headers};
  }
  const timed = headers.includes('start') && headers.includes('end');
  if (!timed && !headers.includes('time')) {
    errors.push('Provide Start and End columns or a Time range');
    return {entries, errors, headers};
  }
  if (!rows.length) errors.push('Timetable has no class rows');
  for (const row of rows) {
    const get = key=>row.fields[headers.indexOf(key)]||'';
    const day = weekdays.findIndex(d=>[d,d.slice(0,3)].includes(get('day').toLowerCase()));
    const [from, to, extra] = timed ? [get('start'),get('end')] : get('time').split(/\s*(?:[–—-]|\bto\b)\s*/i);
    const start = minutes(from || ''), end = minutes(to || '');
    if (row.invalid || row.fields.length !== headers.length || !get('subject') || day < 0 || extra !== undefined || !(end > start)) {
      errors.push('Check timetable row '+row.line+(from&&!to?' · enter both start and end time':''));
      continue;
    }
    entries.push({row, name:get('subject'), subject:get('code')||get('subject'), room:get('room'),
      period:get('day')+' '+from+'–'+to,day,start,end});
  }
  return {entries, errors, headers};
}
export function importedMeetings(sources, warnings) {
  const unique = new Map();
  for (const source of sources) {
    const table = timetable(source.text);
    if (!table) continue;
    if (table.errors.length && !warnings) throw Error(table.errors.join('. '));
    warnings?.push(...table.errors.map(e=>(source.label||'CSV')+' · '+e));
    for (const {subject,day,start,end} of table.entries) {
      const meeting = {subject,day,start,end};
      unique.set(JSON.stringify(meeting),meeting);
    }
  }
  return [...unique.values()];
}
