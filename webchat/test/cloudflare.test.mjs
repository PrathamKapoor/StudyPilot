import test from 'node:test';
import assert from 'node:assert/strict';
import { makeProviders, createInference } from '../server/gateway/providers.js';
import { curriculumSchema } from '../server/gateway/curriculum-schema.js';
import { CLOUDFLARE_MODEL, estimateNeurons, reserveNeurons, usageNeurons } from '../server/gateway/cloudflare.js';

const env = {
  STUDYPILOT_STUDENT_PROVIDER:'cloudflare',
  STUDYPILOT_GATEWAY_MODE:'production',
  STUDYPILOT_CLOUDFLARE_FREE_CONFIRMED:'1',
  VERCEL_ENV:'preview',
  CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),
  CLOUDFLARE_API_TOKEN:'b'.repeat(32),
  CLOUDFLARE_AI_MODEL:CLOUDFLARE_MODEL,
  OPENROUTER_API_KEY:'other-route',
  STUDYPILOT_OPENROUTER_FREE_ENDPOINT:'example',
};
const sse = (...rows) => new Response(rows.map(row=>'data: '+JSON.stringify(row)+'\n\n').join('')+'data: [DONE]\n\n',{
 headers:{'content-type':'text/event-stream'},
});
const input = () => ({messages:[{role:'user',content:'Synthetic arithmetic example.'}],maxTokens:330,
 signal:new AbortController().signal});
const answer = (model) => ({model, choices:[{delta:{content:'Example.'},finish_reason:'stop'}]});

test('selection requires confirmed Free, exact model, production auth and excludes deployment production and fallback',()=>{
 for (const overrides of [
  {STUDYPILOT_CLOUDFLARE_FREE_CONFIRMED:undefined},{CLOUDFLARE_AI_MODEL:'other'},
  {STUDYPILOT_GATEWAY_MODE:'development'},{VERCEL_ENV:'production'},{CLOUDFLARE_ACCOUNT_ID:'abc?other'},
 ]) assert.deepEqual(makeProviders({...env,...overrides}),[]);
 assert.deepEqual(makeProviders(env).map(x=>x.name),['cloudflare']);
});

test('holds estimated capacity before dispatch and reconciles usage on a verified completion',async()=>{
 const log=[];
 const infer = createInference(makeProviders(env,async(url,request)=>{
  assert.match(url,/^https:\/\/api\.cloudflare\.com\/client\/v4\/accounts\/a{32}\/ai\/v1\/chat\/completions$/);
  assert.equal(request.redirect,'error');
  const data=JSON.parse(request.body);
  assert.deepEqual(data.response_format,{type:'json_object'});
  assert.equal(data.model,CLOUDFLARE_MODEL);
  assert.equal(data.stream_options.include_usage,true);
  log.push('call');
  return sse(answer(CLOUDFLARE_MODEL),{model:CLOUDFLARE_MODEL,choices:[],usage:{prompt_tokens:120,completion_tokens:65,total_tokens:185}});
 }));
 const result=await infer({...input(),structured:true,meter:{
  async reserve(amount){log.push('reserve');assert.ok(amount>estimateNeurons(120,65));return 'lease';},
  async reconcile(lease,amount){assert.equal(lease,'lease');assert.equal(amount,4);log.push('reconcile');},
 }});
 assert.equal(result.text,'Example.');
 assert.deepEqual(log,['reserve','call','reconcile']);
});

test('no provider calls without a durable admission; failures retain the estimate and never fall back',async()=>{
 let calls=0,settled=0,partials=0;
 const infer=createInference(makeProviders(env,async()=>{calls++;return sse(answer(undefined));}));
 await assert.rejects(infer(input()),/capacity/);
 const meter={async reserve(){return 'lease';},async reconcile(){settled++;}};
 await assert.rejects(infer({...input(),meter:{...meter,async reserve(){throw Error('refused');}}}));
 assert.equal(calls,0);
 await assert.rejects(infer({...input(),meter,onText(){partials++;}}),/pinned model/);
 assert.equal(calls,1);
 assert.equal(partials,0);
 assert.equal(settled,0);
 assert.equal(usageNeurons({prompt_tokens:3,completion_tokens:8,total_tokens:2}),null);
});

