import {guestSession} from './guest-session.js';
import {learnerContextKey} from './learner-context.js';

const active='studypilot-current-learner';
const local='studypilot-device-learner';
const guest='studypilot-guest-learner';
const personal=['studypilot-courses-v1','studypilot-chat-history-v1','studypilot-save-chats','studypilot-web-planning-v1','pip-idle-minutes'];
const key=(scope,base)=>base+':'+scope;
let scope;
function device(slot){
 let id=localStorage.getItem(slot);
 if(!id){id=crypto.randomUUID();localStorage.setItem(slot,id)}
 return id;
}
export async function selectLearner(id){
 const nextScope=id?'account-'+encodeURIComponent(id):'guest-'+device(guest);
 const initial=sessionStorage.getItem(active);
 function switchScope(canMove){
  const shared=localStorage.getItem(active);
  if(initial?.startsWith('guest-')&&shared!==initial&&shared!==nextScope){
   throw Error('Another tab changed the active learner. Reload before signing in.');
  }
  if(canMove&&id&&initial===shared&&initial==='guest-'+localStorage.getItem(guest)&&guestSession(localStorage).status==='active'){
   const source=personal.map(name=>[name,localStorage.getItem(key(initial,name))]);
   const available=source.filter(([,value])=>value!==null);
   const occupied=()=>personal.some(name=>localStorage.getItem(key(nextScope,name))!==null);
   if(available.length&&!occupied()&&confirm('Move this guest’s saved courses, drafts and chats into your empty account on this device?')){
    if(localStorage.getItem(active)!==initial||occupied()||guestSession(localStorage).status!=='active'||
       source.some(([name,value])=>localStorage.getItem(key(initial,name))!==value)){
     throw Error('Guest data changed in another tab. Reload to review it.');
    }
    const copied=[];
    try{
     for(const [name,value] of available){localStorage.setItem(key(nextScope,name),value);copied.push(name)}
    }catch(e){
     for(const name of copied)localStorage.removeItem(key(nextScope,name));
     throw e;
    }
    for(const [name] of available)localStorage.removeItem(key(initial,name));
   }
  }
  sessionStorage.setItem(active,nextScope);
  localStorage.setItem(active,nextScope);
  scope=nextScope;
 }
 if(navigator.locks)return navigator.locks.request('studypilot-learner-transfer',()=>switchScope(true));
 switchScope(false);
}
export function signOut(){
 const tab=sessionStorage.getItem(active);
 scope=undefined;
 sessionStorage.removeItem(learnerContextKey);
 sessionStorage.removeItem(active);
 sessionStorage.removeItem('studypilot-hosted-workspace');
 if(localStorage.getItem(active)!==tab)return;
 localStorage.removeItem(active);
 localStorage.removeItem(local);
}
export function matches(id){
 return !!id&&sessionStorage.getItem(active)==='account-'+encodeURIComponent(id);
}
function current(){
 const tab=sessionStorage.getItem(active),shared=localStorage.getItem(active);
 if(tab&&tab===shared&&tab.startsWith('account-'))return tab;
 if(shared?.startsWith('guest-')&&guestSession(localStorage).status==='active')return shared;
 if(tab||shared)return 'locked-'+crypto.randomUUID();
 return 'device-'+device(local);
}
export function scopedKey(name){
 if(!personal.includes(name))return name;
 try{scope??=current()}catch{scope='temporary-'+crypto.randomUUID()}
 return key(scope,name);
}
export function guard(){
 let expected;
 try{expected=localStorage.getItem(active)}catch{return}
 function verify(){
  if(expected!==localStorage.getItem(active)||expected?.startsWith('account-')&&expected!==sessionStorage.getItem(active)){
   document.body.replaceChildren();
   sessionStorage.removeItem(learnerContextKey);
   sessionStorage.removeItem(active);
   sessionStorage.removeItem('studypilot-hosted-workspace');
   location.replace('/auth.html?error=session');
  }
 }
 window.addEventListener('storage',verify);
 window.addEventListener('pageshow',verify);
 verify();
}
export function legacyExport(container){
 if(localStorage.getItem(active)||!personal.some(k=>localStorage.getItem(k)))return;
 const b=document.createElement('button');b.type='button';
 b.textContent='Export unassigned local records';
 b.onclick=()=>{
  if(!confirm('These older records have no learner label. Only export for private review if they are yours.'))return;
  const data=Object.fromEntries(personal.map(k=>[k,localStorage.getItem(k)]));
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
  a.download='unassigned-study-records.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 };
 container?.append(b);
}
