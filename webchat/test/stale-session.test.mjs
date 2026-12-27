import test from 'node:test';
import assert from 'node:assert/strict';
import {signOut} from '../src/learner.js';

test('a delayed session rejection cannot evict the next signed-in learner',()=>{
 const active='studypilot-current-learner', hosted='studypilot-hosted-workspace';
 const storage=entries=>{
  const m=new Map(entries);
  return {getItem:k=>m.get(k)??null, removeItem:k=>m.delete(k)};
 };
 globalThis.localStorage=storage([[active,'account-B']]);
 globalThis.sessionStorage=storage([[active,'account-A'],[hosted,'1']]);
 try{
  signOut();
  assert.equal(sessionStorage.getItem(active),null);
  assert.equal(sessionStorage.getItem(hosted),null);
  assert.equal(localStorage.getItem(active),'account-B');
 }finally{delete globalThis.localStorage;delete globalThis.sessionStorage}
});
