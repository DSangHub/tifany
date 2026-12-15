import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {context,rest,failure,ApiError,analyzeTif} from '../../../lib/ai-tifs';
import {configuration,matchesCallbackOrigin,connection,oauthStart,cookieName,callbackPath,accessFor,inbox,selectedMessage,sourceKey,revoke} from '../../../lib/gmail';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export const maxDuration=60;
const actionSchema=z.discriminatedUnion('action',[
 z.object({action:z.literal('connect')}),
 z.object({action:z.literal('list')}),
 z.object({action:z.literal('list-renewals')}),
 z.object({action:z.literal('analyze'),id:z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/),consent:z.literal(true),suggestions:z.boolean().default(true)}),
 z.object({action:z.literal('disconnect')}),
 z.object({action:z.literal('delete-tifs')})
]);
export async function GET(req:Request){try{
 const c=await context(req.headers.get('authorization'));
 let configured=true;try{configuration();}catch{configured=false;}
 const r=await rest(c,'tifany_gmail_connections?user_id=eq.'+encodeURIComponent(c.user.id)+'&select=user_id');
 if(!r.ok)throw new ApiError(502,'Unable to check Gmail connection');
 const connected=(await r.json()).length>0;
 return Response.json({configured,connected},{headers:{'Cache-Control':'no-store'}});
}catch(e){return failure(e);}}
export async function POST(req:NextRequest){try{
 const c=await context(req.headers.get('authorization'));
 const action=actionSchema.safeParse(await req.json().catch(()=>null));
 if(!action.success)throw new ApiError(400,'Invalid Gmail action or missing consent');
 const data=action.data;
 if(data.action==='connect'){
   const cfg=configuration();
   if(!matchesCallbackOrigin(req,cfg.uri))throw new ApiError(400,'Open Tifany on its configured production domain before connecting Gmail');
   if(await connection(c))throw new ApiError(409,'Gmail is already connected');
   const pending=oauthStart(req.headers.get('authorization')!,c.user.id);
   const res=NextResponse.json({url:pending.url},{headers:{'Cache-Control':'no-store'}});
   res.cookies.set(cookieName,pending.cookie,{httpOnly:true,secure:true,sameSite:'lax',path:callbackPath,maxAge:600});
   return res;
 }
 if(data.action==='disconnect'){
   let revoked=false;try{const conn=await connection(c);if(conn)revoked=await revoke(conn.refreshToken);}catch{/* Permit local deletion even if Google is unreachable or the key has rotated. */}
   const r=await rest(c,'tifany_gmail_connections?user_id=eq.'+encodeURIComponent(c.user.id),{method:'DELETE'});
   if(!r.ok)throw new ApiError(502,'Unable to disconnect Gmail locally');
   return Response.json({revoked,connected:false});
 }
 if(data.action==='delete-tifs'){
   const r=await rest(c,'tifany_ai_tifs?user_id=eq.'+encodeURIComponent(c.user.id)+'&gmail_source_key=not.is.null',{method:'DELETE'});
   if(!r.ok)throw new ApiError(502,'Unable to delete Gmail-derived Tifs');
   return Response.json({deleted:true});
 }
 const {access,email}=await accessFor(c);
 if(data.action==='list'||data.action==='list-renewals')return Response.json({messages:await inbox(access,data.action==='list-renewals')},{headers:{'Cache-Control':'no-store'}});
 const detail=await selectedMessage(access,data.id);
 // Only the selected message's subject, date, and short snippet are transferred.
 const message='Gmail subject: '+detail.subject+'\nMessage date: '+detail.date+'\nPreview (may be incomplete): '+detail.snippet;
 return Response.json(await analyzeTif(c,message,data.suggestions,sourceKey(email,detail.id)),{status:201,headers:{'Cache-Control':'no-store'}});
}catch(e){return failure(e);}}
