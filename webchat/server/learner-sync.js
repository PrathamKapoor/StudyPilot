import {memorySourceLabels, validMemoryPermissions} from '../src/memory-permissions.js';

import { createHmac } from 'node:crypto';
import { neon } from '@neondatabase/serverless';

const profileFields = { name: 100, language: 40, timezone: 80, university: 100, degree: 100, semester: 30, goal: 160, dailyMinutes: 3 };
const memoryKinds = new Set(['prior-knowledge', 'difficulty', 'study-preference', 'goal']);
const text = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max &&
  !/[\ud800-\udfff]/u.test(value) &&
  !/[\u0000-\u001f\u007f]|https?:\/\/|(?:^|\s)[a-z]:\\|(?:^|\s)\/(?:Users|home)\//i.test(value);
const validRevision = value => Number.isInteger(value) && value >= 0 && value < 2147483647;
const bad = () => ({ status: 400, error: 'Review the selected profile fields before saving.' });

export function approvedSnapshot(value) {
  if (!value || !validRevision(value.revision) || value.approved !== true ||
      Object.keys(value).some(key => !['revision','approved','profile','memories'].includes(key)) ||
      !value.profile || typeof value.profile !== 'object' || Array.isArray(value.profile) ||
      !Array.isArray(value.memories) || value.memories.length > 20) return null;
  const entries = Object.entries(value.profile);
  const minutes = value.profile.dailyMinutes;
  if (minutes !== undefined && (typeof minutes !== 'string' || !/^\d{1,3}$/.test(minutes) || Number(minutes) < 5 || Number(minutes) > 120)) return null;
  if (entries.some(([key, entry]) => !Object.hasOwn(profileFields, key) || !text(entry, profileFields[key]))) return null;
  if (value.memories.some(row => !row || !memoryKinds.has(row.kind) || !text(row.topic, 80) || !text(row.value, 160) ||
      Object.keys(row).some(key => !['kind','topic','value','roles','source'].includes(key)) ||
      (row.roles !== undefined && !validMemoryPermissions(row.roles)) ||
      (row.source !== undefined && (typeof row.source !== 'string' || !Object.hasOwn(memorySourceLabels, row.source))))) return null;
  const keys = value.memories.map(row => row.kind + ':' + row.topic.trim().toLowerCase());
  if (new Set(keys).size !== keys.length) return null;
  return {
    revision: value.revision,
    profile: Object.fromEntries(entries.map(([key, entry]) => [key,entry.trim()])),
    memories: value.memories.map(row => ({ kind: row.kind, topic: row.topic.trim(), value: row.value.trim(),
      ...(row.roles !== undefined ? {roles:row.roles} : {}), ...(row.source !== undefined ? {source:row.source} : {}) })),
  };
}

export function createLearnerStore(env) {
  const url = env.NEON_DATABASE_URL || env.STUDYPILOT_NEON_DATABASE_URL;
  const key = env.STUDYPILOT_QUOTA_SUBJECT_KEY;
  if (env.STUDYPILOT_LEARNER_SYNC !== '1' || env.VERCEL_ENV === 'production' || !url || typeof key !== 'string' || key.length < 32) {
    return async () => ({ status: 503, error: 'Profile sync is unavailable here. Local study remains available.' });
  }
  const db = new URL(url);
  if (db.protocol !== 'postgresql:' || !db.hostname.endsWith('.neon.tech')) throw Error('Learner database not configured');
  const sql = neon(url);
  const run = (query, args) => sql.query(query, args, { fetchOptions:{ signal:AbortSignal.timeout(6000) } });

  return async function learner(subject, payload) {
    const owner = createHmac('sha256', key).update('studypilot-learner-v1:' + subject).digest('hex');
    if (payload?.operation === 'read' && Object.keys(payload).length === 1) {
      const [row] = await run('select revision, profile, memories from studypilot_learner.profile where owner = $1',[owner]);
      return { status: 200, record: row || { revision: 0, profile: {}, memories: [] } };
    }
    const {operation, ...fields} = payload || {};
    const erase = operation === 'clear' && Object.keys(fields).length === 1 &&
      validRevision(fields.revision) && fields.revision > 0;
    const record = erase ? {revision:fields.revision,profile:{},memories:[]} : operation === 'save' && approvedSnapshot(fields);
    if (!record) return bad();
    const args = [owner,record.revision,JSON.stringify(record.profile),JSON.stringify(record.memories)];
    const [row] = await run(
      'with initial as (' +
      'insert into studypilot_learner.profile(owner,revision,profile,memories) select $1,1,$3::jsonb,$4::jsonb where $2::integer = 0 ' +
      'on conflict(owner) do nothing returning revision,profile,memories), updated as (' +
      'update studypilot_learner.profile set revision=revision+1,profile=$3::jsonb,memories=$4::jsonb,updated_at=now() ' +
      'where owner=$1 and revision=$2::integer and $2::integer > 0 returning revision,profile,memories) ' +
      'select * from initial union all select * from updated', args);
    return row ? {status:200,record:row} : {status:409,error:'This profile changed on another device. Reload before saving.'};
  };
}
