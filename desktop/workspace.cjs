'use strict';
const fs=require('node:fs/promises');
const F=require('node:fs').constants;
const path=require('node:path');
const crypto=require('node:crypto');
const TEXT=new Set(['.txt','.md','.csv','.ics','.json','.py','.js','.ts','.html','.css','.java','.c','.cpp','.sql','.log','.xml','.tex','.rst','.yml','.yaml']);
const DOCUMENT=new Set(['.pdf','.docx','.xlsx']);
const OPENABLE=new Set(['.txt','.md','.csv','.pdf','.docx']);
const DENY=/^(?:\.env|credentials?|secrets?|tokens?|passwords?|id_(?:rsa|ed25519)|node_modules|__pycache__|private|dist|build)(?:$|[._-])/i;
const MAX=1024*1024;
const sameIdentity=(a,b)=>a.dev===b.dev&&a.ino===b.ino;
async function rootIdentity(root){const stat=await fs.lstat(root);if(!stat.isDirectory()||stat.isSymbolicLink()||await fs.realpath(root)!==root)throw Error('Course folder changed. Reopen it.');return stat;}

function digest(data){return crypto.createHash('sha256').update(data).digest('hex')}
function parts(rel){
 if(typeof rel!=='string'||!rel||rel.length>512||rel.includes('\\')||rel.includes('\0')||path.isAbsolute(rel)||rel.includes(':'))throw Error('Choose a relative workspace path.');
 const p=rel.split('/');
 if(p.some(x=>!x||x==='.'||x==='..'||x.startsWith('.')||DENY.test(x)||/[<>:"|?*\x00-\x1f]/.test(x)||/[. ]$/.test(x)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(x)))throw Error('This path is blocked.');
 return p;
}
function ext(rel){return path.extname(rel).toLowerCase()}
function supported(rel){return TEXT.has(ext(rel))||DOCUMENT.has(ext(rel))}
function inside(root,target){const r=path.relative(root,target);return r!==''&&!r.startsWith('..'+path.sep)&&r!=='..'&&!path.isAbsolute(r)}
async function scoped(root,relative,{missing=false}={}){
 const p=parts(relative);
 let current=root;
 for(let i=0;i<p.length;i++){
  current=path.join(current,p[i]);
  let stat;
  try{stat=await fs.lstat(current)}catch(e){if(e.code==='ENOENT'&&missing&&i===p.length-1)return current;throw e}
  if(stat.isSymbolicLink())throw Error('Links are outside the workspace permission model.');
  const actual=await fs.realpath(current);
  if(!inside(root,actual))throw Error('Path escaped the workspace.');
  if(i<p.length-1&&!stat.isDirectory())throw Error('The parent is not a directory.');
 }
 return current;
}
class Workspace{
 constructor(){this.root=null;this.identity=null;this.revision=0}
 async select(directory){
  const root=await fs.realpath(directory);if(!(await fs.stat(root)).isDirectory())throw Error('Choose a folder.');
  if(root===path.parse(root).root)throw Error('Choose a course folder, not a whole drive.');
  this.identity=await rootIdentity(root);this.root=root;this.revision++;return {name:path.basename(root),path:root};
 }
 clear(){this.root=null;this.identity=null;this.revision++}
 snapshot(){if(!this.root)throw Error('Open a course folder first.');return {root:this.root,identity:this.identity,revision:this.revision}}
 check(s){if(s.revision!==this.revision||s.root!==this.root)throw Error('Workspace changed. Try again.')}
 async validate(s){this.check(s);if(!sameIdentity(s.identity,await rootIdentity(s.root)))throw Error('Course folder changed. Reopen it.');this.check(s)}
 async list(limit=500){
  const s=this.snapshot(),out=[];await this.validate(s);let scanned=0,truncated=false;
  async function walk(dir,rel='',depth=0){
   if(depth>12){truncated=true;return}
   if(rel){try{await scoped(s.root,rel)}catch{return}}
   let entries;try{entries=await fs.readdir(dir,{withFileTypes:true})}catch{return}
   entries.sort((a,b)=>a.name.localeCompare(b.name));
   for(const entry of entries){
    if(++scanned>5000||out.length>=limit){truncated=true;return}
    const r=rel?rel+'/'+entry.name:entry.name;
    try{parts(r)}catch{continue}
    if(entry.isSymbolicLink())continue;
    if(entry.isDirectory()){await walk(path.join(dir,entry.name),r,depth+1);if(scanned>5000||out.length>=limit)return}
    else if(entry.isFile()&&supported(r)){
     const st=await fs.lstat(path.join(dir,entry.name));if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1)continue;
     out.push({path:r,size:st.size,kind:ext(r).slice(1),readable:st.size<=MAX})
    }
   }
  }
  await walk(s.root);await this.validate(s);return {files:out,truncated}
 }
 async read(relative){
  const s=this.snapshot();await this.validate(s);if(!supported(relative))throw Error('Unsupported file type.');
  const target=await scoped(s.root,relative);const stat=await fs.lstat(target);
  if(!stat.isFile()||stat.nlink!==1||stat.size>MAX)throw Error('File must be regular and at most 1 MB.');
  const h=await fs.open(target,F.O_RDONLY|(F.O_NOFOLLOW||0));
  let bytes;try{const st=await h.stat();if(!st.isFile()||st.nlink!==1||!sameIdentity(stat,st)||st.size>MAX)throw Error('File changed or is too large.');const buf=Buffer.alloc(MAX+1);const result=await h.read(buf,0,buf.length,0);if(result.bytesRead>MAX)throw Error('File too large.');bytes=buf.subarray(0,result.bytesRead)}finally{await h.close()}
  await this.validate(s);return {path:relative,kind:ext(relative).slice(1),hash:digest(bytes),bytes,text:TEXT.has(ext(relative))?bytes.toString('utf8'):null}
 }
 async search(query){
  if(typeof query!=='string'||query.trim().length<1||query.length>200)throw Error('Enter a search of at most 200 characters.');
  const s=this.snapshot(),terms=[...new Set(query.toLowerCase().match(/[\p{L}\p{N}_]+/gu)||[])].slice(0,16);
  if(!terms.length)return {hits:[],scanned:0,limited:false};
  const {files,truncated}=await this.list();let scanned=0,bytes=0,limited=truncated;const hits=[];
  for(const f of files){
   if(!TEXT.has(ext(f.path))||!f.readable)continue;
   if(bytes+f.size>8*MAX||scanned>=200){limited=true;break}
   let data;try{data=await this.read(f.path)}catch{continue}
   bytes+=data.bytes.length;scanned++;
   const lines=data.text.split(/\r?\n/);
   for(let i=0;i<lines.length;i++){
    const words=new Set((lines[i].toLowerCase().match(/[\p{L}\p{N}_]+/gu)||[]));
    const score=terms.filter(t=>words.has(t)).length;
    if(score){hits.push({path:f.path,line:i+1,excerpt:lines[i].slice(0,400),score});if(hits.length>1000){hits.sort((a,b)=>b.score-a.score);hits.length=50}}
   }
  }
  this.check(s);hits.sort((a,b)=>b.score-a.score||a.path.localeCompare(b.path)||a.line-b.line);
  return {hits:hits.slice(0,12),scanned,limited};
 }
 async draft(relative,text,expectedHash=null){
  const s=this.snapshot();await this.validate(s);
  if(!['.md','.txt'].includes(ext(relative))||/(^|\/)agents\.md$/i.test(relative))throw Error('Only course Markdown and text notes can be written.');
  if(typeof text!=='string'||Buffer.byteLength(text)>MAX||text.includes('\0'))throw Error('Invalid note content.');
  const target=await scoped(s.root,relative,{missing:true});
  let existing=null;
  try{existing=await this.read(relative)}catch(e){if(e.code!=='ENOENT')throw e}
  if(existing&&expectedHash!==existing.hash)throw Error('Note changed. Reload before editing.');
  if(!existing&&expectedHash!==null)throw Error('Note no longer exists.');
  this.check(s);return {relative,target,text,previous:existing?.text??null,expectedHash,snapshot:s}
 }
 async commit(draft){
  const {relative,text,expectedHash,snapshot}=draft;await this.validate(snapshot);
  const current=await this.draft(relative,text,expectedHash);await this.validate(snapshot);
  if(current.previous===null){
   // Exclusive creation refuses to overwrite a file or follow a planted symlink.
   await fs.writeFile(current.target,text,{flag:'wx',mode:0o600})
  }else{
   // Re-check scope and content immediately before atomic replace.
   const temp=path.join(path.dirname(current.target),'.studypilot-'+crypto.randomUUID()+'.tmp');
   await fs.writeFile(temp,text,{flag:'wx',mode:0o600});
   try{this.check(snapshot);await this.draft(relative,text,expectedHash);await fs.rename(temp,current.target)}finally{await fs.rm(temp,{force:true})}
  }
  this.check(snapshot);return {path:relative,hash:digest(text)}
 }
 async openable(relative){
  if(!OPENABLE.has(ext(relative)))throw Error('Only documents and notes may open in their default app.');
  const s=this.snapshot();await this.validate(s);const target=await scoped(s.root,relative);
  const stat=await fs.lstat(target);if(!stat.isFile()||stat.nlink!==1)throw Error('Not a file.');
  this.check(s);return target;
 }
}
module.exports={Workspace,parts,digest,TEXT,DOCUMENT};
