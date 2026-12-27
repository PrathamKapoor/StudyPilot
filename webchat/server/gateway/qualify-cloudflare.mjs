import { makeProviders, createInference } from './providers.js';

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
for (const structured of [false,true]) {
  const operation = structured ? 'structured' : 'streaming';
  let reserved, estimatedFromUsage, chunks = 0;
  try {
    const result = await infer({
      messages:[
        {role:'system',content:structured?'Return exactly one JSON object with property answer, a number.':'Answer with a single number.'},
        {role:'user',content:'What is six plus seven?'}
      ],
      signal:AbortSignal.timeout(45000),
      maxTokens:320,
      structured,
      onText(){chunks++},
      meter:{
        async reserve(estimate){
          if (reserved !== undefined || estimate>50) throw Error('qualification_bound');
          reserved = estimate;
          return operation;
        },
        async reconcile(id,estimate){ if(id===operation)estimatedFromUsage = estimate; },
      },
    });
    const answer = structured ? JSON.parse(result.text).answer : Number(result.text.trim());
    if (answer !== 13) throw Error('answer_mismatch');
    console.log(JSON.stringify({ operation, status:'passed', model:result.model, chunks, reserved,
      estimatedFromUsage:estimatedFromUsage ?? null }));
  } catch (error) {
    console.error(JSON.stringify({ operation, status:'failed',
      code:typeof error.code === 'string' && /^[a-z_]{1,60}$/.test(error.code)?error.code:'unverified_response' }));
    process.exitCode = 1;
    break;
  }
}
