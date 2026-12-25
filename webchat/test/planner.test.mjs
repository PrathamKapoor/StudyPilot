import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parsePlanRequest,parsePlanDraft,plannerConfig,makeProviderRequest,requestDraft,NVIDIA_MODEL,OPENROUTER_MODEL} from '../server/openrouter-planner.js';
const request={confirm:true,courseId:'ds'};
const input=()=>parsePlanRequest(request);
const draft=()=>({order:input().topics.map(t=>t.id),advice:'Practise recall before reviewing.'});
const env={OPENROUTER_PLANNER_ENABLED:'true',NVIDIA_API_KEY:'test-nvidia-key',OPENROUTER_API_KEY:'test-router-key',STUDYPILOT_PLANNER_ACCESS_CODE:'a'.repeat(32)};
const config=()=>plannerConfig(env,'a'.repeat(32));
const ok=()=>new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(draft()),reasoning_content:'not returned'}}]}));
test('only fixed public course ID and consent accepted; never personal data',()=>{
 assert.equal(input().subject,'Data structures & algorithms');
 for(const bad of [{...request,confirm:false},{...request,courseId:'teacher-unknown'},{...request,goal:'private'},{...request,topics:[]},{...request,courseId:'https://evil.test'}])assert.throws(()=>parsePlanRequest(bad));
 assert.ok(input().topics.length);assert.ok(input().topics.every(t=>Object.keys(t).sort().join(',')==='id,minutes,title'));
});
test('planner is fail closed, exact model allowlists and separate credentials',()=>{
 assert.throws(()=>plannerConfig({},'a'.repeat(32)));
 assert.throws(()=>plannerConfig(env,'bad'));
 assert.throws(()=>plannerConfig({...env,OPENROUTER_PLANNER_MODEL:'z-ai/glm-5.3'},'a'.repeat(32)));
 assert.throws(()=>plannerConfig({...env,NVIDIA_PLANNER_MODEL:'other'},'a'.repeat(32)));
 assert.equal(config().providers[0].model,NVIDIA_MODEL);
 assert.equal(config().providers[1].model,OPENROUTER_MODEL);
});
test('provider requests use public outline; GLM free-only cost and privacy checks',()=>{
 const [n,g]=config().providers;
 const prim=makeProviderRequest(input(),n),fallback=makeProviderRequest(input(),g);
 assert.equal(prim.model,NVIDIA_MODEL);assert.equal(prim.stream,false);assert.equal(prim.chat_template_kwargs.enable_thinking,false);
 assert.equal(fallback.model,'z-ai/glm-5.3:free');assert.deepEqual(fallback.provider.max_price,{prompt:0,completion:0,request:0});assert.equal(fallback.provider.data_collection,'deny');assert.equal(fallback.provider.zdr,true);
 for(const req of [prim,fallback]){assert.ok(!JSON.stringify(req).includes('test-'));assert.ok(!JSON.stringify(req).includes('weak'));assert.ok(!JSON.stringify(req).includes('goal'))}
});
test('draft rejects missing, duplicate, unknown topics and oversize advice',()=>{
 const d=draft();assert.deepEqual(parsePlanDraft(d,input()),d);
 for(const bad of [{...d,order:d.order.slice(1)},{...d,order:d.order.map(()=>d.order[0])},{...d,order:d.order.map((x,i)=>i?x:'99:99')},{...d,advice:'a'.repeat(501)},{...d,minutes:500}])assert.throws(()=>parsePlanDraft(bad,input()));
});
test('NVIDIA primary used alone on success; reasoning discarded',async()=>{
 let calls=0;const got=await requestDraft(input(),config(),{fetcher:async(url,opts)=>{calls++;assert.equal(url,'https://integrate.api.nvidia.com/v1/chat/completions');assert.equal(opts.headers.Authorization,'Bearer test-nvidia-key');assert.equal(opts.redirect,'error');return ok()}});
 assert.equal(calls,1);assert.equal(got.model,NVIDIA_MODEL);assert.deepEqual(got.draft,draft());assert.ok(!JSON.stringify(got).includes('not returned'));
});
test('fallback uses only its own key and fixed GLM free model on primary failure',async()=>{
 const calls=[];const got=await requestDraft(input(),config(),{fetcher:async(url,opts)=>{calls.push(url);if(calls.length===1)return new Response('provider error',{status:429});assert.equal(opts.headers.Authorization,'Bearer test-router-key');assert.equal(JSON.parse(opts.body).model,OPENROUTER_MODEL);return ok()}});
 assert.deepEqual(calls,['https://integrate.api.nvidia.com/v1/chat/completions','https://openrouter.ai/api/v1/chat/completions']);assert.equal(got.model,OPENROUTER_MODEL);
});
test('invalid primary output falls back, both fail gracefully, abort stops attempts',async()=>{
 let calls=0;const got=await requestDraft(input(),config(),{fetcher:async()=>++calls===1?new Response('{}'):ok()});assert.equal(got.model,OPENROUTER_MODEL);
 await assert.rejects(requestDraft(input(),config(),{fetcher:async()=>new Response('private upstream detail',{status:404})}),/local plan/i);
 const ac=new AbortController();ac.abort();calls=0;await assert.rejects(requestDraft(input(),config(),{signal:ac.signal,fetcher:async()=>{calls++;return ok()}}));assert.equal(calls,0);
});
