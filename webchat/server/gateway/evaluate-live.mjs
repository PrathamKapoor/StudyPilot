import { makeProviders, createInference } from './providers.js';
import { research } from './research.js';
import { cleanModule, cleanOutline, curriculumMessages, parseGenerated } from './curriculum.js';

if (!process.argv.includes('--live')) {
  console.error('Pass --live to run bounded evaluation against configured development providers.');
  process.exit(2);
}
const env = { ...process.env, STUDYPILOT_GATEWAY_MODE: 'development' };
const providers = makeProviders(env);
const signal = AbortSignal.timeout(120_000);
const evidence = await research('thermodynamics first law heat work internal energy', [], { signal });
const intent = { topic: 'First law of thermodynamics for a closed system', level: 'beginner' };
const plan = { title: 'Thermodynamics study', modules: [{
  id: 'm1', title: 'Energy accounting', objective: 'Evaluate heat and work for a closed system.', requires: [],
  lessons: [{ id: 'l1', title: 'Work and heat', objective: 'Calculate the change in internal energy.', minutes: 20 }],
}] };
const numeric = {
  name: 'arithmetic_sign_and_unit', maxTokens: 192,
  messages: [{ role: 'user', content: 'A closed system receives 180 J of heat and does 70 J of work. Answer with the change in internal energy, numeric value and unit only.' }],
  passes: value => /^\s*(?:\+)?110\s*(?:J\b|joules\b)[.!]?\s*$/i.test(value),
};
const authored = evidence.sources.length ? [
  { name: 'outline_structure', maxTokens: 800, structured: true, messages: curriculumMessages('outline', intent, evidence.sources),
    passes: value => !!cleanOutline(parseGenerated(value)).modules.length },
  { name: 'module_evidence_math_and_assessment', maxTokens: 2300, structured: true,
    messages: curriculumMessages('module', { ...intent, module: plan.modules[0], prerequisites: [] }, evidence.sources),
    passes: value => !!cleanModule(parseGenerated(value), plan, 'm1', evidence.sources).lessons.length },
] : [];
for (const provider of providers) {
  const infer = createInference([provider], { attemptMs: 30_000 });
  for (const probe of [numeric, ...authored]) {
    const start = Date.now();
    try {
      const result = await infer({ messages: probe.messages, maxTokens: probe.maxTokens, structured: probe.structured, signal });
      let passed = false, validationCode;
      try { passed = probe.passes(result.text); } catch (error) { validationCode = error.code || 'invalid_output'; }
      console.log(JSON.stringify({ live: true, provider: provider.name, case: probe.name, complete: true, passed,
        ...(validationCode ? { validationCode } : {}), milliseconds: Date.now() - start }));
    } catch (error) {
      console.log(JSON.stringify({ live: true, provider: provider.name, case: probe.name, complete: false,
        result: error.code || 'unavailable', milliseconds: Date.now() - start }));
      if (error.status === 429 || error.code === 'privacy_route_unavailable') break;
    }
  }
}
if (!authored.length) console.log(JSON.stringify({ live: false, case: 'structured_drafts', skipped: 'no_verified_source' }));
if (!providers.length) { console.log(JSON.stringify({ live: false, skipped: 'no_configured_provider' })); process.exitCode = 2; }
