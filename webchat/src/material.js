import {getDocument,GlobalWorkerOptions} from 'pdfjs-dist';
import {unzipSync,strFromU8} from 'fflate';
GlobalWorkerOptions.workerSrc='/dist/pdf.worker.min.mjs';
export const MAX_TEXT=60000;
export function limitText(text, report={}) {
 if (text.length <= MAX_TEXT) return text;
 report.truncated = true;
 return text.slice(0,MAX_TEXT).replace(/[\uD800-\uDBFF]$/, '');
}
export async function extract(kind,bytes,report={}){
 if(bytes.byteLength>2*1024*1024)throw Error('Choose a document smaller than 2 MB or paste an excerpt.');
 if(kind==='pdf'){
  const task=getDocument({data:new Uint8Array(bytes),isEvalSupported:false,disableFontFace:true,useSystemFonts:false,stopAtErrors:true});
  let failed=false;
  try{
   const pdf=await task.promise;
   let text='',hasText=false;
   for(let i=1;i<=Math.min(30,pdf.numPages);i++){
    const data=await (await pdf.getPage(i)).getTextContent();
    const body=data.items.map(x=>(x.str||'')+(x.hasEOL?'\n':' ')).join('').trim();
    hasText ||= Boolean(body);
    text+='[Page '+i+']\n'+body+'\n';
    report.pages=i;
    if(text.length>=MAX_TEXT)break;
   }
   if(!hasText)throw Error('No readable text. Run OCR or paste text.');
   const result=limitText(text.trim(),report);
   report.totalPages=pdf.numPages;
   report.truncated ||= report.pages<pdf.numPages;
   return result;
  }catch(error){failed=true;throw error}
  finally{try{await task.destroy()}catch(error){if(!failed)throw error}}
 }
 if(kind==='docx'){
  const entries=unzipSync(new Uint8Array(bytes),{filter:file=>file.name==='word/document.xml'&&file.originalSize<=2*1024*1024});
  const content=entries['word/document.xml'];if(!content)throw Error('Invalid or too-large DOCX.');
  const raw=strFromU8(content);if(/<!DOCTYPE|<!ENTITY/i.test(raw))throw Error('Unsupported document XML.');
  const doc=new DOMParser().parseFromString(raw,'application/xml');if(doc.querySelector('parsererror'))throw Error('The document could not be parsed.');
  const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  return limitText(Array.from(doc.getElementsByTagNameNS(ns,'p')).map(p=>Array.from(p.getElementsByTagNameNS(ns,'t')).map(t=>t.textContent).join('')).join('\n'),report)
 }
 return limitText(new TextDecoder('utf-8').decode(bytes),report)
}
export function htmlText(html,report={}) {
 const doc=new DOMParser().parseFromString(html,'text/html');
 doc.querySelectorAll('script,style,iframe,noscript,nav,header,footer,template,svg,img,video,audio,link').forEach(element=>element.remove());
 doc.querySelectorAll('h1,h2,h3,h4,h5,h6,p,div,section,li,dt,dd,tr,br').forEach(element=>{
  element.before(doc.createTextNode('\n'));
  element.after(doc.createTextNode('\n'));
 });
 doc.querySelectorAll('td,th').forEach(cell=>cell.after(doc.createTextNode(' ')));
 const text=(doc.body?.textContent||'').split('\n')
  .map(line=>line.replace(/\s+/g,' ').trim()).filter(Boolean).join('\n');
 return limitText(text,report);
}
