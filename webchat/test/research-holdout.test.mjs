import test from 'node:test';
import assert from 'node:assert/strict';
import {research} from '../server/gateway/research.js';

test('selects relevant educational publishers beyond the original computing catalog',async()=>{
 const cases=[
  ['TCP congestion window','www.rfc-editor.org','The TCP congestion window controls how many segments a sender may place in flight.'],
  ['Modular arithmetic remainders','math-cs.gordon.edu','Modular arithmetic classifies integers according to their remainders after division by a modulus.'],
  ['Contribution margin and unit economics','openstax.org','Contribution margin is sales revenue less variable costs and contributes to covering fixed costs.'],
  ['Interpreting historical primary sources','openstax.org','Primary sources provide direct evidence from the historical period under investigation.'],
  ['Thermal conduction and conductivity','openstax.org','Thermal conduction transfers energy through matter, and conductivity controls the magnitude of the flow.'],
 ];
 for(const [topic,hostname,body] of cases){
  const result=await research(topic,[],{signal:new AbortController().signal,fetcher:async url=>({
   kind:'html',text:'<h2>Reading</h2><p>'+body+'</p>',
  })});
  assert.ok(result.sources.length,topic);
  assert.equal(new URL(result.sources[0].url).hostname,hostname);
  assert.equal(result.sources[0].excerpt,body);
 }
});

test('a containing word and an unrelated heading do not make a passage evidence',async()=>{
 const result=await research('heat flux',['https://example.edu/material'],{signal:new AbortController().signal,fetcher:async()=>({
  kind:'html',text:'<h2>Heat flux</h2><p>The theater company staged a production about wheat farming in rural communities.</p>',
 })});
 assert.equal(result.sources.length,0);
});

test('the displayed excerpt includes material matched near the end of a long passage', async () => {
  const tail = 'Heat flux is the rate of thermal energy transfer per unit area.';
  const result = await research('heat flux', ['https://example.edu/reading'], {
    signal: new AbortController().signal,
    fetcher: async () => ({
      kind: 'html',
      text: '<p>' + 'General classroom reading with introductory material. '.repeat(21) + tail + '</p>',
    }),
  });
  assert.ok(result.sources[0].excerpt.includes(tail));
  assert.ok(result.sources[0].excerpt.length <= 1000);
});

test('a trusted topic heading can use a related substantive passage without repeated query words',async()=>{
 const evidence='To find the amount available for overhead, subtract the total variable costs from sales revenue.';
 const result=await research('unit economics',[],{
   signal:new AbortController().signal,
   fetcher:async()=>({kind:'html',text:'<h2>Unit economics</h2><p>'+evidence+'</p>'}),
 });
 assert.equal(result.sources[0].excerpt,evidence);
});

test('overlapping windows from a single paragraph do not duplicate evidence',async()=>{
 const before='Network traffic details and practical information. '.repeat(18);
 const after='Additional text with operational implementation details. '.repeat(14);
 const result=await research('congestion window',['https://example.edu/reading'],{
   signal:new AbortController().signal,
   fetcher:async()=>({kind:'html',text:'<p>'+before+'The congestion window limits unacknowledged data. '+after+'</p>'}),
 });
 assert.equal(result.sources.length,1);
 assert.match(result.sources[0].excerpt,/congestion window limits/);
});
