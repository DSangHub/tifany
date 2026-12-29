import {z} from 'zod';
import {randomUUID} from 'node:crypto';
import {ApiError,context,rest,failure,analyzeTif} from '../../../lib/ai-tifs';
import {aliasAddress,forwardingEnabled,privilegedRest,uuidPattern} from '../../../lib/forwarding';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const actions=z.discriminatedUnion('action',[
 z.object({action:z.literal('rotate')}),
 z.object({action:z.literal('discard'),id:z.string().regex(uuidPattern)}),
 z.object({action:z.literal('analyze'),id:z.string().regex(uuidPattern),consent:z.literal(true),suggestions:z.boolean().default(true)})
]);
export async function GET(req:Request){try{
 const c=await context(req.headers.get('authorization'));
 const [a,m]=await Promise.all([rest(c,'tifany_forwarding_addresses?user_id=eq.'+c.user.id+'&select=alias_id'),rest(c,'tifany_forwarded_emails?user_id=eq.'+c.user.id+'&state=eq.pending&select=id,subject,preview,received_at&order=received_at.desc&limit=50')]);
 if(!a.ok||!m.ok)throw new ApiError(503,'Forwarded email inbox unavailable');
 const addresses=await a.json();
 return Response.json({address:addresses[0]?aliasAddress(addresses[0].alias_id):null,enabled:forwardingEnabled(),messages:await m.json()},{headers:{'Cache-Control':'no-store'}});
}catch(e){return failure(e);}}
export async function POST(req:Request){try{
 const c=await context(req.headers.get('authorization'));
 const parsed=actions.safeParse(await req.json().catch(()=>null));
 if(!parsed.success)throw new ApiError(400,'Invalid forwarding request or missing consent');
 const data=parsed.data;
 if(data.action==='rotate'){
  if(!forwardingEnabled())throw new ApiError(503,'Email receiving setup is not complete');
  const r=await privilegedRest('tifany_forwarding_addresses?user_id=eq.'+encodeURIComponent(c.user.id),{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({alias_id:randomUUID()})});
  if(!r.ok||!(await r.json()).length)throw new ApiError(503,'Unable to reset address');
  return Response.json({ok:true});
 }
 const filter='tifany_forwarded_emails?id=eq.'+encodeURIComponent(data.id)+'&user_id=eq.'+encodeURIComponent(c.user.id)+'&state=eq.pending';
 const r=await rest(c,filter+'&select=id,subject,preview,received_at');
 if(!r.ok)throw new ApiError(503,'Unable to retrieve forwarded email');
 const [message]=await r.json();
 if(!message)throw new ApiError(404,'Forwarded email no longer pending');
 if(data.action==='analyze'){
   await analyzeTif(c,'Forwarded email subject: '+message.subject+'\nReceived: '+message.received_at+'\nPreview: '+message.preview,data.suggestions,undefined,message.id);
 }
 const cleared=await rest(c,filter,{method:'PATCH',body:JSON.stringify({state:data.action==='analyze'?'processed':'discarded',subject:'',preview:''})});
 if(!cleared.ok)throw new ApiError(503,'Unable to clear forwarded email');
 return Response.json({ok:true});
}catch(e){return failure(e);}}
