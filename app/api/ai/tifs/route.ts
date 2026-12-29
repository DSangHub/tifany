import {z} from 'zod';
import {context,rest,failure,ApiError,analyzeTif,messageInput} from '../../../../lib/ai-tifs';
export const dynamic='force-dynamic';
export const maxDuration=60;
export async function GET(req:Request){try{
 const c=await context(req.headers.get('authorization'));
 const r=await rest(c,'tifany_ai_tifs?select=id,title,body,color,kind,suggestion,created_at,gmail_source_key,forward_source_key,subscription_status&order=created_at.desc&limit=100');
 if(!r.ok)throw new ApiError(502,'Unable to load Tifs');
 return Response.json(await r.json(),{headers:{'Cache-Control':'no-store'}});
}catch(e){return failure(e);}}
export async function POST(req:Request){try{
 const c=await context(req.headers.get('authorization'));
 const data=messageInput.safeParse(await req.json().catch(()=>null));
 if(!data.success)throw new ApiError(400,'Enter a message up to 6000 characters');
 return Response.json(await analyzeTif(c,data.data.message,data.data.suggestions),{status:201,headers:{'Cache-Control':'no-store'}});
}catch(e){return failure(e);}}
export async function PATCH(req:Request){try{
 const c=await context(req.headers.get('authorization'));
 const input=z.object({id:z.string().uuid(),subscription_status:z.enum(['review','pending','cancelled','keep'])}).strict().safeParse(await req.json().catch(()=>null));
 if(!input.success)throw new ApiError(400,'Invalid subscription review');
 const {id,subscription_status}=input.data;
 const r=await rest(c,'tifany_ai_tifs?id=eq.'+encodeURIComponent(id)+'&user_id=eq.'+encodeURIComponent(c.user.id)+'&kind=eq.RENEWAL&select=id,subscription_status',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({subscription_status})});
 if(!r.ok)throw new ApiError(502,'Unable to save subscription review');
 const rows=await r.json();if(!rows[0])throw new ApiError(404,'Renewal alert not found');
 return Response.json(rows[0],{headers:{'Cache-Control':'no-store'}});
}catch(e){return failure(e);}}
