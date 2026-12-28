// Local passage ranking. No student data leaves the browser.
const STOP=new Set('a an the and or to of in is are was were be being been this that it its for on with what which where how why who when does do did can could should would please explain tell me about from as at by use using into my your'.split(' '));
const aliases={rotations:'rotation',trees:'tree',heights:'height',nodes:'node',hashing:'hash',hashes:'hash',collisions:'collision',arrays:'array',graphs:'graph',edges:'edge',vertices:'vertex',qubits:'qubit',vectors:'vector',sampling:'sample',samples:'sample',tests:'test',testing:'test',parameters:'parameter',relations:'relation',joins:'join',transactions:'transaction',databases:'database',algorithms:'algorithm',processes:'process',packets:'packet',networks:'network',variables:'variable',functions:'function',probabilities:'probability',derivatives:'derivative',integrals:'integral',cells:'cell',enzymes:'enzyme',proteins:'protein',molecules:'molecule'};
export function terms(s){return [...new Set((s.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]).filter(t=>t.length>1&&!STOP.has(t)).map(t=>aliases[t]||t))]}
export function features(query,passage){const q=terms(query),p=new Set(terms(passage)),matches=q.filter(t=>p.has(t));const ratio=matches.length/Math.max(1,q.length);return [ratio,matches.length/Math.max(1,p.size),Math.min(3,matches.length)/3,Number(q.length>0&&q.every(t=>p.has(t)))]}
export function score(f,model){let x=model.bias;f.forEach((v,i)=>x+=v*model.weights[i]);return 1/(1+Math.exp(-x))}
export function passages(materials) {
 const rows=[];
 for(const [index,material] of materials.entries()){
  let number=0;
  const pages=material.text.split(/^[ \t]*\[Page (\d+)\][ \t]*\r?$/gmi);
  function addSection(content,page) {
   for(const sentence of content.split(/\r?\n[ \t]*\r?\n|(?<=[.!?])\s+/)){
    const trimmed=sentence.trim();
    for(let start=0;start<trimmed.length;start+=650){
     const text=trimmed.slice(start,start+750).replace(/[\uD800-\uDBFF]$/,'');
     if(text)rows.push({index,label:material.label+(page?' · page '+page:'')+' · passage '+(++number),text});
    }
   }
  }
  addSection(pages[0]);
  for(let index=1;index<pages.length;index+=2)addSection(pages[index+1],Number(pages[index]));
 }
 return rows;
}
export function rank(query,materials,model,limit=3){if(!terms(query).length)return[];return passages(materials).map(p=>({...p,features:features(query,p.text)})).filter(p=>p.features[2]>0).map(p=>({...p,score:score(p.features,model)})).filter(p=>p.score>=model.threshold).sort((a,b)=>b.score-a.score||a.index-b.index).slice(0,limit)}

// Normalize a small set of terminology variants before lexical retrieval. The
// scores measure relevance only: source text is never treated as ground truth.
function tokens(value) {
 const text=value.normalize('NFKC').toLowerCase()
  .replace(/breadth[\s–-]+first search/g,'bfs')
  .replace(/\b(?:vertices|vertex)\b/g,'node')
  .replace(/\b(?:hop|hops)\b/g,'edge')
  .replace(/\b(?:paths|routes|route)\b/g,'path');
 const words=(text.match(/[\p{L}\p{N}]+/gu)||[])
  .filter(word=>word.length>1&&!STOP.has(word)).map(word=>aliases[word]||word);
 if(/\b(?:fewest|minimum(?: number of)?|least) (?:hops?|edges?)\b|\bshortest (?:paths?|routes?)\b/i.test(value))words.push('shortestpath');
 return words;
}

/** Document-local BM25 over passages; the score is not a truth score. */
export function rankDocumentPassages(query,materials,limit=3) {
 const queryTerms=[...new Set(tokens(query))];
 const frequency=new Map(queryTerms.map(word=>[word,0]));
 const candidates=passages(materials).map(row=>{
  const words=tokens(row.text),matches=new Map();
  for(const word of words)if(frequency.has(word))matches.set(word,(matches.get(word)||0)+1);
  for(const word of matches.keys())frequency.set(word,frequency.get(word)+1);
  return {row,words:words.length,matches};
 });
 if(!queryTerms.length||!candidates.length)return [];
 const average=Math.max(1,candidates.reduce((sum,item)=>sum+item.words,0)/candidates.length);
 return candidates.filter(item=>item.matches.size).map(({row,words,matches})=>{
  const normalizer=1.2*(.25+.75*words/average);
  let score=0;
  for(const [term,count] of matches){
   const documents=frequency.get(term);
   const idf=Math.log1p((candidates.length-documents+.5)/(documents+.5));
   score+=idf*count*2.2/(count+normalizer);
  }
  return {...row,score};
 }).sort((a,b)=>b.score-a.score||a.index-b.index).slice(0,limit);
}

