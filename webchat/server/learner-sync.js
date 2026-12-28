import {memorySourceLabels, validMemoryPermissions} from '../src/memory-permissions.js';

import { createHmac } from 'node:crypto';
import { neon } from '@neondatabase/serverless';
import { learnerSyncConfig } from './learner-sync-config.js';
import { catalogCheckpointIds, portableCourseId, portableCheckpointId } from '../src/catalog-progress.js';

const profileFields = { name: 100, language: 40, timezone: 80, university: 100, degree: 100, semester: 30, goal: 160, dailyMinutes: 3 };
const memoryKinds = new Set(['prior-knowledge', 'difficulty', 'study-preference', 'goal']);
const text = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max &&
  !/[\ud800-\udfff]/u.test(value) &&
  !/[\u0000-\u001f\u007f]|https?:\/\/|(?:^|\s)[a-z]:\\|(?:^|\s)\/(?:Users|home)\//i.test(value);
const validRevision = value => Number.isInteger(value) && value >= 0 && value < 2147483647;
const bad = () => ({ status: 400, error: 'Review the selected profile fields before saving.' });
const conflict = () => ({status:409,error:'This profile changed on another device. Reload before saving.'});

export function approvedCheckpoints(fields) {
  const allowed = catalogCheckpointIds(fields?.courseId);
  const portable = portableCourseId(fields?.courseId);
  if ((!allowed && !portable) || !validRevision(fields.revision) || fields.approved !== true ||
      Object.keys(fields).length !== 4 || !Array.isArray(fields.completed) ||
      fields.completed.length > (allowed?.length ?? 80)) return null;
  const selected = new Set(fields.completed);
  if (portable) return selected.size === fields.completed.length && fields.completed.every(portableCheckpointId)
    ? [...selected].sort() : null;
  return selected.size === fields.completed.length && fields.completed.every(id => allowed.includes(id))
    ? allowed.filter(id => selected.has(id)) : null;
}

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

export function createLearnerStore(env, connect = neon) {
  const config = learnerSyncConfig(env);
  if (!config) {
    return async () => ({ status: 503, error: 'Profile sync is unavailable here. Local study remains available.' });
  }
  const { url, key } = config;
  const sql = connect(url);
  const run = (query, args) => sql.query(query, args, { fetchOptions:{ signal:AbortSignal.timeout(6000) } });

  return async function learner(subject, payload) {
    const owner = createHmac('sha256', key).update('studypilot-learner-v1:' + subject).digest('hex');
    if (payload?.operation === 'read-checkpoints' && Object.keys(payload).length === 2 &&
        (catalogCheckpointIds(payload.courseId) || portableCourseId(payload.courseId))) {
      const [row] = await run("select revision, profile -> '$catalogCheckpoints' -> $2::text as completed from studypilot_learner.profile where owner = $1",
        [owner,payload.courseId]);
      return {status:200,record:{revision:row?.revision ?? 0,completed:row?.completed || []}};
    }
    if (payload?.operation === 'read' && Object.keys(payload).length === 1) {
      const [row] = await run("select revision, profile - '$catalogCheckpoints' as profile, memories from studypilot_learner.profile where owner = $1",[owner]);
      return { status: 200, record: row || { revision: 0, profile: {}, memories: [] } };
    }
    const {operation, ...fields} = payload || {};
    if (operation === 'save-checkpoints') {
      const completed = approvedCheckpoints(fields);
      if (completed === null) return bad();
      const [row] = await run(
        "with selected as (select revision, jsonb_set(profile,array['$catalogCheckpoints']," +
        "case when $4::jsonb='[]'::jsonb then coalesce(profile -> '$catalogCheckpoints','{}'::jsonb) - $3::text " +
        "else coalesce(profile -> '$catalogCheckpoints','{}'::jsonb) || jsonb_build_object($3::text,$4::jsonb) end) as next_profile, " +
        "($5::boolean and $4::jsonb<>'[]'::jsonb and not coalesce((profile -> '$catalogCheckpoints') ? $3::text,false) " +
        "and (select count(*) from jsonb_object_keys(coalesce(profile -> '$catalogCheckpoints','{}'::jsonb)) key where key like 'portable-%')>=15) as at_limit " +
        "from studypilot_learner.profile where owner=$1 and revision=$2::integer), initial as (insert into studypilot_learner.profile(owner,revision,profile,memories) " +
        "select $1,1,case when $4::jsonb='[]'::jsonb then '{}'::jsonb else jsonb_build_object('$catalogCheckpoints',jsonb_build_object($3::text,$4::jsonb)) end," +
        "'[]'::jsonb where $2::integer=0 on conflict(owner) do nothing returning revision), guarded as (" +
        "select next_profile, at_limit or octet_length(next_profile::text)>4000 as at_limit from selected), updated as (" +
        "update studypilot_learner.profile p set revision=p.revision+1,updated_at=now(),profile=guarded.next_profile from guarded " +
        "where p.owner=$1 and p.revision=$2::integer and not guarded.at_limit returning p.revision) " +
        "select revision,false as at_limit from initial union all select revision,false from updated " +
        "union all select null,true from guarded where at_limit",
        [owner,fields.revision,fields.courseId,JSON.stringify(completed),portableCourseId(fields.courseId)]);
      if(row?.at_limit) return {status:422,error:'The account’s checkpoint storage is full. Remove an older snapshot first.'};
      return row ? {status:200,record:{revision:row.revision,completed}} : conflict();
    }
    const erase = operation === 'clear' && Object.keys(fields).length === 1 &&
      validRevision(fields.revision) && fields.revision > 0;
    const record = erase ? {revision:fields.revision,profile:{},memories:[]} : operation === 'save' && approvedSnapshot(fields);
    if (!record) return bad();
    const args = [owner,record.revision,JSON.stringify(record.profile),JSON.stringify(record.memories),erase];
    const [row] = await run(
      'with initial as (' +
      'insert into studypilot_learner.profile(owner,revision,profile,memories) select $1,1,$3::jsonb,$4::jsonb where $2::integer = 0 ' +
      'on conflict(owner) do nothing returning revision,profile,memories), updated as (' +
      "update studypilot_learner.profile set revision=revision+1,profile=$3::jsonb || case when $5::boolean or not (profile ? '$catalogCheckpoints') " +
      "then '{}'::jsonb else jsonb_build_object('$catalogCheckpoints',profile -> '$catalogCheckpoints') end,memories=$4::jsonb,updated_at=now() " +
      'where owner=$1 and revision=$2::integer and $2::integer > 0 returning revision,profile,memories) ' +
      "select revision, profile - '$catalogCheckpoints' as profile, memories from (select * from initial union all select * from updated) as result", args);
    return row ? {status:200,record:row} : conflict();
  };
}
