import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

test('a save in another course cannot hide deletion of stale course progress',()=>{
 const source=readFileSync(new URL('../src/course.js',import.meta.url),'utf8');
 const code=source.slice(source.indexOf('let revision;'),source.indexOf("window.addEventListener('beforeunload'"));
 const original={last:1,consent:['a','b'],custom:[],active:'a',lessonId:'0:0',budget:45,progress:{a:{lessons:{},seconds:7},b:{lessons:{},seconds:3}}};
 let stored=JSON.stringify(original),reloads=0;
 const localStorage={getItem:()=>stored,setItem:(_key,value)=>{stored=value},removeItem:()=>{stored=null}};
 const ctx=vm.createContext({localStorage,KEY:'courses',active:'b',saved:true,consent:new Set(['a','b']),catalog:[{id:'a'},{id:'b'}],progress:structuredClone(original.progress),lessonId:'0:0',budget:45,
  stats:()=>({lessons:{},seconds:4}),course:()=>({id:ctx.active}),retention:()=>{},purgeThreads:()=>{},invalidate:()=>{},emotion:()=>{},$:()=>({}),
  window:{addEventListener:()=>{}},document:{body:{}},location:{reload:()=>{reloads++}},structuredClone});
 vm.runInContext(code,ctx);
 stored=JSON.stringify({...original,consent:['b'],progress:{b:original.progress.b}});
 assert.equal(vm.runInContext('save()',ctx),true);
 ctx.active='a';
 vm.runInContext('save(true)',ctx);
 assert.equal(reloads,1);
 assert.deepEqual(JSON.parse(stored).consent,['b']);
 assert.deepEqual(JSON.parse(stored).progress,{b:{lessons:{},seconds:4}});
});

test('a tab can update a dependent course after locally invalidating its calendar', () => {
 const source = readFileSync(new URL('../src/course.js', import.meta.url), 'utf8');
 const code = source.slice(source.indexOf('let revision;'), source.indexOf("window.addEventListener('beforeunload'"));
 const storedA = {lessons:{},seconds:7,confirmed:['original']};
 const storedB = {lessons:{},seconds:3,calendar:{dependencies:['a'],input:'new windows'}};
 const progress = {a:{...storedA,confirmed:['updated']},b:structuredClone(storedB)};
 let stored = JSON.stringify({last:1,consent:['a','b'],custom:[],active:'a',lessonId:'0:0',budget:45,progress:{a:storedA,b:storedB}});
 let reloads = 0;
 const ctx = vm.createContext({
  localStorage:{getItem:()=>stored,setItem:(_key,value)=>{stored=value}},
  KEY:'courses',active:'a',saved:true,consent:new Set(['a','b']),catalog:[{id:'a'},{id:'b'}],
  lessonId:'0:0',budget:45,progress,stats:()=>progress[ctx.active],course:()=>({id:ctx.active}),
  retention:()=>{},purgeThreads:()=>{},emotion:()=>{},$:()=>({}),
  invalidate(state){if(state?.calendar){state.pendingWindows=state.calendar.input;delete state.calendar}},
  window:{addEventListener:()=>{}},document:{body:{}},location:{reload:()=>{reloads++}},structuredClone,
 });
 vm.runInContext(code,ctx);
 assert.equal(vm.runInContext('save()',ctx),true);
 ctx.active='b';
 progress.b.seconds=4;
 assert.equal(vm.runInContext('save()',ctx),true);
 assert.equal(reloads,0);
 assert.deepEqual(JSON.parse(stored).progress.b,{lessons:{},seconds:4,pendingWindows:'new windows'});
});
