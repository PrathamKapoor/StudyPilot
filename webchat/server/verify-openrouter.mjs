// Explicit synthetic/public-catalog probe; never log credentials or upstream content.
import {plannerConfig,parsePlanRequest,requestDraft} from './openrouter-planner.js';
try {
 const config=plannerConfig({...process.env,OPENROUTER_PLANNER_ENABLED:'true'},process.env.STUDYPILOT_PLANNER_ACCESS_CODE);
 const input=parsePlanRequest({confirm:true,courseId:'ds'});
 const result=await requestDraft(input,config,{fetcher:async(url,options)=>{
  const response=await fetch(url,options);
  console.log('Planner provider HTTP: '+(url.includes('nvidia.com')?'NVIDIA':'OpenRouter')+' '+response.status);
  return response;
 }});
 console.log('Planner verification: PASS — '+result.provider+' '+result.model+' validated public outline.');
} catch(error) {
 console.error('Planner verification: FAIL — '+(Number.isInteger(error.status)?error.status:'network or timeout')+'. No credentials or upstream response logged.');
 process.exitCode=1;
}
