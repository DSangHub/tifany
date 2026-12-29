import {createHmac, timingSafeEqual, createHash} from 'node:crypto';
import {ApiError} from './ai-tifs';

export const forwardingDomain='inbox.tifany.app';
export const aliasAddress=(id:string)=>'tif-'+id+'@'+forwardingDomain;
export const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function forwardingConfig(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/,'');
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 const resend=process.env.RESEND_API_KEY;
 const signing=process.env.RESEND_WEBHOOK_SECRET;
 if(!url||!key||!resend||!signing?.startsWith('whsec_')||Buffer.from(signing.slice(6),'base64').length<16)throw new ApiError(503,'Email receiving is not configured');
 return {url,key,resend,signing};
}
export function forwardingEnabled(){
 try{forwardingConfig();return process.env.TIFANY_FORWARDING_ENABLED==='true';}catch{return false;}
}
export async function privilegedRest(path:string,init:RequestInit={}){
 const {url,key}=forwardingConfig();
 return fetch(url+'/rest/v1/'+path,{...init,headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json',...init.headers},cache:'no-store',signal:AbortSignal.timeout(10000)});
}
// Svix signs the exact raw payload, the event ID and the timestamp with HMAC-SHA256.
export function validSignature(raw:string,headers:Headers,secret:string,now=Math.floor(Date.now()/1000)){
 const id=headers.get('svix-id'),timestamp=headers.get('svix-timestamp'),sig=headers.get('svix-signature');
 if(!id||id.length>200||!timestamp||!/^\d{1,12}$/.test(timestamp)||!sig||sig.length>4096||!secret.startsWith('whsec_'))return false;
 if(Math.abs(now-Number(timestamp))>300)return false;
 const key=Buffer.from(secret.slice(6),'base64');
 if(key.length<16)return false;
 const expected=createHmac('sha256',key).update(id+'.'+timestamp+'.'+raw).digest();
 return sig.trim().split(/\s+/).some(part=>{
  const [version,value,...extra]=part.split(',');
  if(version!=='v1'||!value||extra.length)return false;
  const actual=Buffer.from(value,'base64');return actual.length===expected.length&&timingSafeEqual(actual,expected);
 });
}
export function extractAlias(to:unknown){
 if(!Array.isArray(to)||to.length>100)return null;
 const matches=new Set<string>();
 for(const item of to){
  if(typeof item!=='string')continue;
  const address=item.trim().toLowerCase();
  if(!address.startsWith('tif-')||!address.endsWith('@'+forwardingDomain))continue;
  const id=address.slice(4,-('@'+forwardingDomain).length);
  if(uuidPattern.test(id))matches.add(id);
 }
 return matches.size===1?[...matches][0]:null;
}
export function receiptKey(id:string){return createHash('sha256').update('resend:'+id.toLowerCase()).digest('hex');}
export function safeText(value:unknown,max:number){
 return typeof value==='string'?[...value.slice(0,max*2).replace(/\u0000/g,'')].slice(0,max).join('').trim():'';
}
export async function boundedText(stream:ReadableStream<Uint8Array>|null,max:number){
 if(!stream)return '';
 const reader=stream.getReader();let count=0;const decoder=new TextDecoder();let out='';
 try{while(true){const r=await reader.read();if(r.done)break;count+=r.value.byteLength;if(count>max){await reader.cancel();throw new ApiError(413,'Email payload too large');}out+=decoder.decode(r.value,{stream:true});}return out+decoder.decode();}finally{reader.releaseLock();}
}
