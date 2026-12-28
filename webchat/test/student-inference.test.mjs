import test from 'node:test';
import assert from 'node:assert/strict';
import {studentReply} from '../src/student-inference.js';

const requestId = 'c8a26d4d-7717-4ef3-be6d-ef986b700539';
const frame = (sequence,type,data) => 'event: '+type+'\ndata: '+JSON.stringify({version:1,requestId,sequence,type,data})+'\n\n';
const stream = (body) => new Response(body,{headers:{'content-type':'text/event-stream'}});
const reply = async (fetcher) => studentReply('Explain queueing delays.', {requestId,fetcher});

test('sends only the reviewed public question and waits for completion', async()=>{
 const result = await reply(async (url, options)=>{
  assert.equal(url,'/api/web-auth?action=inference');
  assert.equal(options.credentials,'same-origin');
  assert.deepEqual(JSON.parse(options.body),{version:1,type:'chat',requestId,publicOnly:true,input:{question:'Explain queueing delays.'}});
  assert.equal(options.headers.Authorization,undefined);
  return stream(frame(1,'chat_delta',{text:'A queue grows when input exceeds capacity.'})+
    frame(2,'complete',{provider:'fixture',citations:[]}));
 });
 assert.match(result.answer,/queue grows/);
});

test('partial, rejected, reordered and duplicated terminal frames do not produce replies', async()=>{
 const delta=frame(1,'chat_delta',{text:'Partial answer'});
 for (const body of [delta, delta+frame(2,'failure',{message:'Incomplete'}), delta+frame(3,'complete',{provider:'fixture'}),
  delta+frame(2,'complete',{provider:'fixture'})+frame(3,'complete',{provider:'fixture'})]) {
  await assert.rejects(reply(async()=>stream(body)));
 }
 await assert.rejects(reply(async()=>new Response(null,{status:401})),/Sign in from Account/);
 await assert.rejects(reply(async()=>new Response(null,{status:429})),/request limit/);
});

test('CRLF and comment frames are supported and malformed deltas fail safely', async()=>{
 const body=': heartbeat\r\n\r\nretry: 1000\r\n\r\n'+(frame(1,'chat_delta',{text:'Valid answer.'})+
   frame(2,'complete',{provider:'fixture'})).replaceAll('\n','\r\n');
 assert.equal((await reply(async()=>stream(body))).answer,'Valid answer.');
 await assert.rejects(reply(async()=>stream(frame(1,'chat_delta',{text:{}})+frame(2,'complete',{provider:'fixture'}))),/invalid reply/);
});

test('validated partial text reaches the caller before completion and a later failure still rejects', async()=>{
 let controller, seen;
 const first = new Promise(resolve=>{seen=resolve});
 const body = new ReadableStream({ start(c){controller=c} });
 const pending = studentReply('Explain queues.', {
   requestId,
   fetcher: async()=>stream(body),
   onText: text=>seen(text),
 });
 controller.enqueue(new TextEncoder().encode(frame(1,'chat_delta',{text:'Work in progress'})));
 const observed = await Promise.race([first, new Promise(resolve=>setTimeout(()=>resolve('waiting'),50))]);
 controller.enqueue(new TextEncoder().encode(frame(2,'failure',{code:'interrupted',message:'Private upstream details.'})));
 controller.close();
 await assert.rejects(pending,{code:'interrupted'});
 assert.equal(observed,'Work in progress');
});

test('capacity guidance survives JSON without Content-Length and terminal SSE', async()=>{
 const headers = {'content-type':'application/json', 'retry-after':'75'};
 const json = JSON.stringify({error:{code:'request_active',message:'Private upstream detail.'}});
 await assert.rejects(reply(async()=>new Response(json,{headers,status:429})),error=>{
  assert.equal(error.code,'request_active');
  assert.equal(error.retryAfterSeconds,75);
  assert.match(error.message,/previous request is still finishing/);
  assert.doesNotMatch(error.message,/Private upstream detail/);
  return true;
 });
 await assert.rejects(reply(async()=>stream(frame(1,'failure',{code:'provider_throttled',retryAfterSeconds:40}))),
  {code:'provider_throttled',retryAfterSeconds:40});
 await assert.rejects(reply(async()=>new Response(json+' '.repeat(3000),{headers,status:429})),
  {code:'rate_limit'});
});
