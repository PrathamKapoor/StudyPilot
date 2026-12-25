'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {Workspace}=require('./workspace.cjs');
const {allocate}=require('../hosted/allocate.cjs');
const {validate,bundled,hash}=require('./catalog.cjs');
async function fixture(fn){
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'pilot-'));
 const root=path.join(temp,'course');await fs.mkdir(root);await fs.mkdir(path.join(root,'nested'));
 await fs.writeFile(path.join(root,'lecture.md'),'AVL rotation\nBalanced tree');await fs.writeFile(path.join(root,'nested','database.txt'),'LEFT JOIN\nAVL tree');await fs.writeFile(path.join(root,'.env'),'SECRET');await fs.writeFile(path.join(temp,'outside.txt'),'private');
 const ws=new Workspace();await ws.select(root);
 try{await fn(ws,root,temp)}finally{await fs.rm(temp,{recursive:true,force:true})}
}
test('scoped list and search',()=>fixture(async(ws)=>{
 const l=await ws.list();assert.deepEqual(l.files.map(x=>x.path),['lecture.md','nested/database.txt']);
 const r=await ws.search('AVL rotation');assert.equal(r.hits[0].path,'lecture.md');assert.equal(r.hits[0].line,1);
}));
test('read blocks traversal, hidden files and absolute paths',()=>fixture(async(ws,root,temp)=>{
 for(const rel of ['../outside.txt','.env',path.join(temp,'outside.txt'),'nested/../lecture.md','C:\\secret.txt','nested//database.txt'])await assert.rejects(ws.read(rel));
 assert.match((await ws.read('lecture.md')).text,/AVL rotation/);
}));
test('filesystem link outside workspace denied',()=>fixture(async(ws,root,temp)=>{
 const outside=path.join(temp,'outside'),link=path.join(root,'external');
 await fs.mkdir(outside);
 await fs.writeFile(path.join(outside,'notes.txt'),'private');
 await fs.symlink(outside,link,process.platform==='win32'?'junction':'dir');
 await assert.rejects(ws.read('external/notes.txt'),/Links are outside/);
 assert.ok(!(await ws.list()).files.some(file=>file.path.startsWith('external/')));
}));
test('create and edit requires matching snapshot',()=>fixture(async(ws,root)=>{
 const d=await ws.draft('note.md','new note',null);const created=await ws.commit(d);assert.equal(await fs.readFile(path.join(root,'note.md'),'utf8'),'new note');
 await assert.rejects(ws.draft('note.md','bad',null));const edit=await ws.draft('note.md','edited',created.hash);
 await fs.writeFile(path.join(root,'note.md'),'concurrent');await assert.rejects(ws.commit(edit));assert.equal(await fs.readFile(path.join(root,'note.md'),'utf8'),'concurrent')
}));
test('approved edit commits, stale workspace blocked',()=>fixture(async(ws,root)=>{
 const f=await ws.read('lecture.md');const d=await ws.draft('lecture.md','updated',f.hash);await ws.commit(d);assert.equal((await ws.read('lecture.md')).text,'updated');
 const pending=await ws.draft('draft.md','text');ws.clear();await assert.rejects(ws.commit(pending))
}));
test('no arbitrary execution or unsafe app open',()=>fixture(async(ws,root)=>{
 await fs.writeFile(path.join(root,'code.py'),'print(1)');await assert.rejects(ws.openable('code.py'));assert.equal(await ws.openable('lecture.md'),await fs.realpath(path.join(root,'lecture.md')));await assert.rejects(ws.draft('script.py','x'));await assert.rejects(ws.draft('AGENTS.md','x'))
}));
test('oversized files rejected',()=>fixture(async(ws,root)=>{
 await fs.writeFile(path.join(root,'large.txt'),Buffer.alloc(1024*1024+1));await assert.rejects(ws.read('large.txt'))
}));
test('numeric plan allocates exact budget and prioritizes difficulty',()=>{
 for(let minutes=15;minutes<=480;minutes++){const result=allocate({minutes,ratings:[3,1,2]});assert.equal(result.minutes.reduce((a,b)=>a+b),minutes);assert.ok(result.minutes[0]>=result.minutes[2]&&result.minutes[2]>=result.minutes[1]);assert.ok(result.minutes.every(x=>x>=5))}
 assert.throws(()=>allocate({minutes:30,ratings:[1,2],names:['private']}));assert.throws(()=>allocate({minutes:2,ratings:[1]}));
});
test('catalog validation is declarative and rejects unknown tool ids',()=>{
 assert.equal(hash(bundled).length,64);assert.throws(()=>validate({...bundled,skills:[{id:'execute',label:'x',description:'x',prompt:'x'}]}))
});
test('credential backstop blocks recognizable secrets',()=>{
 const {assertShareable}=require('./privacy.cjs');
 assert.throws(()=>assertShareable('-----BEGIN PRIVATE KEY-----'));
 assert.throws(()=>assertShareable('api_key=abcdefghijklmnopqr'));
 assert.doesNotThrow(()=>assertShareable('Explain API key concepts.'));
});
test('replaced course directory cannot silently inherit trust',()=>fixture(async(ws,root,temp)=>{
 const draft=await ws.draft('note.md','private',null);
 await fs.rename(root,root+'-old');await fs.mkdir(root);await fs.writeFile(path.join(root,'lecture.md'),'different');
 await assert.rejects(ws.list());await assert.rejects(ws.read('lecture.md'));await assert.rejects(ws.commit(draft));
 await ws.select(root);assert.equal((await ws.read('lecture.md')).text,'different');
}));
test('hardlinks to files outside selected folder are rejected',()=>fixture(async(ws,root,temp)=>{
 await fs.link(path.join(temp,'outside.txt'),path.join(root,'linked.txt'));
 await assert.rejects(ws.read('linked.txt'));await assert.rejects(ws.openable('linked.txt'));
 assert.ok(!(await ws.list()).files.some(x=>x.path==='linked.txt'));
}));
test('blocked device names and private folders',()=>fixture(async(ws)=>{
 for(const file of ['CON.txt','aux.md','nested/LPT1.txt','secret.txt','private/foo.txt','nested/database.txt:stream','nested/database.txt.'])await assert.rejects(ws.read(file))
}));
