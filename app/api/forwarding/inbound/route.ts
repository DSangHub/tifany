import {z} from 'zod';
import {ApiError,failure} from '../../../../lib/ai-tifs';
import {forwardingConfig,validSignature,extractAlias,receiptKey,safeText,privilegedRest,boundedText,uuidPattern} from '../../../../lib/forwarding';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=30;
const eventSchema=z.object({type:z.literal('email.received'),data:z.object({email_id:z.string().regex(uuidPattern),to:z.array(z.string()).max(100),subject:z.string().optional()})});
export async function POST(req:Request){
 try{
  const cfg=forwardingConfig();
  const raw=await boundedText(req.body,256*1024);
  if(!validSignature(raw,req.headers,cfg.signing))throw new ApiError(401,'Invalid webhook signature');
  let parsed:unknown;try{parsed=JSON.parse(raw);}catch{throw new ApiError(400,'Invalid webhook payload');}
  const event=eventSchema.safeParse(parsed);
  if(!event.success)return Response.json({received:true});
  const id=event.data.data.email_id,alias=extractAlias(event.data.data.to);
  // Do not fetch or retain messages intended for unrelated addresses.
  if(!alias)return Response.json({received:true});
  const match=await privilegedRest('tifany_forwarding_addresses?alias_id=eq.'+encodeURIComponent(alias)+'&select=user_id');
  if(!match.ok)throw new ApiError(503,'Forwarding lookup unavailable');
  if(!(await match.json()).length)return Response.json({received:true});
  const receipt=receiptKey(id);
  const prior=await privilegedRest('tifany_forwarded_emails?receipt_key=eq.'+receipt+'&select=id');
  if(!prior.ok)throw new ApiError(503,'Forwarding lookup unavailable');
  if((await prior.json()).length)return Response.json({received:true});
  // Fetch the provider event's message; request CID HTML to avoid embedded image data.
  const r=await fetch('https://api.resend.com/emails/receiving/'+encodeURIComponent(id)+'?html_format=cid',{headers:{Authorization:'Bearer '+cfg.resend},cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw new ApiError(502,'Email retrieval unavailable');
  let subject=safeText(event.data.data.subject,300)||'(No subject)',preview='';
  try{
   const email=JSON.parse(await boundedText(r.body,2*1024*1024));
   if(email.id!==id||extractAlias(email.to)!==alias)return Response.json({received:true});
   subject=safeText(email.subject,300)||subject;
   preview=safeText(email.text,4000)||'No plain-text preview is available. Check the original email before generating a Tif.';
  }catch(e){
   // A message too large to safely parse is not imported; the original stays with the sender.
   if(e instanceof ApiError&&e.status===413)return Response.json({received:true});
   throw new ApiError(502,'Email retrieval unavailable');
  }
  const saved=await privilegedRest('rpc/tifany_receive_forwarded_email',{method:'POST',body:JSON.stringify({p_alias:alias,p_receipt:receipt,p_subject:subject,p_preview:preview})});
  if(!saved.ok)throw new ApiError(503,'Email intake unavailable');
  const result=await saved.json();
  if(!['saved','duplicate','unknown','limit'].includes(result))throw new ApiError(503,'Email intake unavailable');
  return Response.json({received:true});
 }catch(e){return failure(e);}
}
