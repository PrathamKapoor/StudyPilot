(()=>{
// Pip fills nearly the entire favicon square for legibility at 16px.
const link=document.querySelector('link[rel="icon"]')||document.head.appendChild(document.createElement('link'));link.rel='icon';link.type='image/png';link.sizes='64x64';
const icon=document.createElement('canvas');icon.width=64;icon.height=64;const ctx=icon.getContext('2d');let phase=0;
function draw(){if(!ctx)return;const inactive=document.hidden;ctx.clearRect(0,0,64,64);ctx.fillStyle='#ff6900';ctx.beginPath();ctx.moveTo(9,1);ctx.lineTo(55,1);ctx.quadraticCurveTo(63,1,63,9);ctx.lineTo(63,63);ctx.lineTo(32,52);ctx.lineTo(1,63);ctx.lineTo(1,9);ctx.quadraticCurveTo(1,1,9,1);ctx.closePath();ctx.fill();const gaze=inactive?(phase++%2?4:-4):0;for(const x of [18,46]){ctx.fillStyle='#fff9ef';ctx.beginPath();ctx.arc(x,24,12,0,Math.PI*2);ctx.fill();ctx.lineWidth=3.5;ctx.strokeStyle='#21170f';ctx.stroke();ctx.fillStyle='#21170f';ctx.beginPath();ctx.arc(x+gaze,24,5,0,Math.PI*2);ctx.fill()}ctx.strokeStyle='#21170f';ctx.lineWidth=4;ctx.lineCap='round';ctx.beginPath();if(inactive){ctx.moveTo(26,44);ctx.lineTo(38,44)}else{ctx.arc(32,39,10,.18,Math.PI-.18)}ctx.stroke();link.href=icon.toDataURL('image/png');link.dataset.pipFace=inactive?'looking':'smiling'}
function updateVisibility(){
  if(document.hidden) draw();
  else {
    link.href='/assets/pip-icon.png';
    link.dataset.pipFace='smiling';
  }
}
document.addEventListener('visibilitychange',updateVisibility);
const timer=setInterval(()=>{if(document.hidden)draw()},1400);

window.addEventListener('studypilot:leave',()=>clearInterval(timer));
})();
