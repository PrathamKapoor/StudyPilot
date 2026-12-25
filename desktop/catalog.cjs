'use strict';
const crypto=require('node:crypto');
const bundled=require('./catalog.json');
const IDS=new Set(['explain','research','recall','plan','review']);
function validate(c){
 if(!c||typeof c!=='object'||!Number.isInteger(c.version)||c.version<1||c.agent!=='Pip'||typeof c.instructions!=='string'||c.instructions.length>700||!Array.isArray(c.skills)||c.skills.length<1||c.skills.length>5)throw Error('Invalid hosted catalog.');
 const seen=new Set();
 for(const r of c.skills){
  if(!r||!IDS.has(r.id)||seen.has(r.id)||typeof r.label!=='string'||r.label.length>50||typeof r.description!=='string'||r.description.length>180||typeof r.prompt!=='string'||r.prompt.length>400)throw Error('Invalid skill.');
  seen.add(r.id);
 }
 return {version:c.version,agent:'Pip',instructions:c.instructions,skills:c.skills.map(({id,label,description,prompt})=>({id,label,description,prompt}))};
}
function hash(c){return crypto.createHash('sha256').update(JSON.stringify(validate(c))).digest('hex')}
module.exports={bundled:validate(bundled),validate,hash};