const dateQuestion=/\b(?:birthdays?|birth dates?|dates? of birth|born|janam din|janm din)\b/i;
const dateValue=/\b(?:\d{4}-\d{2}-\d{2}|(?:jan\w*|feb\w*|mar\w*|apr\w*|may|jun\w*|jul\w*|aug\w*|sep\w*|oct\w*|nov\w*|dec\w*)\s+\d{1,2}|\d{1,2}\s+(?:jan\w*|feb\w*|mar\w*|apr\w*|may|jun\w*|jul\w*|aug\w*|sep\w*|oct\w*|nov\w*|dec\w*))\b/i;
const uncertainty=/\b(?:incorrect(?:ly)?|wrong|false|misconception|not|never|temporary|temporarily|unbalanced|violation|before rotation)\b/i;
// A question needs evidence of an answer rather than a topically similar passage.
const avlName=/\bAVL\b/i;
const heightComparison=/\b(?:heights? (?:difference|gap|differ)|difference between\b[^.!?]{0,65}\bheights?|heights? of\b[^.!?]{0,65}\bdiffer)\b/i;
const avlInvariantQuestion=query=>avlName.test(query)&&/\b(?:balance factor|height difference|heights? differ|difference between)\b/i.test(query);
export const checksDocumentClaim=query=>dateQuestion.test(query)||avlInvariantQuestion(query)||/\b(?:complexity|balance factor|shortest (?:path|route)|fewest (?:hops?|edges?))\b/i.test(query);

const numberWords=['zero','one','two','three','four','five','six','seven','eight','nine','ten'];
const quantity=String.raw`(-?\d+(?:\.\d+)?|${numberWords.join('|')})`;
const maximumPattern=new RegExp(String.raw`\b(?:at most|up to|no (?:more|greater) than|cannot exceed)\s+${quantity}\b`,'i');
const avlFactorPattern=/\bbalance factor\b/i;
const factorValuePattern=new RegExp(String.raw`\bbalance factor\s+(?:of|is|equals?)\s+${quantity}\b`,'i');
const allowedFactorPattern=new RegExp(String.raw`\b(?:permits?|allows?|accepts?)\s+(?:an?\s+)?balance factor\s+of\s+${quantity}\b`,'i');
const localScope=/\b(?:during (?:an? )?(?:insertion|deletion)|(?:before|prior to|until) (?:the |an? )?(?:(?:left|right|single|double|first|second) )?(?:rotation|rotating|rebalancing|balancing)|intermediate (?:steps?|states?)|transient(?:ly)?|red[ -]black|treap|splay)\b/i;

function avlInvariantClaim(text){
 // Only compare explicitly identified AVL rules. An operational imbalance,
 // another structure or a discussion of a false claim is not an invariant.
 const normalized=text.normalize('NFKC').replace(/\s+/g,' ').replace(/−/g,'-')
  .replace(/\bmust not exceed\b/gi,'cannot exceed');
 if(!avlName.test(normalized)||localScope.test(normalized)||normalized.includes('?')||uncertainty.test(normalized))return null;
 const factor=avlFactorPattern.test(normalized);
 const subtreeGap=heightComparison.test(normalized)&&/\bleft\b/i.test(normalized)&&/\bright\b/i.test(normalized)&&/\bsubtrees?\b/i.test(normalized);
 if(!factor&&!subtreeGap)return null;
 const bound=maximumPattern.exec(normalized);
 // An upper bound on a signed balance factor does not establish its magnitude.
 const absolute=/\b(?:absolute|magnitude)\b/i.test(normalized);
 const magnitude=(subtreeGap&&(absolute||/\bdiffer by\b/i.test(normalized)))||(factor&&absolute);
 const statesPermission=/\b(?:allowed|permitted|valid|remains balanced)\b/i.test(normalized);
 const assertion=factor&&(allowedFactorPattern.exec(normalized)||(statesPermission&&factorValuePattern.exec(normalized)));
 const match=bound&&magnitude?bound:assertion;
 if(!match||bound&&!magnitude)return null;
 const word=match[1].toLowerCase();
 const value=numberWords.includes(word)?numberWords.indexOf(word):Number(word);
 if(bound&&value<0)return null;
 return {feature:'avl balance invariant',kind:bound?'maximum':'asserted',value:Math.abs(value)};
}

