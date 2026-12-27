import test from 'node:test';
import assert from 'node:assert/strict';
import {scopedKey, selectLearner, signOut} from '../src/learner.js';
import {startGuest} from '../src/guest-session.js';

class Storage extends Map {
 getItem(k){return this.get(k)??null}
 setItem(k,v){this.set(k,String(v))}
 removeItem(k){this.delete(k)}
}

test('two pending guest upgrades cannot copy the same records twice',async()=>{
 global.localStorage=new Storage();
 global.sessionStorage=new Storage();
 let prompts=0;
 global.confirm=()=>{prompts++;return true};
 let queue=Promise.resolve();
 Object.defineProperty(navigator,'locks',{configurable:true,value:{
  request(name,run){const next=queue.then(run);queue=next.catch(()=>{});return next}
 }});
 startGuest(localStorage);
 await selectLearner(null);
 const guest=sessionStorage.getItem('studypilot-current-learner');
 const prefix='studypilot-courses-v1:';
 localStorage.setItem(prefix+guest,'synthetic');
 const one=selectLearner('first');
 const two=selectLearner('second');
 await one;
 await assert.rejects(two,/Another tab/);
 assert.equal(prompts,1);
 assert.equal(localStorage.getItem(prefix+'account-first'),'synthetic');
 assert.equal(localStorage.getItem(prefix+'account-second'),null);
 assert.equal(localStorage.getItem(prefix+guest),null);
});

test('a confirmed same-tab learner switch retires the previous scoped key', async () => {
 global.localStorage = new Storage();
 global.sessionStorage = new Storage();
 global.confirm = () => false;
 startGuest(localStorage);
 await selectLearner(null);
 const key = 'studypilot-courses-v1';
 const guestKey = scopedKey(key);
 assert.match(guestKey, /:guest-/);
 await selectLearner('alice');
 assert.equal(scopedKey(key), key + ':account-alice');
 await selectLearner('bob');
 assert.equal(scopedKey(key), key + ':account-bob');
 signOut();
 assert.match(scopedKey(key), /:device-/);
});
