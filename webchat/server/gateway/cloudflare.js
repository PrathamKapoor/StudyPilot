export const CLOUDFLARE_MODEL = '@cf/openai/gpt-oss-20b';

// Published Workers AI rates per million input and output tokens. These are estimates,
// including when the token counts are supplied by the provider.
export function estimateNeurons(inputTokens, outputTokens) {
  return Math.max(1, Math.ceil((inputTokens * 18182 + outputTokens * 27273) / 1_000_000));
}

export function reserveNeurons(messages, maxTokens, schema) {
  // UTF-8 bytes are a conservative proxy for tokenization. Reserve prompt framing
  // and the full completion allowance, including reasoning, before the call.
  const bytes = Buffer.byteLength(JSON.stringify(messages), 'utf8');
  const schemaBytes = schema ? Buffer.byteLength(JSON.stringify(schema), 'utf8') : 0;
  return estimateNeurons(bytes + schemaBytes + 256, maxTokens);
}

export function usageNeurons(usage) {
  const input = usage?.prompt_tokens, output = usage?.completion_tokens;
  if (![input,output].every(value=>Number.isSafeInteger(value) && value>=0 && value<=250000) ||
      input === 0 || output === 0) return null;
  if (usage.total_tokens != null && usage.total_tokens !== input + output) return null;
  return estimateNeurons(input,output);
}

export function cloudflareProvider(env, fetcher) {
  if (env.STUDYPILOT_GATEWAY_MODE !== 'production' || (env.VERCEL_ENV === 'production' && env.STUDYPILOT_ALLOW_CLOUDFLARE_PRODUCTION !== '1') ||
      env.STUDYPILOT_CLOUDFLARE_FREE_CONFIRMED !== '1' || env.CLOUDFLARE_AI_MODEL !== CLOUDFLARE_MODEL ||
      !/^[0-9a-f]{32}$/.test(env.CLOUDFLARE_ACCOUNT_ID ?? '') ||
      !/^[A-Za-z0-9_-]{20,128}$/.test(env.CLOUDFLARE_API_TOKEN ?? '')) return null;

  const endpoint = 'https://api.cloudflare.com/client/v4/accounts/' + env.CLOUDFLARE_ACCOUNT_ID + '/ai/v1/chat/completions';
  return {
    name:'cloudflare', model:CLOUDFLARE_MODEL, meter:{reserveNeurons,usageNeurons},
    completionBudget(maxTokens, structured) {
      // Reasoning tokens count against the same allowance as the JSON content.
      return structured ? Math.ceil(maxTokens * 1.25) : maxTokens;
    },
    request(messages,maxTokens,signal,structured,schema) {
      // JSON mode requires the response to end at the JSON value. The legacy
      // gateway prompt's text sentinel is used by a different upstream route.
      const cloudflareMessages=structured?messages.map(message=>message.role==='system'
        ?{...message,content:message.content.replace(/ After the closing brace, write a newline and END_DRAFT, then stop\.$/,'')}
        :message):messages;
      const responseFormat = schema
        ? { type:'json_schema', json_schema:{ name:'studypilot_curriculum', strict:true, schema } }
        : { type:'json_object' };
      return fetcher(endpoint,{
        method:'POST',redirect:'error',signal,
        headers:{ Authorization:'Bearer '+env.CLOUDFLARE_API_TOKEN,'Content-Type':'application/json' },
        body:JSON.stringify({model:CLOUDFLARE_MODEL,messages:cloudflareMessages,max_tokens:maxTokens,stream:true,
          stream_options:{include_usage:true},reasoning_effort:'low',temperature:structured?0.2:0.4,
          ...(structured ? {response_format:responseFormat} : {})}),
      });
    },
  };
}
