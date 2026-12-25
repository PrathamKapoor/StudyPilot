import fs from 'node:fs';
import {features,score} from '../src/retrieval.js';
const cases=JSON.parse(fs.readFileSync(new URL('./retrieval-cases.json',import.meta.url)));
const samples=[];for(const [q,pos,neg] of cases.train){samples.push([features(q,pos),1],[features(q,neg),0]);}
let model={bias:0,weights:[0,0,0,0],threshold:0.52};
for(let epoch=0;epoch<1200;epoch++){const g=[0,0,0,0];let bias=0;for(const [f,y] of samples){const err=score(f,model)-y;bias+=err;f.forEach((v,i)=>g[i]+=err*v)}model.bias-=0.2*bias/samples.length;model.weights=model.weights.map((w,i)=>w-0.2*(g[i]/samples.length+0.002*w))}
const evaluate=rows=>({total:rows.length,top1:rows.filter(([q,p,n])=>score(features(q,p),model)>score(features(q,n),model)).length,positiveAccepted:rows.filter(([q,p])=>score(features(q,p),model)>=model.threshold).length,negativeRejected:rows.filter(([q,p,n])=>score(features(q,n),model)<model.threshold).length});
const results={method:'batch logistic regression, synthetic original examples',trainingExamples:samples.length,train:evaluate(cases.train),heldout:evaluate(cases.heldout),model};
fs.writeFileSync(new URL('../src/rank-model.json',import.meta.url),JSON.stringify(model,null,2)+'\n');fs.writeFileSync(new URL('./rank-results.json',import.meta.url),JSON.stringify(results,null,2)+'\n');console.log(results);
