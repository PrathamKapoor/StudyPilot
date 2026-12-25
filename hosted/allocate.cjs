'use strict';
// Stateless allocation: only numeric topic indices, difficulty ratings, and a time budget.
function allocate(input){
 if(!input||Object.keys(input).sort().join(',')!=='minutes,ratings'||!Number.isInteger(input.minutes)||input.minutes<5||input.minutes>480||!Array.isArray(input.ratings)||input.ratings.length<1||input.ratings.length>30||input.ratings.some(r=>!Number.isInteger(r)||r<1||r>3)||input.minutes<input.ratings.length*5)throw Error('Provide 1–30 ratings (1–3) and at least five minutes per topic, up to 480 minutes.');
 const weights=input.ratings.map(r=>[1,1.4,2][r-1]),total=weights.reduce((a,b)=>a+b,0),remaining=input.minutes-5*weights.length;
 const raw=weights.map(w=>remaining*w/total),out=raw.map(n=>5+Math.floor(n));
 const left=input.minutes-out.reduce((a,b)=>a+b,0),order=raw.map((n,i)=>({i,frac:n-Math.floor(n)})).sort((a,b)=>b.frac-a.frac||a.i-b.i);
 for(let i=0;i<left;i++)out[order[i].i]++;
 return {version:1,minutes:out,total:input.minutes};
}
module.exports={allocate};
