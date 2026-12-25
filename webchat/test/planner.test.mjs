import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parsePlanRequest,parsePlanDraft,plannerConfig,makeProviderRequest,requestDraft} from '../server/openrouter-planner.js';
const input={confirm:true,subject:'Algorithms',goal:'Midterm',minutesPerDay:45,topics:[{id:'0:0',title:'Trees',minutes:25,weak:false},{id:'0:1',title:'Graphs',minutes:30,weak:true}]};
const draft={order:['0:1','0:0'],advice:'Practise recall before reviewing.'};
const env={OPENROUTER_PLANNER_ENABLED:'true',OPENROUTER_API_KEY:'test-key-placeholder',STUDYPILOT_PLANNER_ACCESS_CODE:'a'.repeat(32)};
test('request consent, strict fields, size, secret and duplicate checks',()=>{
 assert.deepEqual(parsePlanRequest(input),input);
 for(const bad of [{...input,confirm:false},{...input,model:'paid'},{...input,goal:'api_key=abcdefghijklmno'},{...input,minutesPerDay:0},{...input,topics:[input.topics[0],input.topics[0]]},{...input,topics:[{...input.topics[0],weak:'true'}]}])assert.throws(()=>parsePlanRequest(bad));
});
test('planner is fail closed and only accepts allowlisted free model',()=>{
 assert.throws(()=>plannerConfig({},'a'.repeat(32)));
 assert.throws(()=>plannerConfig(env,'bad'));
 assert.throws(()=>plannerConfig({...env,OPENROUTER_PLANNER_MODEL:'nvidia/nemotron-3.5-super-vl'},'a'.repeat(32)));
 assert.equal(plannerConfig(env,'a'.repeat(32)).model,'nvidia/nemotron-3.5-super-vl:free');
});
test('provider uses zero price, privacy restrictions and schema',()=>{
 const req=makeProviderRequest(input,plannerConfig(env,'a'.repeat(32)));
 assert.equal(req.model,'nvidia/nemotron-3.5-super-vl:free');
 assert.deepEqual(req.provider.max_price,{prompt:0,completion:0,request:0});
 assert.equal(req.provider.data_collection,'deny');assert.equal(req.provider.zdr,true);
 assert.equal(req.provider.require_parameters,true);
 assert.equal(req.response_format.type,'json_schema');
 assert.ok(!JSON.stringify(req).includes(env.OPENROUTER_API_KEY));
});
test('draft rejects missing, extra, duplicate, unknown topics and oversize advice',()=>{
 assert.deepEqual(parsePlanDraft(draft,input),draft);
 for(const bad of [{...draft,order:['0:1']},{...draft,order:['0:1','0:1']},{...draft,order:['0:1','1:1']},{...draft,advice:'a'.repeat(501)},{...draft,minutes:500}])assert.throws(()=>parsePlanDraft(bad,input));
});
test('provider call uses fixed URL and returns only validated draft',async()=>{
 const config=plannerConfig(env,'a'.repeat(32));
 const got=await requestDraft(input,config,{fetcher:async(url,options)=>{
  assert.equal(url,'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(options.headers.Authorization,'Bearer '+env.OPENROUTER_API_KEY);
  assert.equal(options.redirect,'error');
  return new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(draft)}}]}));
 }});
 assert.deepEqual(got,draft);
 await assert.rejects(requestDraft(input,config,{fetcher:async()=>new Response('provider private detail',{status:429})}),/quota/i);
 await assert.rejects(requestDraft(input,config,{fetcher:async()=>new Response(JSON.stringify({choices:[{finish_reason:'length',message:{content:JSON.stringify(draft)}}]}))}),/incomplete/i);
});
