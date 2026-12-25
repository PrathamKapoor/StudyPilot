import https from 'node:https';
import {lookup} from 'node:dns/promises';
import {isIP} from 'node:net';
const MAX=1024*1024;
export function isPublicIPv4(ip){
 if(isIP(ip)!==4)return false;
 const [a,b,c]=ip.split('.').map(Number);
 return !(a===0||a===10||a===127||a>=224||(a===100&&b>=64&&b<=127)||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||(a===192&&(b===168||b===0||b===88&&c===99))||(a===198&&(b===18||b===19||b===51&&c===100))||(a===203&&b===0&&c===113));
}
export function validateUrl(value){
 if(typeof value!=='string'||value.length>1500)throw Error('Provide a direct public HTTPS link.');
 const u=new URL(value);if(u.protocol!=='https:'||u.port&&u.port!=='443'||u.username||u.password||isIP(u.hostname.replace(/^\[|\]$/g,''))||u.hostname==='localhost'||!u.hostname.includes('.')||/\.(?:local|internal|localhost|test|invalid|onion)$/.test(u.hostname)||[...u.searchParams.keys()].some(k=>/token|secret|password|auth|signature|api.?key/i.test(k)))throw Error('Private, signed, non-HTTPS and local links are not supported. Upload the document instead.');
 u.hash='';return u;
}
export async function fetchPublic(url,{signal}={}){
 signal?.throwIfAborted();
 const addresses=await Promise.race([lookup(url.hostname,{family:4,all:true,verbatim:true}),new Promise((_,reject)=>setTimeout(()=>reject(Error('DNS timed out.')),4500))]);
 if(!addresses.length||addresses.some(r=>!isPublicIPv4(r.address)))throw Error('The link did not resolve to a public address.');
 const pinned=addresses[0].address;
 return new Promise((resolve,reject)=>{
  let finished=false;const fail=e=>{if(finished)return;finished=true;clearTimeout(timer);reject(e)};
  const request=https.request(url,{method:'GET',signal,headers:{'User-Agent':'StudyPilot-Syllabus/1.0','Accept':'text/html,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document','Accept-Encoding':'identity'},lookup:(_host,options,cb)=>options?.all?cb(null,[{address:pinned,family:4}]):cb(null,pinned,4),family:4,servername:url.hostname},response=>{
   if(response.statusCode!==200){response.resume();fail(Error('The public link did not return a document directly. Upload or paste it instead.'));return}
   const type=String(response.headers['content-type']||'').split(';')[0].toLowerCase();
   const encoding=response.headers['content-encoding'];if(encoding&&encoding!=='identity'){response.destroy();fail(Error('Compressed website responses are not supported.'));return}
   if(+response.headers['content-length']>MAX){response.destroy();fail(Error('The remote document is larger than 1 MB. Upload a smaller extract.'));return}
   let total=0;const chunks=[];response.on('data',part=>{total+=part.length;if(total>MAX){response.destroy();fail(Error('The remote document is larger than 1 MB.'));return}chunks.push(part)});
   response.on('error',fail);response.on('end',()=>{if(finished)return;finished=true;clearTimeout(timer);const bytes=Buffer.concat(chunks),pdf=bytes.subarray(0,5).toString()==='%PDF-';if(pdf){resolve({kind:'pdf',base64:bytes.toString('base64')});return}
    if(type==='application/vnd.openxmlformats-officedocument.wordprocessingml.document'){resolve({kind:'docx',base64:bytes.toString('base64')});return}
    if(!['text/html','text/plain','application/xhtml+xml'].includes(type)){reject(Error('This link is not a supported public HTML, PDF, DOCX or text document.'));return}
    resolve({kind:type==='text/plain'?'text':'html',text:bytes.toString('utf8')})})
  });
  const timer=setTimeout(()=>{request.destroy();fail(Error('The syllabus site took too long to respond.'))},9000);request.on('error',fail);request.end()
 })
}
export default async function handler(req,res){res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');if(req.method!=='POST')return res.status(405).json({error:'Use POST'});
 try{let data=typeof req.body==='string'?JSON.parse(req.body):req.body;if(!data||data.confirm!==true||Object.keys(data).sort().join(',')!=='confirm,url')throw Error('Confirm the public link first.');const url=validateUrl(data.url),result=await fetchPublic(url);res.status(200).json({...result,url:url.href})}catch(e){res.status(400).json({error:e.message||'Could not retrieve syllabus.'})}
}
