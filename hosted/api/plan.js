'use strict';
const {allocate}=require('../allocate.cjs');
module.exports=(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Content-Type','application/json');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'POST required'})}
 try{
  let body=req.body;if(typeof body==='string'){if(body.length>5000)throw Error('Body too large.');body=JSON.parse(body)}
  return res.status(200).json(allocate(body));
 }catch(error){return res.status(400).json({error:'Invalid numeric study plan.'})}
};
