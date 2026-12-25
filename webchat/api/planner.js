import {parsePlanRequest,plannerConfig,requestDraft} from '../server/openrouter-planner.js';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST')return res.status(405).json({error:'Use POST'});
 if(typeof req.body==='string'&&Buffer.byteLength(req.body)>18000)return res.status(413).json({error:'Request too large.'});
 const controller=new AbortController();res.on('close',()=>controller.abort());
 try{
  const config=plannerConfig(process.env,req.headers['x-planner-access']);
  let body;try{body=typeof req.body==='string'?JSON.parse(req.body):req.body}catch{return res.status(400).json({error:'Invalid JSON.'})}
  const input=parsePlanRequest(body);
  return res.status(200).json({draft:await requestDraft(input,config,{signal:controller.signal}),model:config.model});
 }catch(e){return res.status([400,401,429,502,503].includes(e.status)?e.status:503).json({error:e.status?e.message:'Planning unavailable. Your local plan still works.'})}
}
