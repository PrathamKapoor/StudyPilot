import './pip.js';

const pipSlot = document.querySelector('.hero-pip-slot');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let scrollDistance;
let baseHeight;
let renderHeight;
let animationFrame = 0;

function positionPip() {
  animationFrame = 0;
  const progress = Math.min(1, Math.max(0, scrollY / scrollDistance));
  const eased = progress * progress * (3 - 2 * progress);
  const height = renderHeight + (baseHeight - renderHeight) * eased;
  pipSlot.style.setProperty('--pip-height', `${height}px`);
  pipSlot.style.setProperty('--pip-scale', height / renderHeight);
}

function sizePip() {
  const style = getComputedStyle(pipSlot);
  scrollDistance = parseFloat(style.getPropertyValue('--pip-scroll-distance'));
  baseHeight = parseFloat(style.getPropertyValue('--pip-base-height'));
  const baseWidth = parseFloat(style.getPropertyValue('--pip-base-width'));
  renderHeight = reducedMotion.matches
    ? baseHeight
    : Math.max(baseHeight, Math.min(innerHeight * 0.26, pipSlot.clientWidth * 0.6));
  pipSlot.style.setProperty('--pip-render-height', `${renderHeight}px`);
  pipSlot.style.setProperty('--pip-render-width', `${renderHeight * baseWidth / baseHeight}px`);
  pipSlot.style.setProperty('--pip-fallback-text', `${renderHeight * 35 / baseHeight}px`);
  if (animationFrame) cancelAnimationFrame(animationFrame);
  positionPip();
}

addEventListener('scroll', () => {
  if (!reducedMotion.matches && !animationFrame) {
    animationFrame = requestAnimationFrame(positionPip);
  }
}, {passive: true});
addEventListener('resize', sizePip);
addEventListener('pageshow', sizePip);
reducedMotion.addEventListener('change', sizePip);
sizePip();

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
