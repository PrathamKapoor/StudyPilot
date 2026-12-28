'use strict';
const {app,BrowserWindow,ipcMain,dialog,shell,session,protocol,safeStorage}=require('electron');
const {spawn}=require('node:child_process');
const fs=require('node:fs/promises');
const path=require('node:path');
const {assertShareable}=require('./privacy.cjs');
const {Workspace,DOCUMENT}=require('./workspace.cjs');
const {bundled,validate,hash}=require('./catalog.cjs');
const {allocate}=require('../hosted/allocate.cjs');
const {registerStudent}=require('./student.cjs');
const workspace=new Workspace();
const test=process.env.STUDYPILOT_DESKTOP_TEST==='1';
const legacyMode=process.argv.includes('--legacy-workspace')||(test&&process.env.STUDYPILOT_TEST_LEGACY==='1');
const root=path.resolve(__dirname,'..'),entry='studypilot://app/desktop/'+(legacyMode?'index.html':'student.html');
// Python runs outside Electron and needs real filesystem paths.
const serviceRoot=root.endsWith('.asar')?path.join(root+'.unpacked','local-service'):root;
let buildInfo={version:app.getVersion()};
try{buildInfo={...buildInfo,...require('./build-info.json')}}catch{}
const welcome='studypilot://app/welcome.html';
protocol.registerSchemesAsPrivileged([{scheme:'studypilot',privileges:{standard:true,secure:true,supportFetchAPI:true}}]);
const catalogUrl='https://studypilot-engine.vercel.app/catalog.json';
const planUrl='https://studypilot-engine.vercel.app/api/plan';
let win,legacy,child,backend=null,starting=null,catalog=bundled,stopping=false;
app.enableSandbox();
if(!test&&!app.requestSingleInstanceLock())app.exit();
app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus()}});
function service(){
 if(backend)return Promise.resolve(backend);
 if(starting)return starting;
 starting=new Promise((resolve,reject)=>{
  let buffer='',done=false;
  const bundledPython=process.platform==='win32'?path.join(process.resourcesPath,'python','python.exe'):null;
  const command=process.env.STUDYPILOT_PYTHON||(bundledPython&&require('node:fs').existsSync(bundledPython)?bundledPython:process.platform==='win32'?'python':'python3');
  child=spawn(command,['-B',path.join(serviceRoot,'server.py'),'--port','0','--db',path.join(app.getPath('userData'),'learning.sqlite')],{cwd:serviceRoot,windowsHide:true,env:{...process.env,PYTHONUTF8:'1',PYTHONDONTWRITEBYTECODE:'1'},stdio:['ignore','pipe','pipe']});
  const timer=setTimeout(()=>finish(Error('Local learning service did not start. Install Python 3.10+ or configure STUDYPILOT_PYTHON.')),15000);
  function finish(error,value){if(done)return;done=true;clearTimeout(timer);if(error){child?.kill();reject(error)}else resolve(value)}
  child.on('error',()=>finish(Error('Python runtime is unavailable.')));
  const running=child;
  child.on('exit',()=>{if(child===running)backend=null;finish(Error('The local learning service stopped.'))});
  child.stderr.resume();
  child.stdout.on('data',chunk=>{
   if(done)return;
   buffer+=(chunk.toString('utf8'));
   const match=buffer.match(/Open (http:\/\/127\.0\.0\.1:\d+)\/#([\w-]+)/);
   if(match){backend={origin:match[1],token:match[2]};finish(null,backend)}
   if(buffer.length>4096&&!done)finish(Error('Unexpected service output.'));
  });
 });
 starting=starting.finally(()=>{starting=null});
 return starting;
}
async function api(route,data={}){
 const b=await service();
 const r=await fetch(b.origin+'/api/'+route,{method:'POST',headers:{Authorization:'Bearer '+b.token,'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(100000)});
 const body=await r.json();if(!r.ok)throw Error(body.error||'Local request failed.');return body;
}
function trusted(event){if(!win||event.sender!==win.webContents||event.senderFrame!==event.sender.mainFrame||event.senderFrame.url.split('#')[0]!==entry)throw Error('Untrusted renderer.')}
function handle(name,fn){ipcMain.handle('studypilot:'+name,async(event,...args)=>{trusted(event);try{return await fn(...args)}catch(error){throw Error(error.message||'Action failed.')}})}
async function localRead(relative,selected=workspace){
 const result=await selected.read(relative);
 if(DOCUMENT.has('.'+result.kind)){
  const snapshot=selected.snapshot();
  const parsed=await api('files/extract',{kind:result.kind,content:result.bytes.toString('base64'),confirm:true});
  selected.check(snapshot);
  if(parsed.error)throw Error(parsed.error);
  const text = parsed.sections.map(s => result.kind === 'xlsx' ? s.text : '[' + s.label + ']\n' + s.text).join('\n\n');
  return {path:result.path,kind:result.kind,hash:result.hash,text,truncated:parsed.truncated,editable:false}
 }
 return {path:result.path,kind:result.kind,hash:result.hash,text:result.text,editable:['md','txt'].includes(result.kind)&&!/(^|\/)agents\.md$/i.test(result.path)}
}
async function readMaterial(file){
 const selected=new Workspace();
 await selected.select(path.dirname(file));
 const name=path.basename(file);
 if(!/\.(txt|md|pdf|docx|csv|ics|xlsx)$/i.test(name))throw Error('Choose a supported local document.');
 const result=await localRead(name,selected);
 return {name,text:result.text.slice(0,16000),truncated:!!result.truncated||result.text.length>16000};
}
function register(){
 handle('choose',async()=>{const r=await dialog.showOpenDialog(win,{title:'Open student course folder',properties:['openDirectory']});if(r.canceled)return null;return workspace.select(r.filePaths[0])});
 handle('workspace',()=>workspace.root?{name:path.basename(workspace.root),path:workspace.root}:null);
 handle('forget',()=>{workspace.clear();return true});
 handle('list',()=>workspace.list());
 handle('read',localRead);
 handle('search',query=>workspace.search(query));
 handle('save',async data=>{
  if(!data||typeof data.path!=='string'||typeof data.text!=='string'||!('expectedHash'in data))throw Error('Invalid note.');
  const draft=await workspace.draft(data.path,data.text,data.expectedHash);
  const r=await dialog.showMessageBox(win,{type:'question',title:'Confirm local file change',message:(draft.previous===null?'Create ':'Replace ')+draft.relative+'?',detail:'This writes to the selected course folder. Review the exact text in the editor first.',buttons:['Cancel','Save note'],defaultId:0,cancelId:0});
  if(r.response!==1)return {cancelled:true};
  return workspace.commit(draft)
 });
 handle('open',async relative=>{
  const target=await workspace.openable(relative);
  const result=await shell.openPath(target);if(result)throw Error(result);return true
 });
 handle('reveal',async relative=>{const target=await workspace.openable(relative);shell.showItemInFolder(target);return true});
 handle('config',()=>api('guide/config'));
 handle('learning-progress',async()=>{
  const values=Object.values(await api('practice/evidence'));
  return values.reduce((a,r)=>({attempts:a.attempts+(r.attempts||0),independent:a.independent+(r.independent||0),correct:a.correct+(r.correct||0),due:a.due+Number(!!r.review_due)}),{attempts:0,independent:0,correct:0,due:0})
 });
 const historyPath=()=>path.join(app.getPath('userData'),'sessions.enc');
 async function encryptionReady(){
  if(process.platform==='linux'&&safeStorage.getSelectedStorageBackend()==='basic_text')return false;
  return safeStorage.isAsyncEncryptionAvailable();
 }
 async function sessions(){
  try{if(!await encryptionReady())return [];const raw=await fs.readFile(historyPath());const d=await safeStorage.decryptStringAsync(raw);const list=JSON.parse(d.result);return Array.isArray(list)?list.slice(0,50):[]}catch{return []}
 }
 handle('sessions',sessions);
 handle('session-save',async record=>{
  if(!record||typeof record.task!=='string'||record.task.length>600||typeof record.prompt!=='string'||record.prompt.length>2200||typeof record.answer!=='string'||record.answer.length>4096)throw Error('Invalid session.');
  if(!await encryptionReady())throw Error('Secure OS storage is unavailable. Keep this session open or save an approved course note instead.');
  const list=await sessions();list.unshift({task:record.task,prompt:record.prompt,answer:record.answer,date:Date.now()});
  const encrypted=await safeStorage.encryptStringAsync(JSON.stringify(list.slice(0,50)));await fs.writeFile(historyPath(),encrypted,{mode:0o600});return list.slice(0,50)
 });
 handle('session-clear',async()=>{
  const r=await dialog.showMessageBox(win,{type:'question',message:'Clear locally saved sessions?',buttons:['Cancel','Clear'],defaultId:0,cancelId:0});
  if(r.response===1)await fs.rm(historyPath(),{force:true});
  return sessions()
 });
 handle('agent',async data=>{
  if(!data||data.confirm!==true||typeof data.message!=='string'||data.message.length>2200||!['demo','cloud'].includes(data.source))throw Error('Review and approve the model request.');
  assertShareable(data.message);return api('desktop/agent',data)
 });
 handle('plan',async(data)=>{
  if(!data||data.confirm!==true)throw Error('Confirm the numeric plan request.');
  const input={minutes:data.minutes,ratings:data.ratings};const baseline=allocate(input);
  try{
   const response=await fetch(planUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),redirect:'error',signal:AbortSignal.timeout(10000)});
   if(!response.ok)throw Error('Hosted allocator unavailable.');
   const result=await response.json();
   if(JSON.stringify(result)!==JSON.stringify(baseline))throw Error('Unexpected allocation.');
   return {...result,source:'Hosted algorithm'};
  }catch{return {...baseline,source:'Local fallback'};}
 });
 handle('web',async(data)=>{if(!data||data.confirm!==true)return Promise.reject(Error('Confirm the search.'));assertShareable(data.query);return api('search',data)});
 handle('open-url',async value=>{
  let u;try{u=new URL(value)}catch{throw Error('Invalid link.')}
  if(u.protocol!=='https:'||u.username||u.password)throw Error('Only HTTPS links may open.');
  await shell.openExternal(u.href);return true
 });
 handle('catalog',()=>({catalog,hash:hash(catalog),source:catalog===bundled?'Bundled snapshot':'Approved hosted catalog'}));
 handle('catalog-update',async()=>{
  const response=await fetch(catalogUrl,{redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error('Hosted catalog is unavailable.');
  const reader=response.body.getReader();const chunks=[];let size=0;
  try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>18000)throw Error('Catalog too large.');chunks.push(Buffer.from(part.value))}}finally{await reader.cancel().catch(()=>{})}
  const raw=Buffer.concat(chunks).toString('utf8');
  const next=validate(JSON.parse(raw));
  const currentHash=hash(catalog),nextHash=hash(next);
  if(nextHash===currentHash)return {catalog,hash:currentHash,source:'Hosted catalog verified unchanged'};
  const r=await dialog.showMessageBox(win,{type:'question',title:'Review hosted skills',message:'Install declarative catalog v'+next.version+'?',detail:'SHA-256 '+nextHash+'\n\n'+next.instructions+'\n\n'+next.skills.map(s=>s.label+': '+s.prompt).join('\n'),buttons:['Keep current','Install catalog'],defaultId:0,cancelId:0});
  if(r.response!==1)return {catalog,hash:currentHash,source:'Kept current catalog'};
  catalog=next;await fs.writeFile(path.join(app.getPath('userData'),'catalog.json'),JSON.stringify(catalog),{mode:0o600});
  return {catalog,hash:nextHash,source:'Approved hosted catalog'}
 });
 handle('learning',async()=>{
  const b=await service();if(legacy&&!legacy.isDestroyed()){legacy.focus();return true}
  legacy=new BrowserWindow({parent:win,width:1160,height:820,title:'StudyPilot learning workspace',webPreferences:{contextIsolation:true,sandbox:true,nodeIntegration:false}});
  legacy.webContents.setWindowOpenHandler(({url})=>{try{if(new URL(url).protocol==='https:')shell.openExternal(url)}catch{}return {action:'deny'}});
  legacy.webContents.on('will-navigate',(event,url)=>{if(!url.startsWith(b.origin+'/'))event.preventDefault()});
  await legacy.loadURL(b.origin+'/#'+b.token);return true
 });
}
async function launch(){
 const userData=app.getPath('userData');
 await fs.mkdir(userData,{recursive:true});
 const welcomeMarker=path.join(userData,'welcome-opened');
 const hasWelcomed=await fs.access(welcomeMarker).then(()=>true,()=>false);
 const profileFolders=await fs.readdir(path.join(userData,'student-profiles'),{withFileTypes:true}).catch(()=>[]);
 const hasProfiles=profileFolders.some(folder=>folder.isDirectory()&&/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/.test(folder.name));
 const hasLanding=await fs.access(path.join(__dirname,'intro/index.html')).then(()=>true,()=>false);
 const showLanding=!legacyMode&&hasLanding&&!hasWelcomed&&!hasProfiles&&(!test||process.env.STUDYPILOT_TEST_LANDING==='1');
 const assets=new Map([
  ['/desktop/index.html',['desktop/index.html','text/html; charset=utf-8']],
  ['/desktop/style.css',['desktop/style.css','text/css; charset=utf-8']],
  ['/desktop/renderer.js',['desktop/renderer.js','text/javascript; charset=utf-8']],
  ['/desktop/student.html',['desktop/student.html','text/html; charset=utf-8']],
  ['/desktop/student.css',['desktop/student.css','text/css; charset=utf-8']],
  ['/desktop/student-theme.css',['desktop/student-theme.css','text/css; charset=utf-8']],
  ['/desktop/student-shell.bundle.css',['desktop/student-shell.bundle.css','text/css; charset=utf-8']],
  ['/desktop/student-shell.bundle.js',['desktop/student-shell.bundle.js','text/javascript; charset=utf-8']],
  ['/desktop/studypilot.svg',['desktop/studypilot.svg','image/svg+xml']],
  ['/desktop/geist-sans.woff2',['desktop/geist-sans.woff2','font/woff2']],
  ['/desktop/geist-mono.woff2',['desktop/geist-mono.woff2','font/woff2']],
  ['/desktop/student-ui.js',['desktop/student-ui.js','text/javascript; charset=utf-8']],
  ['/desktop/assessment.js',['webchat/src/assessment.js','text/javascript; charset=utf-8']],
  ['/desktop/mascot.bundle.js',['desktop/mascot.bundle.js','text/javascript; charset=utf-8']],
  ['/desktop/dialogue.bundle.js',['desktop/dialogue.bundle.js','text/javascript; charset=utf-8']],
  ['/web/Inter.woff2',[root.endsWith('.asar')?'local-service/web/Inter.woff2':'web/Inter.woff2','font/woff2']],
  ['/welcome.html',['desktop/intro/index.html','text/html; charset=utf-8']],
  ['/public-landing.css',['desktop/intro/public-landing.css','text/css; charset=utf-8']],
  ['/landing.css',['desktop/intro/landing.css','text/css; charset=utf-8']],
  ['/dist/landing.css',['desktop/intro/dist/landing.css','text/css; charset=utf-8']],
  ['/dist/landing.js',['desktop/intro/dist/landing.js','text/javascript; charset=utf-8']],
  ['/assets/geist-sans.woff2',['desktop/intro/assets/geist-sans.woff2','font/woff2']],
  ['/assets/geist-mono.woff2',['desktop/intro/assets/geist-mono.woff2','font/woff2']],
  ['/assets/fonts/archivo-latin-500-normal.woff2',['desktop/intro/assets/fonts/archivo-latin-500-normal.woff2','font/woff2']],
  ['/assets/fonts/archivo-latin-600-normal.woff2',['desktop/intro/assets/fonts/archivo-latin-600-normal.woff2','font/woff2']],
  ['/assets/fonts/archivo-latin-700-normal.woff2',['desktop/intro/assets/fonts/archivo-latin-700-normal.woff2','font/woff2']],
  ['/assets/pip-icon.png',['desktop/intro/assets/pip-icon.png','image/png']],
  ['/assets/studypilot.svg',['desktop/intro/assets/studypilot.svg','image/svg+xml']],
  ['/assets/demo-poster.jpg',['desktop/intro/assets/demo-poster.jpg','image/jpeg']],
  ['/assets/studypilot-demo.mp4',['desktop/intro/assets/studypilot-demo.mp4','video/mp4']],
 ]);
 protocol.handle('studypilot',async request=>{
  const u=new URL(request.url),asset=assets.get(u.pathname);
  if(u.hostname!=='app'||u.search||!asset||request.method!=='GET')return new Response('Not found',{status:404});
  const body=await fs.readFile(path.join(root,asset[0]));
  const headers={'Content-Type':asset[1],'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-src 'none'"};
  if(asset[1]==='video/mp4'){
   headers['Accept-Ranges']='bytes';
   const range=request.headers.get('range');
   if(range){
    const match=/^bytes=(\d+)-(\d*)$/.exec(range);
    const start=match?Number(match[1]):body.length;
    const end=match?.[2]?Math.min(Number(match[2]),body.length-1):body.length-1;
    if(start>=body.length||end<start)return new Response(null,{status:416,headers:{...headers,'Content-Range':`bytes */${body.length}`}});
    return new Response(body.subarray(start,end+1),{status:206,headers:{...headers,'Content-Range':`bytes ${start}-${end}/${body.length}`,'Content-Length':end-start+1}});
   }
   headers['Content-Length']=body.length;
  }
  return new Response(body,{headers});
 });
 session.defaultSession.webRequest.onBeforeRequest((details,cb)=>{
  let ok=false;try{const u=new URL(details.url);ok=u.protocol==='studypilot:'&&u.hostname==='app'||!!backend&&u.origin===backend.origin}catch{}
  cb({cancel:!ok})
 });
 try{catalog=validate(JSON.parse(await fs.readFile(path.join(app.getPath('userData'),'catalog.json'),'utf8')))}catch{}
 session.defaultSession.setPermissionRequestHandler((_wc,_permission,cb)=>cb(false));
 session.defaultSession.setPermissionCheckHandler(()=>false);
 const titleBar = !legacyMode && process.platform === 'win32' ? {
  titleBarStyle:'hidden', titleBarOverlay:{color:'#000000',symbolColor:'#f5f5f5',height:48}
 } : {};
 win=new BrowserWindow({width:1440,height:930,minWidth:760,minHeight:580,title:'StudyPilot',backgroundColor:legacyMode?'#f6f3ed':'#0a0a0b',icon:path.join(__dirname,'studypilot.png'),...titleBar,webPreferences:{preload:path.join(__dirname,legacyMode?'preload.cjs':'student-preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true,devTools:legacyMode||test}});
 if(!legacyMode){
  const updateAmbientMotion=()=>{
   if(!win.isDestroyed()&&win.webContents.getURL().split('#')[0]===entry){
    win.webContents.send('studypilot:ambient-motion',win.isVisible()&&!win.isMinimized()&&win.isFocused());
   }
  };
  for(const event of ['minimize','restore','show','hide','focus','blur'])win.on(event,updateAmbientMotion);
  win.webContents.on('did-finish-load',updateAmbientMotion);
 }
 if(!legacyMode&&process.platform!=='darwin')win.removeMenu();
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 win.webContents.on('will-navigate',(event,url)=>{
  const target=url.split('#')[0];
  if(target!==entry&&!(showLanding&&target===welcome)){event.preventDefault();return;}
  if(showLanding&&target===entry)void fs.writeFile(welcomeMarker,'').catch(()=>{});
 });
 if(legacyMode)register();else registerStudent({handle,app,win,dialog,shell,readMaterial,buildInfo,
  searchWeb:query=>api('search',{query,confirm:true,provider:'web'})});
 // Testing uses a synthetic directory supplied explicitly by the test harness.
 if(legacyMode&&test&&process.env.STUDYPILOT_TEST_WORKSPACE)await workspace.select(process.env.STUDYPILOT_TEST_WORKSPACE);
 await win.loadURL(showLanding?welcome:entry);
 if(test&&process.env.STUDYPILOT_TEST_EXIT==='1')setTimeout(()=>app.quit(),3000);
}
app.whenReady().then(launch).catch(error=>{dialog.showErrorBox('StudyPilot',error.message);app.quit()});
app.on('window-all-closed',()=>app.quit());
app.on('before-quit',()=>{if(!stopping){stopping=true;child?.kill()}});
