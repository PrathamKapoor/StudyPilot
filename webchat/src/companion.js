// A presentation-only companion. It tracks the active pane, never the user's text or files.
export function mountCompanion(customPanes=null){
 const panel=document.querySelector('#pip-companion'),drag=document.querySelector('#pip-drag'),follow=document.querySelector('#pip-follow'),min=document.querySelector('#pip-minimize');
 const panes=customPanes||{chat:'.chat-main',materials:'.chat-sidebar',preview:'.chat-inspector',history:'.conversation-shelf'};
 let active=Object.keys(panes)[0],pinned=false,compact=false,position={x:0,y:0},gesture=null,modal=null;
 const clamp=(x,y)=>({x:Math.max(8,Math.min(x,innerWidth-panel.offsetWidth-8)),y:Math.max(8,Math.min(y,innerHeight-panel.offsetHeight-8))});
 function place(x,y){position=clamp(x,y);panel.style.left=position.x+'px';panel.style.top=position.y+'px'}
 function anchor(){if(modal||pinned||!panel.isConnected)return;const region=document.querySelector(panes[active]);if(!region)return;const r=region.getBoundingClientRect();if(!r.width)return;
 const w=panel.offsetWidth,h=panel.offsetHeight;
 let x=r.right-w-14,y=r.top+74;
 if(active==='materials'){x=r.right+10;y=r.top+120;if(innerWidth<=760){x=r.right-w-10;y=r.top+80}}
 if(active==='preview'){x=r.left-w-14;y=r.top+85;if(innerWidth<=760){x=r.right-w-10;y=r.top+70}}
 // Avoid obscuring the narrower study pane or mobile composer.
 if(active==='chat'&&innerWidth<=760)y=r.top+58;
 if(customPanes&&innerWidth<=600)y=r.top+8;
 const evidence=document.querySelector('#evidence-box');
 if(active==='chat'&&evidence&&!evidence.hidden&&evidence.offsetHeight)y=evidence.getBoundingClientRect().bottom+8;
 // Score possible anchors against interactive elements, including controls appearing after a search.
 const targets=[...region.querySelectorAll('button,input,textarea,select,summary,a,.upload-label,h1,h2,h3,.course-metrics,#plan-change,.schedule-day')].filter(e=>e.getClientRects().length).map(e=>e.getBoundingClientRect());
 const candidates=[y,y+85,y-55,y+170,r.bottom-h-14,r.top+10].map(yy=>clamp(x,yy));
 const score=p=>targets.reduce((sum,t)=>sum+Math.max(0,Math.min(p.x+w,t.right)-Math.max(p.x,t.left))*Math.max(0,Math.min(p.y+h,t.bottom)-Math.max(p.y,t.top)),0);
 candidates.sort((a,b)=>score(a)-score(b));place(candidates[0].x,candidates[0].y)}
 function setPinned(value){pinned=value;panel.dataset.follow=value?'pinned':'following';follow.setAttribute('aria-pressed',String(!value));follow.title=value?'Resume following':'Pin Pip in place';if(!pinned)anchor()}
 drag.addEventListener('pointerdown',e=>{if(modal||e.button!==0)return;e.preventDefault();setPinned(true);gesture={x:e.clientX-position.x,y:e.clientY-position.y};drag.setPointerCapture(e.pointerId)});
 drag.addEventListener('pointermove',e=>{if(gesture)place(e.clientX-gesture.x,e.clientY-gesture.y)});
 for(const name of ['pointerup','pointercancel','lostpointercapture'])drag.addEventListener(name,()=>gesture=null);
 drag.addEventListener('keydown',e=>{const deltas={ArrowLeft:[-16,0],ArrowRight:[16,0],ArrowUp:[0,-16],ArrowDown:[0,16]};if(!deltas[e.key]||modal)return;e.preventDefault();setPinned(true);const [dx,dy]=deltas[e.key];place(position.x+dx,position.y+dy)});
 follow.onclick=()=>setPinned(!pinned);
 min.onclick=()=>{compact=!compact;panel.dataset.compact=String(compact);min.textContent=compact?'+':'−';min.setAttribute('aria-expanded',String(!compact));min.setAttribute('aria-label',compact?'Expand Pip':'Minimize Pip');min.title=compact?'Expand Pip':'Minimize Pip';if(pinned)place(position.x,position.y);else anchor()};
 function track(e){if(modal||pinned||panel.contains(e.target))return;for(const [key,selector] of Object.entries(panes)){if(e.target.closest?.(selector)&&active!==key){active=key;anchor();break}}}
 document.addEventListener('pointerdown',track);document.addEventListener('focusin',track);
 addEventListener('resize',()=>{if(modal)return;if(pinned)place(position.x,position.y);else anchor()});
 // Keep the same animated character visible within the native modal top layer.
 const dialogs=[...document.querySelectorAll('dialog')];
 const bar=document.querySelector('.topbar,.course-header');
 const dock=document.createElement('button'),viewer=document.createElement('dialog'),close=document.createElement('button');
 dock.className='pip-dock';dock.type='button';dock.setAttribute('aria-label','Expand Pip');
 close.textContent='Close Pip';viewer.append(close);document.body.append(viewer);
 bar.append(dock);
 const narrow=matchMedia('(max-width:1100px)');
 function arrange(){
  if(viewer.open)return;
  dock.hidden=!narrow.matches;
  if(narrow.matches){
   dock.append(panel);panel.inert=true;
  }else{document.body.append(panel);panel.inert=false;anchor()}
 }
 dock.onclick=()=>{viewer.append(panel);viewer.showModal();close.focus()};
 close.onclick=()=>viewer.close();viewer.onclose=arrange;narrow.addEventListener('change',arrange);arrange();
 const observer=new MutationObserver(()=>{const next=dialogs.find(d=>d.open);if(next===modal)return;modal=next||null;if(narrow.matches)return;if(modal){modal.append(panel);panel.dataset.modal='true';panel.style.removeProperty('left');panel.style.removeProperty('top')}else{document.body.append(panel);delete panel.dataset.modal;if(pinned)place(position.x,position.y);else anchor()}});
 for(const d of dialogs)observer.observe(d,{attributes:true,attributeFilter:['open']});
 new ResizeObserver(()=>{if(modal)return;if(pinned)place(position.x,position.y);else anchor()}).observe(panel);
 const evidenceBox=document.querySelector('#evidence-box');if(evidenceBox)new MutationObserver(()=>anchor()).observe(evidenceBox,{attributes:true,attributeFilter:['hidden'],childList:true,subtree:true});

 return {follow(next){active=next;anchor()}};
}
