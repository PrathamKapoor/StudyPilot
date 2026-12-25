import {createRoot} from 'react-dom/client';
import {ArrowRight, BookOpen, CalendarDays, Files, Focus, LockKeyhole, MessageSquare, Play} from 'lucide-react';
import Grainient from './react-bits/Grainient';
import './pip.js';

const icons={arrow:ArrowRight,book:BookOpen,calendar:CalendarDays,files:Files,focus:Focus,lock:LockKeyhole,chat:MessageSquare,play:Play};
for(const node of document.querySelectorAll('[data-icon]')){
  const Icon=icons[node.dataset.icon];
  if(Icon)createRoot(node).render(<Icon size={node.classList.contains('feature-icon')?23:16} aria-hidden="true"/>);
}

const grain=document.querySelector('#hero-grain');
const background=createRoot(grain);
const palette=['#000000','#0a0a0b','#1d100b','#572509','#8d4014'];
new IntersectionObserver(([entry])=>background.render(entry.isIntersecting
  ? <Grainient colors={palette} type="radial" flow={0.58} silk={0.22} grainAmount={0.05} speed={0} grainAnimated={false} interactive={false} clickSwirl={false} intro={false} dpr={1}/>
  : null)).observe(grain);

const menu=document.querySelector('#menu-toggle'),nav=document.querySelector('#site-nav');
function showMenu(open){nav.dataset.open=String(open);menu.setAttribute('aria-expanded',String(open));menu.setAttribute('aria-label',open?'Close navigation':'Open navigation');}
menu.onclick=()=>showMenu(nav.dataset.open!=='true');
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&nav.dataset.open==='true'){showMenu(false);menu.focus();}});
nav.addEventListener('click',event=>{if(event.target.closest('a'))showMenu(false);});

const video=document.querySelector('#product-demo'),toggle=document.querySelector('#demo-toggle');
function label(){toggle.textContent=video.paused?'Play demo':'Pause demo';}
video.addEventListener('play',label);
video.addEventListener('pause',label);
video.addEventListener('ended',label);
function play(){video.play().catch(label);}
toggle.onclick=()=>{if(video.paused)play();else video.pause();};
document.querySelector('.watch-link').addEventListener('click',play);
document.addEventListener('visibilitychange',()=>{if(document.hidden)video.pause();});

if(document.body.dataset.platform==='web'){
  function entryPath(){
    try{
      if(localStorage.getItem('studypilot-save-chats')==='on'){
        const threads=JSON.parse(localStorage.getItem('studypilot-chat-history-v1')||'[]');
        const savedLimit=Number(localStorage.getItem('pip-idle-minutes'));
        const idle=[5,15,30,60].includes(savedLimit)?savedLimit:30;
        if(Array.isArray(threads)&&threads.some(thread=>Number.isFinite(thread?.updated)&&Date.now()-thread.updated<idle*60000))return '/study.html';
      }
    }catch{}
    try{
      const course=JSON.parse(localStorage.getItem('studypilot-courses-v1')||'null');
      if(Number.isFinite(course?.last)&&Date.now()-course.last<7*86400000)return '/course.html';
    }catch{}
    return '/start.html';
  }
  function updateEntry(){
    const next=entryPath();
    for(const link of document.querySelectorAll('[data-try]'))link.href=next;
  }
  addEventListener('pageshow',updateEntry);
  addEventListener('storage',updateEntry);
  updateEntry();
}
