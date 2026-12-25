import './favicon.js';
import './pip.js';
const menu=document.querySelector('#menu-toggle'),nav=document.querySelector('#site-nav');
function closeMenu(){nav.dataset.open='false';menu.setAttribute('aria-expanded','false');menu.setAttribute('aria-label','Open navigation')}
menu.onclick=()=>{if(nav.dataset.open==='true')closeMenu();else{nav.dataset.open='true';menu.setAttribute('aria-expanded','true');menu.setAttribute('aria-label','Close navigation')}};
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenu()});nav.addEventListener('click',e=>{if(e.target.closest('a'))closeMenu()});
const video=document.querySelector('#product-demo'),toggle=document.querySelector('#demo-toggle'),motion=matchMedia('(prefers-reduced-motion: reduce)');
let manual=false;
function label(){toggle.textContent=video.paused?'Play demo':'Pause demo';toggle.setAttribute('aria-label',video.paused?'Play product demonstration':'Pause product demonstration')}
video.addEventListener('play',label);video.addEventListener('pause',label);toggle.onclick=()=>{manual=true;if(video.paused)video.play().catch(label);else video.pause()};
const watcher=new IntersectionObserver(([entry])=>{if(!manual){if(entry.isIntersecting&&!motion.matches&&!document.hidden)video.play().catch(label);else video.pause()}},{threshold:.28});watcher.observe(video);
document.addEventListener('visibilitychange',()=>{if(document.hidden)video.pause()});motion.addEventListener('change',()=>{if(motion.matches)video.pause()});
document.querySelector('.watch-link').addEventListener('click',()=>{manual=true;video.play().catch(label)});label();
