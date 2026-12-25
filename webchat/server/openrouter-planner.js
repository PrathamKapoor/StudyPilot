import {timingSafeEqual} from 'node:crypto';
import {catalog,flatten} from '../src/curriculum.js';
export const NVIDIA_MODEL='nvidia/nemotron-3.5-super-vl-120b-a12b';
export const OPENROUTER_MODEL='z-ai/glm-5.3:free';
const NVIDIA_ENDPOINT='https://integrate.api.nvidia.com/v1/chat/completions';
const ROUTER_ENDPOINT='https://openrouter.ai/api/v1/chat/completions';
const SECRET=/-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|\b(?:ghp_|github_pat_|sk-|nvapi-)[A-Za-z0-9_-]{15,}|\b(?:password|api[_ -]?key|access[_ -]?token)\s*[:=]\s*\S{12,}/i;
const exact=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).sort().join(',')===keys;
const string=(s,max)=>typeof s==='string'&&s.trim()&&s.length<=max&&!s.includes('\0')&&!SECRET.test(s);
const problem=(status,message)=>Object.assign(new Error(message),{status});
export function parsePlanRequest(data){
 if(!exact(data,'confirm,courseId')||data.confirm!==true||typeof data.courseId!=='string'||data.courseId.length>32)throw problem(400,'Review a published course selection first.');
 const course=catalog.find(c=>c.id===data.courseId);
 if(!course)throw problem(400,'Cloud planning is limited to the published starter courses. Custom courses stay local.');
 // Reconstruct exclusively from application-owned, published content. No progress, goal or user input.
 return {subject:course.title,topics:flatten(course).map(({id,title,minutes})=>({id,title,minutes}))};
}
export function plannerConfig(env,access){
 const code=env.STUDYPILOT_PLANNER_ACCESS_CODE,nvidia=env.NVIDIA_PLANNER_MODEL||NVIDIA_MODEL,router=env.OPENROUTER_PLANNER_MODEL||OPENROUTER_MODEL;
 if(env.OPENROUTER_PLANNER_ENABLED!=='true'||!code||code.length<24||nvidia!==NVIDIA_MODEL||router!==OPENROUTER_MODEL)throw problem(503,'Cloud planning is not configured. Your local plan still works.');
 if(typeof access!=='string'||access.length>256||Buffer.byteLength(access)!==Buffer.byteLength(code)||!timingSafeEqual(Buffer.from(access),Buffer.from(code)))throw problem(401,'Planner access code rejected.');
 const providers=[];
 if(env.NVIDIA_API_KEY)providers.push({kind:'nvidia',key:env.NVIDIA_API_KEY,model:nvidia});
 if(env.OPENROUTER_API_KEY)providers.push({kind:'openrouter',key:env.OPENROUTER_API_KEY,model:router});
 if(!providers.length)throw problem(503,'Cloud planning is not configured. Your local plan still works.');
 return {providers};
}
export function makeProviderRequest(input,provider){
 const ids=input.topics.map(t=>t.id);
 const messages=[{role:'system',content:'You are Pip, a study planning assistant. This is a published course outline, not personal student data. Output only a JSON object with order (every topic ID exactly once, prerequisite order preferred) and advice (at most 500 characters of generic study advice). Do not invent topics or sources, use tools, or include Markdown.'},{role:'user',content:JSON.stringify(input)}];
 if(provider.kind==='nvidia'&&provider.model===NVIDIA_MODEL)return {model:provider.model,messages,stream:false,temperature:0.2,top_p:0.95,max_tokens:1800,chat_template_kwargs:{enable_thinking:false}};
 if(provider.kind==='openrouter'&&provider.model===OPENROUTER_MODEL)return {model:provider.model,messages,stream:false,max_tokens:3000,reasoning:{effort:'low'},
 provider:{data_collection:'deny',zdr:true,require_parameters:true,allow_fallbacks:false,max_price:{prompt:0,completion:0,request:0}},
 response_format:{type:'json_schema',json_schema:{name:'study_plan_draft',strict:true,schema:{type:'object',additionalProperties:false,properties:{order:{type:'array',items:{type:'string',enum:ids},minItems:ids.length,maxItems:ids.length},advice:{type:'string',maxLength:500}},required:['order','advice']}}}};
 throw problem(503,'Unknown provider. Your local plan still works.');
}
export function parsePlanDraft(data,input){
 const ids=new Set(input.topics.map(t=>t.id));
 if(!exact(data,'advice,order')||!string(data.advice,500)||!Array.isArray(data.order)||data.order.length!==ids.size||new Set(data.order).size!==ids.size||data.order.some(id=>!ids.has(id)))throw problem(502,'Model returned an invalid plan. Your local plan is unchanged.');
 return data;
}
async function requestOne(input,provider,{fetcher,signal}){
 const payload=makeProviderRequest(input,provider);
 const endpoint=provider.kind==='nvidia'?NVIDIA_ENDPOINT:ROUTER_ENDPOINT;
 const headers={Authorization:'Bearer '+provider.key,'Content-Type':'application/json',...(provider.kind==='openrouter'?{'HTTP-Referer':'https://ask-pip.vercel.app','X-OpenRouter-Title':'StudyPilot'}:{})};
 const response=await fetcher(endpoint,{method:'POST',redirect:'error',headers,body:JSON.stringify(payload),signal:AbortSignal.any([signal,AbortSignal.timeout(24000)])});
 if(!response.ok){await response.body?.cancel().catch(()=>{});throw problem(response.status===429?429:503,'Cloud provider unavailable. Your local plan still works.');}
 if(!response.body)throw problem(502,'Model returned an incomplete plan.');
 const reader=response.body.getReader(),parts=[];let bytes=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>64000)throw problem(502,'Model response exceeds the limit.');parts.push(Buffer.from(value))}}finally{await reader.cancel().catch(()=>{})}
 let result;try{result=JSON.parse(Buffer.concat(parts).toString('utf8'))}catch{throw problem(502,'Model returned an invalid response.');}
 const choice=result.choices?.[0];
 if(choice?.finish_reason!=='stop'||typeof choice.message?.content!=='string')throw problem(502,'Model returned an incomplete plan.');
 // Only the final answer is parsed; never expose chain-of-thought or raw upstream details.
 let draft;try{draft=JSON.parse(choice.message.content.trim().replace(/^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$/gi,''))}catch{throw problem(502,'Model returned invalid JSON.');}
 return {draft:parsePlanDraft(draft,input),model:provider.model,provider:provider.kind};
}
export async function requestDraft(input,config,{fetcher=fetch,signal}={}){
 const deadline=AbortSignal.timeout(50000),combined=signal?AbortSignal.any([signal,deadline]):deadline;
 let last;
 for(const provider of config.providers){
  combined.throwIfAborted();
  try{return await requestOne(input,provider,{fetcher,signal:combined})}catch(e){last=e;if(combined.aborted)throw problem(503,'Planning cancelled. Your local plan still works.');}
 }
 throw problem(last?.status===429?429:503,'Cloud planning unavailable or at quota. Your local plan still works.');
}