function numericClaim(text) {
 if(uncertainty.test(text))return null;
 const feature=/\b([\p{L}\p{N}]+(?:\s+[\p{L}\p{N}]+)?\s+(?:factor|limit|capacity|threshold))s?\b/iu.exec(text);
 if(!feature)return null;
 const tail=text.slice(feature.index+feature[0].length);
 const bound=/\b(?:at most|up to|no greater than|cannot exceed)\s*(\d+(?:\.\d+)?)\b/i.exec(tail);
 const permitted=/\b(?:permits?|allows?|accepts?)\b[^.;]{0,40}\b(\d+(?:\.\d+)?)\b/i.exec(text)
  ||/^\s*(?:of|is|equals?)\s*(\d+(?:\.\d+)?)/i.exec(tail);
 const match=bound||permitted;
 if(!match)return null;
 return {feature:feature[0].toLowerCase().split(/\s+/).slice(-2).join(' '),kind:bound?'maximum':'asserted',value:Number(match[1])};
}
function complexityClaim(text,query) {
 if(!/\b(?:complexity|time|worst case|o\s*\()/i.test(query)||uncertainty.test(text))return null;
 // Restrict to the clause concerning the queried entity: a comparison to a
 // second algorithm in the same sentence must not become a contradiction.
 for(const clause of text.split(/;|\b(?:whereas|while|unlike|versus|but)\b/i)){
  const subject=/\b([\p{L}\p{N}]+)\s+(search|sort|algorithm)\b/iu.exec(query);
  if(!subject)continue;
  const words=new Set(tokens(clause));
  if(!tokens(subject[0]).every(word=>words.has(word)))continue;
  const formula=/\bo\s*\(\s*(log\s*(?:₂|2)?\s*\(?\s*n\)?|n)\s*\)/i.exec(clause);
  if(formula)return /log/i.test(formula[1])?'logarithmic':'linear';
 }
 return null;
}

/** Report explicit disputes, not a claim that any source is correct. */
export function documentEvidence(query,materials,limit=3) {
 let hits=rankDocumentPassages(query,materials,Infinity);
 if(dateQuestion.test(query)){
  hits=hits.filter(row=>dateQuestion.test(row.text)&&dateValue.test(row.text));
  return {status:hits.length?'related':'unsupported',hits:hits.slice(0,limit)};
 }
 // For each property and shared query context retain only the tightest upper
 // bound and largest permitted value. This avoids quadratic comparisons for
 // documents containing hundreds of repeated passages.
 const groups=new Map(), featureContexts=new Map(), queryWords=tokens(query);
 const avlInvariant=avlInvariantQuestion(query);
 for(const hit of hits){
  const claim=avlInvariant?avlInvariantClaim(hit.text):numericClaim(hit.text);
  if(!claim)continue;
  if(!avlInvariant&&!featureContexts.has(claim.feature)){
   const featureWords=new Set(tokens(claim.feature));
   featureContexts.set(claim.feature,queryWords.filter(word=>!featureWords.has(word)&&!['permitted','allowed','valid','maximum','minimum','value'].includes(word)));
  }
  const contextual=avlInvariant?[]:featureContexts.get(claim.feature);
  const words=new Set(tokens(hit.text));
  const keys=contextual.length?contextual.filter(word=>words.has(word)):[''];
  for(const key of keys){
   const groupKey=claim.feature+'\0'+key,group=groups.get(groupKey)||{};
   if(claim.kind==='maximum'&&(!group.bound||claim.value<group.bound.value))group.bound={value:claim.value,hit};
   if(claim.kind==='asserted'&&(!group.asserted||claim.value>group.asserted.value))group.asserted={value:claim.value,hit};
   if(group.bound&&group.asserted&&group.bound.value<group.asserted.value)
    return {status:'conflict',hits:[group.bound.hit,group.asserted.hit]};
   groups.set(groupKey,group);
  }
 }
 const complexities=hits.map(hit=>({hit,claim:complexityClaim(hit.text,query)})).filter(row=>row.claim);
 const different=complexities.find(row=>row.claim!==complexities[0]?.claim);
 if(different)return {status:'conflict',hits:[complexities[0].hit,different.hit]};
 return {status:hits.length?'related':'unsupported',hits:hits.slice(0,limit)};
}
