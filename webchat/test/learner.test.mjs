import test from 'node:test';
import assert from 'node:assert/strict';
import {selectLearner} from '../src/learner.js';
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
