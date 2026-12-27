import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import handler from '../api/chat.js';

const frame = value => `data: ${JSON.stringify(value)}\n\n`;
const text = frame({event:'text',text:'Hello 🌍'});
const done = frame({event:'done',finish:'stop'});
async function run(chunks, failure) {
 const original = globalThis.fetch;
 globalThis.fetch = async () => new Response(new ReadableStream({
  start(controller) { for (const chunk of chunks) controller.enqueue(typeof chunk === 'string' ? new TextEncoder().encode(chunk) : chunk); if (failure) controller.error(new Error('PRIVATE upstream detail')); else controller.close(); }
 }), {headers:{'content-type':'text/event-stream'}});
 const res = new class extends EventEmitter {
  constructor(){super();this.headers={};this.headersSent=false;this.output='';this.statusCode=200}
  setHeader(k,v){this.headers[k]=v} status(n){this.statusCode=n;return this} json(v){this.headersSent=true;this.output=JSON.stringify(v);return this} write(v){this.headersSent=true;this.output+=v.toString();return true} end(){this.ended=true}
 }();
 try { await handler({method:'POST',headers:{'x-study-token':'a'.repeat(32)},body:{confirm:true,message:'Hello',source:'cloud',tier:'1.7b'}},res); return res; } finally { globalThis.fetch=original; }
}
function events(result){return [...result.output.matchAll(/^data: (.+)$/gm)].map(m=>JSON.parse(m[1]));}
function failed(result){const e=events(result);assert.ok(result.statusCode>=400 || e.some(x=>x.event==='error'));assert.ok(!e.some(x=>x.event==='done'));assert.doesNotMatch(result.output,/PRIVATE/);}

test('fragmented UTF-8 frames are relayed as a complete response',async()=>{
 const bytes=new TextEncoder().encode(text+done);const chunks=Array.from(bytes,b=>Uint8Array.of(b));const result=await run(chunks);assert.deepEqual(events(result),[{event:'text',text:'Hello 🌍'},{event:'done',finish:'stop'}]);
});
test('empty, truncated and malformed streams cannot report success',async()=>{
 for(const input of ['',frame({event:'text',text:'  '})+done,text,text+done.slice(0,-2),text+'data: {bad}\n\n'+done,text+done+'data: {bad}\n\n']) failed(await run([input]));
});
test('upstream errors are sanitized and never followed by success',async()=>{
 failed(await run([text+frame({event:'error',message:'PRIVATE upstream detail'})+done]));
});
test('oversize streams cannot report success',async()=>{failed(await run([text+'x'.repeat(128001)+done]));});
test('read failures do not expose details or report success',async()=>{failed(await run([],true));});
test('empty completion and invalid UTF-8 cannot report success',async()=>{
 failed(await run([done]));
 failed(await run([text,Uint8Array.of(0xff),done]));
});
test('CRLF and heartbeat frames survive fragmentation',async()=>{
 const result=await run([': heartbeat\r\n\r\n'+(text+done).replaceAll('\n','\r\n')]);
 assert.deepEqual(events(result),[{event:'text',text:'Hello 🌍'},{event:'done',finish:'stop'}]);
});
test('a timeout during a stalled read produces a safe error',async()=>{
 const originalFetch=globalThis.fetch,originalTimeout=AbortSignal.timeout;
 const timer=new AbortController();
 AbortSignal.timeout=()=>timer.signal;
 globalThis.fetch=async()=>new Response(new ReadableStream({start(c){c.enqueue(new TextEncoder().encode(text));}}),{headers:{'content-type':'text/event-stream'}});
 const res=new class extends EventEmitter {constructor(){super();this.output='';this.headersSent=false;this.statusCode=200}setHeader(){}status(n){this.statusCode=n;return this}json(v){this.output=JSON.stringify(v);return this}write(v){this.headersSent=true;this.output+=v}end(){}}();
 try {const pending=handler({method:'POST',headers:{'x-study-token':'a'.repeat(32)},body:{confirm:true,message:'Hello',source:'cloud',tier:'1.7b'}},res);setTimeout(()=>timer.abort(),10);await pending;failed(res)} finally {globalThis.fetch=originalFetch;AbortSignal.timeout=originalTimeout}
});
test('invalid request JSON does not echo private input',async()=>{
 const res={setHeader(){},status(n){this.statusCode=n;return this},json(v){this.output=JSON.stringify(v);return this}};
 await handler({method:'POST',headers:{},body:'{"PRIVATE secret"'},res);
 assert.equal(res.statusCode,400);assert.doesNotMatch(res.output,/PRIVATE/);
});
