import {gzipSync,gunzipSync,strToU8,strFromU8} from 'fflate';
export const MAX_COMPRESSED=256*1024,MAX_EXPANDED=768*1024,MAX_MESSAGES=40;
export const utf8Length=s=>strToU8(s).length;
// Lossless for the imported extract; original document remains on the device.
export function packText(text){
 const bytes=strToU8(text),zip=gzipSync(bytes,{level:6,mtime:0});
 const compressed=zip.length<bytes.length,data=compressed?zip:bytes;
 return {data,compressed,originalBytes:bytes.length,characters:text.length,get text(){return strFromU8(compressed?gunzipSync(data):data)}};
}
export function fitsMaterial(materials,candidate){
 return materials.reduce((n,m)=>n+m.data.length,candidate.data.length)<=MAX_COMPRESSED&&materials.reduce((n,m)=>n+m.originalBytes,candidate.originalBytes)<=MAX_EXPANDED;
}
export function clipBytes(text,max){let length=0,output='';for(const char of text){const bytes=utf8Length(char);if(length+bytes>max)break;output+=char;length+=bytes}return output}
export function compactContext(text){return text.replace(/[ \t]+/g,' ').replace(/\n{3,}/g,'\n\n').trim()}
