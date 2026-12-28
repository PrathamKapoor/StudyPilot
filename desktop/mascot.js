import * as THREE from 'three';
const canvas=document.getElementById('pip-canvas'),container=document.getElementById('pip-scene'),fallback=document.getElementById('pip-fallback');
function start(){
 const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));renderer.setClearColor(0x000000,0);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.3;
 const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(35,1,.1,100);cam.position.set(0,.05,8.9);cam.lookAt(0,0,0);
 scene.add(new THREE.HemisphereLight(0xffebd0,0x463d32,3.0));
 const key=new THREE.DirectionalLight(0xffe3c5,3.3);key.position.set(-3,5,6);scene.add(key);
 const rim=new THREE.DirectionalLight(0xff812b,3);rim.position.set(4,2,-4);scene.add(rim);
 const fill=new THREE.DirectionalLight(0xbad4f2,1.2);fill.position.set(4,-2,5);scene.add(fill);
 const orange=new THREE.MeshStandardMaterial({color:0xfc8019,roughness:.29,metalness:.12});
 const edge=new THREE.MeshStandardMaterial({color:0xc85309,roughness:.35,metalness:.15});
 const white=new THREE.MeshStandardMaterial({color:0xfff5de,roughness:.26});
 const ink=new THREE.MeshStandardMaterial({color:0x25221c,roughness:.43});
 const light=new THREE.MeshStandardMaterial({color:0xffe9b0,emissive:0xffb957,emissiveIntensity:.4,roughness:.25});
 const group=new THREE.Group();scene.add(group);
 const body=new THREE.Shape();body.moveTo(-.78,.98);body.quadraticCurveTo(-.78,1.22,-.54,1.22);body.lineTo(.54,1.22);body.quadraticCurveTo(.78,1.22,.78,.98);body.lineTo(.78,-1.18);body.lineTo(0,-.81);body.lineTo(-.78,-1.18);body.closePath();
 const geometry=new THREE.ExtrudeGeometry(body,{depth:.25,bevelEnabled:true,bevelSize:.095,bevelThickness:.10,bevelSegments:4,steps:1});
 geometry.translate(0,0,-.125);const mesh=new THREE.Mesh(geometry,[orange,edge]);group.add(mesh);
 const sphere=(material,x,y,z,sx,sy,sz,parent=group)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(1,24,18),material);m.position.set(x,y,z);m.scale.set(sx,sy,sz);parent.add(m);return m};
 const eyes=[],pupils=[],brows=[],roundFrames=[],squareFrames=[],sunLenses=[];for(const x of [-.32,.32]){
  const e=new THREE.Group();e.position.set(x,.45,.22);group.add(e);eyes.push(e);
  sphere(white,0,0,.065,.265,.265,.115,e);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.265,.028,12,40),ink);ring.position.z=.125;e.add(ring);roundFrames.push(ring);
  const square=new THREE.Group();square.position.z=.13;e.add(square);squareFrames.push(square);
  tube([[-.23,-.23,0],[-.23,.23,0],[.23,.23,0],[.23,-.23,0],[-.23,-.23,0]],ink,.025,square);
  const shades=sphere(new THREE.MeshStandardMaterial({color:0x33363b,roughness:.13,metalness:.45}),0,0,.20,.25,.21,.025,e);sunLenses.push(shades);
  square.visible=false;shades.visible=false;
  const pupil=new THREE.Group();pupil.position.set(.025,-.01,.165);e.add(pupil);pupils.push(pupil);
  sphere(ink,0,0,0,.083,.11,.04,pupil);
  sphere(light,-.021,.05,.031,.025,.025,.014,pupil);
  const brow=new THREE.Group();brow.position.set(x,.83,.29);group.add(brow);brows.push(brow);
  tube([[-.13,-.015,0],[0,.035,0],[.13,-.015,0]],ink,.025,brow);
 }
 function tube(points,material,radius=.035,parent=group){
  const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
  const m=new THREE.Mesh(new THREE.TubeGeometry(curve,24,radius,8,false),material);parent.add(m);return m;
 }
 const bridge=tube([[-.05,.45,.35],[0,.47,.36],[.05,.45,.35]],ink,.025);
 const smile=tube([[-.18,-.095,.27],[-.095,-.18,.30],[.01,-.20,.31],[.12,-.16,.30],[.2,-.08,.27]],ink,.032);
 const worried=tube([[-.16,-.19,.27],[-.08,-.12,.30],[0,-.10,.31],[.08,-.12,.30],[.16,-.19,.27]],ink,.028);
 const surprised=new THREE.Mesh(new THREE.TorusGeometry(.075,.025,10,30),ink);surprised.position.set(0,-.14,.3);surprised.scale.y=1.2;group.add(surprised);
 const arms=[];for(const side of [-1,1]){
  const arm=new THREE.Group();arm.position.set(side*.73,.05,0);group.add(arm);arms.push(arm);
  tube([[0,0,0],[side*.26,-.17,.04],[side*.32,-.39,.09]],edge,.075,arm);
  sphere(orange,side*.33,-.39,.09,.13,.16,.14,arm);
 }
 const book=new THREE.Group();book.position.set(.46,-.52,.52);book.rotation.set(-.25,-.12,.14);group.add(book);
 const pageMaterial=new THREE.MeshStandardMaterial({color:0xfff2c8,roughness:.75});
 const coverMaterial=new THREE.MeshStandardMaterial({color:0x244b3e,roughness:.5});
 const cover=new THREE.Mesh(new THREE.BoxGeometry(.53,.44,.08),coverMaterial);book.add(cover);
 const pageMesh=new THREE.Mesh(new THREE.BoxGeometry(.48,.39,.065),pageMaterial);pageMesh.position.z=.046;book.add(pageMesh);
 for(let i=0;i<3;i++){const line=new THREE.Mesh(new THREE.BoxGeometry(.31,.015,.01),ink);line.position.set(0,.1-i*.08,.085);book.add(line)}
 book.visible=false;worried.visible=false;surprised.visible=false;
 // Original stick-like limbs with shoe soles and pivot joints.
 const legs=[];for(const side of [-1,1]){
  const leg=new THREE.Group();leg.position.set(side*.38,-.88,.015);group.add(leg);legs.push(leg);
  tube([[0,0,0],[side*.06,-.24,.01],[side*.03,-.53,.03]],ink,.057,leg);
  sphere(ink,side*.03,-.53,.03,.085,.085,.085,leg);
  sphere(orange,side*.065,-.58,.105,.155,.095,.225,leg);
  sphere(ink,side*.065,-.64,.105,.15,.035,.22,leg);
 }
 const hats={};
 const capMat=new THREE.MeshStandardMaterial({color:0x254e75,roughness:.42});
 const cap=new THREE.Group();cap.position.set(0,1.29,.03);group.add(cap);hats.cap=cap;
 const crown=new THREE.Mesh(new THREE.SphereGeometry(.61,28,18,0,Math.PI*2,0,Math.PI/2),capMat);crown.scale.set(1,.64,.83);cap.add(crown);
 const brim=new THREE.Mesh(new THREE.SphereGeometry(1,28,16),capMat);brim.scale.set(.53,.058,.39);brim.position.set(0,.02,.38);cap.add(brim);
 sphere(orange,0,.12,.49,.085,.085,.018,cap);
 const grad=new THREE.Group();grad.position.set(0,1.27,.03);group.add(grad);hats.grad=grad;
 const base=new THREE.Mesh(new THREE.CylinderGeometry(.43,.46,.24,24),ink);base.position.y=.10;grad.add(base);
 const board=new THREE.Mesh(new THREE.BoxGeometry(1.27,.085,1.05),ink);board.position.y=.26;board.rotation.y=.48;grad.add(board);
 tube([[.5,.28,.27],[.64,.22,.40],[.67,-.12,.42]],light,.023,grad);sphere(light,.67,-.16,.42,.05,.10,.05,grad);
 const beanie=new THREE.Group();beanie.position.set(0,1.24,.03);group.add(beanie);hats.beanie=beanie;
 const knit=new THREE.MeshStandardMaterial({color:0x7b3656,roughness:.85});
 const knitCrown=new THREE.Mesh(new THREE.SphereGeometry(.59,28,18,0,Math.PI*2,0,Math.PI/2),knit);knitCrown.scale.set(1,.86,.8);beanie.add(knitCrown);
 const band=new THREE.Mesh(new THREE.TorusGeometry(.53,.09,12,40),knit);band.rotation.x=Math.PI/2;band.scale.y=.8;beanie.add(band);sphere(light,0,.54,0,.115,.115,.115,beanie);
 Object.values(hats).forEach(h=>h.visible=false);

 // Raised paper tab and subtle highlight on the top edge.
 tube([[-.53,1.08,.22],[0,1.09,.24],[.52,1.08,.22]],light,.017);
 const floor=new THREE.Group();floor.position.y=-1.8;scene.add(floor);
 const mat=new THREE.MeshBasicMaterial({color:0xff8a36,transparent:true,opacity:.32});
 for(const radius of [1.05,1.28]){const ring=new THREE.Mesh(new THREE.TorusGeometry(radius,.012,8,96),mat);ring.rotation.x=Math.PI/2;floor.add(ring)}
 const glow=new THREE.Mesh(new THREE.CircleGeometry(.85,64),new THREE.MeshBasicMaterial({color:0x8c3d16,transparent:true,opacity:.11}));glow.rotation.x=-Math.PI/2;floor.add(glow);
 const pointerArea=document.getElementById('reader')||container;
 let pointer=0,pointerY=0,visible=false,contextLost=false;
 let interactionUntil=0,lastFrame=0;
 pointerArea.addEventListener('pointermove',event=>{
  if(!visible||document.hidden||document.body.dataset.ambientMotion==='paused')return;
  const box=pointerArea.getBoundingClientRect();
  if(!box.width||!box.height)return;
  pointer=Math.max(-.5,Math.min(.5,(event.clientX-box.left)/box.width-.5));
  pointerY=Math.max(-.5,Math.min(.5,(event.clientY-box.top)/box.height-.5));
  interactionUntil=performance.now()+450;
 },{passive:true});
 pointerArea.addEventListener('pointerleave',()=>{pointer=0;pointerY=0});
 function resize(){const w=container.clientWidth,h=container.clientHeight;if(w&&h){renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();if(!document.hidden&&document.body.dataset.ambientMotion!=='paused')renderer.render(scene,cam)}}
 new ResizeObserver(resize).observe(container);resize();
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 function render(t){
  const mode=document.body.dataset.pip||'idle',motion=!reduced.matches&&document.body.dataset.motion!=='off',seconds=t/1000;
  const thinking=mode==='thinking',reading=mode==='reading',happy=mode==='happy',concerned=mode==='concerned',listening=mode==='listening';
  // Pose transitions use interpolation; the bookmark emotes through mouth, brows, hands and gaze.
  const elapsed=lastFrame?Math.max(1,Math.min(100,t-lastFrame)):16;
  const blend=motion?1-Math.pow(.88,elapsed/16):1;
  lastFrame=t;
  const lerp=(object,key,target)=>object[key]+=(target-object[key])*blend;
  const bounce=happy?Math.abs(Math.sin(seconds*5))*.22:Math.sin(seconds)*(thinking?.13:.08);
  lerp(group.position,'y',motion?bounce:0);
  lerp(group.rotation,'y',motion?-.22+Math.sin(seconds*1.2)*.13+pointer*.45:-.18);
  lerp(group.rotation,'x',reading?.14:listening?-.1:motion?pointerY*.12:0);
  lerp(group.rotation,'z',concerned?-.14:thinking?.1:motion?Math.sin(seconds*1.7)*.045:0);
  const wave=motion&&mode==='idle'&&seconds%10<2;
  lerp(arms[0].rotation,'z',happy?-1.9:reading?-.52:concerned?-.15:wave?-1.72+Math.sin(seconds*9)*.35:0);
  lerp(arms[1].rotation,'z',happy?1.9:thinking?1.18+Math.sin(seconds*2)*.1:reading?.72:listening?.45:0);
  lerp(arms[1].rotation,'x',thinking?-.3:reading?-.2:0);
  book.visible=reading;smile.visible=!concerned&&!thinking;worried.visible=concerned;surprised.visible=thinking;
  const blink=motion&&t%4800>4650?Math.max(.08,Math.abs((t%4800-4725)/75)):1;
  eyes.forEach(e=>lerp(e.scale,'y',blink*(happy?.83:concerned?.90:1)));
  pupils.forEach(p=>{lerp(p.position,'x',thinking?.075:reading?.035:pointer*.07);lerp(p.position,'y',reading?-.09:thinking?.055:-pointerY*.06)});
  brows.forEach((b,i)=>{lerp(b.position,'y',listening?.89:concerned?.85:.83);lerp(b.rotation,'z',concerned?(i===0?-.27:.27):thinking?(i===0?.13:-.1):0)});
  floor.rotation.y=motion?t/6000:0;
  legs.forEach((leg,i)=>lerp(leg.rotation,'z',happy?(i?-.24:.24):motion?Math.sin(seconds*2+i*Math.PI)*.075:0));
  legs.forEach((leg,i)=>lerp(leg.rotation,'x',happy&&motion?Math.sin(seconds*6+i*Math.PI)*.16:0));
  const hat=container.dataset.hat||'none',glasses=container.dataset.glasses||'round';
  Object.entries(hats).forEach(([k,v])=>v.visible=k===hat);
  roundFrames.forEach(r=>r.visible=glasses==='round');squareFrames.forEach(r=>r.visible=glasses==='square');sunLenses.forEach(r=>r.visible=glasses==='sun');bridge.visible=glasses!=='none';
  canvas.dataset.emotion=mode;canvas.dataset.hat=hat;canvas.dataset.glasses=glasses;
  renderer.render(scene,cam);canvas.dataset.rendered='true';fallback.hidden=true;
 }
 function tick(t){
  const mode=document.body.dataset.pip;
  const expressive=t<interactionUntil||['thinking','happy','concerned','listening'].includes(mode);
  if(t-lastFrame>=(expressive?30:62))render(t);
 }
 function playback(){
  const active=!contextLost&&visible&&!document.hidden;
  const foreground=active&&document.body.dataset.ambientMotion!=='paused';
  lastFrame=0;
  if(foreground)render(performance.now());
  renderer.setAnimationLoop(foreground&&!reduced.matches&&document.body.dataset.motion!=='off'?tick:null);
 }
 new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;playback()}).observe(container);
 new MutationObserver(playback).observe(container,{attributes:true,attributeFilter:['data-hat','data-glasses']});
 new MutationObserver(playback).observe(document.body,{attributes:true,attributeFilter:['data-pip','data-motion','data-ambient-motion']});
 document.addEventListener('visibilitychange',playback);
 reduced.addEventListener('change',playback);
 canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault();contextLost=true;renderer.setAnimationLoop(null);canvas.hidden=true;fallback.hidden=false;
 });
 canvas.addEventListener('webglcontextrestored',()=>{
  contextLost=false;canvas.hidden=false;resize();playback();
 });
}
// The student layout contains a hidden scene while the learner unlocks a profile.
// Wait to allocate WebGL resources until Pip can actually be seen.
const firstView=new IntersectionObserver(([entry])=>{
 if(!entry.isIntersecting)return;
 firstView.disconnect();
 try{start()}catch{canvas.hidden=true;fallback.hidden=false;console.warn('3D preview unavailable; using static Pip.')}
});
firstView.observe(container);
