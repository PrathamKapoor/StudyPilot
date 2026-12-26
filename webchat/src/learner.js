import {guestSession} from './guest-session.js';

const active='studypilot-current-learner';
const local='studypilot-device-learner';
const guest='studypilot-guest-learner';
const personal=['studypilot-courses-v1','studypilot-chat-history-v1','studypilot-save-chats','studypilot-web-planning-v1','pip-idle-minutes'];
const key=(scope,base)=>base+':'+scope;
function device(slot){
 let id=localStorage.getItem(slot);
 if(!id){id=crypto.randomUUID();localStorage.setItem(slot,id)}
 return id;
}
export function selectLearner(id){
 const scope=id?'account-'+encodeURIComponent(id):'guest-'+device(guest);
 if(id&&sessionStorage.getItem(active)==='guest-'+localStorage.getItem(guest)&&localStorage.getItem(guest)&&guestSession(localStorage).status==='active'){
  const from='guest-'+device(guest);
  const available=personal.filter(name=>localStorage.getItem(key(from,name))!==null);
  if(available.length&&!personal.some(name=>localStorage.getItem(key(scope,name))!==null)
     &&confirm('Move this guest’s saved courses, drafts and chats into your empty account on this device?')){
   for(const name of available)localStorage.setItem(key(scope,name),localStorage.getItem(key(from,name)));
   for(const name of available)localStorage.removeItem(key(from,name));
  }
 }
 sessionStorage.setItem(active,scope);
 localStorage.setItem(active,scope);
}
export function signOut(){
 sessionStorage.removeItem(active);
 sessionStorage.removeItem('studypilot-hosted-workspace');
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
let scope;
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