test('exhaustion and cancellation never dispatch a fallback or reconcile a missing measurement',async()=>{
 let calls=0,settled=0;
 const infer=createInference(makeProviders(env,async()=>{calls++;return new Response(null,{status:429});}));
 const meter={async reserve(){return 'lease';},async reconcile(){settled++;}};
 await assert.rejects(infer({...input(),meter}),{code:'provider_throttled'});
 const controller=new AbortController();
 controller.abort();
 await assert.rejects(infer({...input(),meter,signal:controller.signal}),{code:'cancelled'});
 assert.equal(calls,1);
 assert.equal(settled,0);
});

test('large Cloudflare framing fits its generation allowance without raising the generic byte limit',async()=>{
 const rows = Array.from({length:200},()=>({model:CLOUDFLARE_MODEL, metadata:'x'.repeat(1000), choices:[{delta:{content:'a'}}]}));
 rows.push({model:CLOUDFLARE_MODEL, choices:[{finish_reason:'stop'}]});
 const infer = createInference(makeProviders(env,async()=>sse(...rows)));
 const meter={reserve:async()=> 'lease',reconcile:async()=>{}};
 assert.equal((await infer({...input(),maxTokens:500,meter})).text,'a'.repeat(200));
 const generic=createInference([{name:'fixture',model:CLOUDFLARE_MODEL,request:async()=>sse(...rows)}]);
 await assert.rejects(generic({...input(),maxTokens:500}),/stream was too large/);
});

test('a valid length-limited Cloudflare stream can settle measured usage without succeeding',async()=>{
 let settled;
 const response=sse(
   {model:CLOUDFLARE_MODEL,choices:[{delta:{content:'Provisional content.'}}]},
   {model:CLOUDFLARE_MODEL,choices:[{finish_reason:'length'}]},
   {model:CLOUDFLARE_MODEL,choices:[],usage:{prompt_tokens:120,completion_tokens:330,total_tokens:450}},
 );
 const options=input();
 const infer=createInference(makeProviders(env,async(_url,request)=>{
   assert.equal(JSON.parse(request.body).max_tokens,413);
   return response;
 }));
 await assert.rejects(infer({...options,structured:true,meter:{
   async reserve(amount){
     assert.equal(amount,reserveNeurons(options.messages,413));
     return 'lease';
   },
   async reconcile(_lease,amount){settled=amount;},
 }}),{code:'completion_limit'});
 assert.equal(settled,estimateNeurons(120,330));
});

test('Workers AI can repeat an empty finish marker and cannot add content after it',async()=>{
 const done={model:CLOUDFLARE_MODEL,choices:[{delta:{},finish_reason:'stop'}]};
 const fixtures=[
  sse(answer(CLOUDFLARE_MODEL),done,done,{model:CLOUDFLARE_MODEL,choices:[],usage:{prompt_tokens:15,completion_tokens:38,total_tokens:53}}),
  sse(answer(CLOUDFLARE_MODEL),{model:CLOUDFLARE_MODEL,choices:[{delta:{content:'Bad tail.'},finish_reason:'stop'}]}),
 ];
 const meter={reserve:async()=> 'lease',reconcile:async()=>{}};
 const infer=createInference(makeProviders(env,async()=>fixtures.shift()));
 assert.equal((await infer({...input(),meter})).text,'Example.');
 await assert.rejects(infer({...input(),meter}),/continued producing choices/);
});

test('Cloudflare pins structured fields and includes provider schema in its capacity reservation',async()=>{
 const target={id:'m3',lessons:[{id:'m3-l7'},{id:'m3-l8'}]};
 const schema=curriculumSchema('module',{module:target},[{id:'s-actual-source'}]);
 const lesson=schema.properties.lessons.items;
 assert.equal(schema.additionalProperties,false);
 assert.deepEqual(schema.properties.moduleId.enum,['m3']);
 assert.deepEqual(lesson.properties.id.enum,['m3-l7','m3-l8']);
 assert.equal(schema.properties.lessons.minItems,2);
 assert.deepEqual(lesson.properties.citations.items.properties.sourceId.enum,['s-actual-source']);
 const options=input();
 const infer=createInference(makeProviders(env,async(_url,request)=>{
   const format=JSON.parse(request.body).response_format;
   assert.equal(format.type,'json_schema');
   assert.equal(format.json_schema.strict,true);
   assert.deepEqual(format.json_schema.schema,schema);
   return sse(answer(CLOUDFLARE_MODEL));
 }));
 const result=await infer({...options,schema,structured:true,meter:{
   async reserve(amount){
     assert.equal(amount,reserveNeurons(options.messages,413,schema));
     assert.ok(amount>reserveNeurons(options.messages,413));
     return 'lease';
   },
 }});
 assert.equal(result.text,'Example.');
});
