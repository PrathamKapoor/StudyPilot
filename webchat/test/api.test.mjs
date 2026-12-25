import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateChat} from '../api/chat.js';
import {validateUrl,isPublicIPv4} from '../api/syllabus.js';
const request={message:'Explain AVL rotations.',source:'demo',tier:'1.7b',confirm:true};
test('model destination is fixed and request requires approval',()=>{
 assert.equal(validateChat(request).url,'https://pocketai-v3-caiwg.sprites.app/api/chat');
 for(const bad of [{...request,confirm:false},{...request,source:'http://localhost'},{...request,url:'x'},{...request,tier:'other'}])assert.throws(()=>validateChat(bad))
});
test('protected worker requires service token, not embedded in code',()=>{
 assert.throws(()=>validateChat({...request,source:'cloud'}));
 const token='x'.repeat(43),result=validateChat({...request,source:'cloud'},token);assert.equal(result.token,token);assert.equal(result.url,'https://studypilot-v1-cakmy.sprites.app/api/chat');assert.ok(!result.payload.prompt.includes(token))
});
test('credential and size checks',()=>{
 assert.throws(()=>validateChat({...request,message:'api_key=abcdefghijklmnop'}));
 assert.throws(()=>validateChat({...request,message:'a'.repeat(2201)}));
 assert.throws(()=>validateChat({...request,message:'a'.repeat(1900)}));
});
test('syllabus URLs reject local, signed and nonsecure links',()=>{
 for(const url of ['http://example.org','https://127.0.0.1/a','https://[::1]/','https://0x7f000001/','https://localhost/a','https://host.internal/','https://user:pw@example.org/','https://example.org:444/a','https://example.org/?token=xyz'])assert.throws(()=>validateUrl(url));
 assert.equal(validateUrl('https://example.edu/syllabus.pdf#p1').href,'https://example.edu/syllabus.pdf');
});
test('DNS pinning only allows public IPv4 addresses',()=>{
 for(const ip of ['127.0.0.1','10.0.0.1','192.168.0.1','172.31.0.1','169.254.169.254','100.64.0.1','192.0.2.1','198.18.0.1','203.0.113.1','224.0.0.1','::1'])assert.equal(isPublicIPv4(ip),false);
 assert.equal(isPublicIPv4('8.8.8.8'),true);
});

test('short prompts use smaller generation budgets and Unicode bytes are capped',()=>{
 assert.equal(validateChat({...request,message:'What is 5 x 5?'}).payload.max_tokens,96);
 assert.equal(validateChat(request).payload.max_tokens,192);
 assert.throws(()=>validateChat({...request,message:'आ'.repeat(1200)}));
});
