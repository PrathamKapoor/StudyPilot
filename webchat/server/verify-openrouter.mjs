// Explicit one-shot synthetic deployment probe; never log secrets or user data.
import {plannerConfig,parsePlanRequest,requestDraft} from './openrouter-planner.js';
try {
 const config=plannerConfig(process.env,process.env.STUDYPILOT_PLANNER_ACCESS_CODE);
 const input=parsePlanRequest({confirm:true,subject:'Synthetic arithmetic',goal:'Review two basic topics',minutesPerDay:20,topics:[{id:'0:0',title:'Addition',minutes:10,weak:false},{id:'0:1',title:'Subtraction',minutes:10,weak:true}]});
 await requestDraft(input,config);
 console.log('OpenRouter verification: PASS — free-only private route, validated synthetic draft.');
} catch(error) {
 console.error('OpenRouter verification: FAIL — '+([400,401,429,502,503].includes(error.status)?String(error.status):'network or timeout')+'. No credentials or provider response logged.');
 process.exitCode=1;
}
