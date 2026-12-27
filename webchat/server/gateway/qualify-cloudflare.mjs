import { makeProviders, createInference } from './providers.js';
import { cleanOutline, cleanModule, cleanQuestions, curriculumMessages, parseGenerated } from './curriculum.js';

if (!process.argv.includes('--run-synthetic')) {
  console.error('Requires explicit synthetic qualification and a separately verified Workers Free account.');
  process.exit(2);
}
const env = { ...process.env, STUDYPILOT_GATEWAY_MODE:'production', STUDYPILOT_STUDENT_PROVIDER:'cloudflare' };
const providers = makeProviders(env);
if (providers.length !== 1 || providers[0].name !== 'cloudflare') {
  console.error('Cloudflare qualification is gated by model, account, token and verified Free status.');
  process.exit(2);
}
const infer = createInference(providers);
const source = {id:'s-thermal',excerpt:'Heat flows from a higher temperature region to a lower temperature region. Insulation reduces heat transfer by adding thermal resistance. With the same temperature difference, adding insulation lowers the rate of heat loss.'};
const topic = 'Thermal insulation';
const outline = {title:topic,modules:[{
  id:'m1',title:'Heat loss',requires:[],objective:'Explain the role of insulation.',
  lessons:[{id:'l1',title:'Thermal resistance',objective:'Compare heat loss with and without insulation.',minutes:15}],
}]};
const options = Object.fromEntries(['outline','module','questions'].map(operation=>[operation,{
  operation, structured:true, maxTokens:operation==='module'?3300:1550,
  maxEstimate:350,
  messages:curriculumMessages(operation,{
    topic, level:'beginner', ...(operation==='module'?{module:outline.modules[0],prerequisites:[]}:{}),
  },[source]),
  validate(raw) {
    const draft=parseGenerated(raw);
    if(operation==='outline')cleanOutline(draft);
    else if(operation==='module')cleanModule(draft,outline,'m1',[source]);
    else cleanQuestions(draft,[source]);
  },
}]));
function arithmetic(structured) {
  return {
    operation:structured?'structured':'streaming',structured,maxTokens:320,maxEstimate:50,
    messages:[
      {role:'system',content:structured?'Return exactly one JSON object with property answer, a number.':'Answer with a single number.'},
      {role:'user',content:'What is six plus seven?'}
    ],
    validate(raw) {
      if((structured?JSON.parse(raw).answer:Number(raw.trim()))!==13)throw Error('answer_mismatch');
    },
  };
}
const requested=process.argv.find(arg=>arg.startsWith('--operation='))?.slice(12);
if (requested && !Object.hasOwn(options,requested) && requested!=='chat') {
  console.error('Choose chat, outline, module or questions for the individual benchmark.');
  process.exit(2);
}
const chat=arithmetic(false);
const tests=requested ? [requested==='chat'?{...chat, operation:'chat'}:options[requested]] : [chat,arithmetic(true)];
for (const test of tests) {
  const {operation, structured,maxTokens,maxEstimate,messages,validate}=test;
  let reserved, estimatedFromUsage, chunks = 0;
  try {
    const result = await infer({
      messages, signal:AbortSignal.timeout(45000), maxTokens, structured,
      onText(){chunks++},
      meter:{
        async reserve(estimate){
          if (reserved !== undefined || estimate>maxEstimate) throw Error('qualification_bound');
          reserved = estimate;
          return operation;
        },
        async reconcile(id,estimate){ if(id===operation)estimatedFromUsage = estimate; },
      },
    });
    validate(result.text);
    console.log(JSON.stringify({ operation, status:'passed', model:result.model, chunks, reserved,
      estimatedFromUsage:estimatedFromUsage ?? null }));
  } catch (error) {
    console.error(JSON.stringify({ operation, status:'failed',
      code:typeof error.code === 'string' && /^[a-z_]{1,60}$/.test(error.code)?error.code:'unverified_response' }));
    process.exitCode = 1;
    break;
  }
}
