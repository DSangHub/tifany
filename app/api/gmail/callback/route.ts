import {NextRequest,NextResponse} from 'next/server';
import {context} from '../../../../lib/ai-tifs';
import {configuration,matchesCallbackOrigin,cookieName,callbackPath,unseal,pendingSchema,equals,googleToken,googleRead,saveConnection,connection,revoke} from '../../../../lib/gmail';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(req:NextRequest){
 let origin:string;
 try{origin=configuration().uri.origin;}catch{return new Response('Gmail configuration is incomplete.',{status:503});}
 function finish(status:string){
   const url=new URL('/dashboard',origin);url.searchParams.set('gmail',status);
   const res=NextResponse.redirect(url);res.cookies.set(cookieName,'',{httpOnly:true,secure:true,sameSite:'lax',path:callbackPath,maxAge:0});
   res.headers.set('Cache-Control','no-store');res.headers.set('Referrer-Policy','no-referrer');return res;
 }
 if(!matchesCallbackOrigin(req,new URL(origin)))return finish('domain');
 let newRefresh:string|undefined;
 try{
   const encrypted=req.cookies.get(cookieName)?.value;
   if(!encrypted)return finish('expired');
   const pending=pendingSchema.parse(unseal(encrypted,'oauth-state'));
   const state=req.nextUrl.searchParams.get('state')||'';
   if(pending.expiresAt<Date.now()||!equals(state,pending.state))return finish('expired');
   if(req.nextUrl.searchParams.has('error'))return finish('denied');
   const code=req.nextUrl.searchParams.get('code');if(!code)return finish('failed');
   const c=await context(pending.auth);
   if(c.user.id!==pending.userId)return finish('expired');
   if(await connection(c))return finish('connected');
   const t=await googleToken({code,code_verifier:pending.verifier,redirect_uri:configuration().redirect,grant_type:'authorization_code'});
   newRefresh=t.refresh_token;if(!newRefresh)return finish('no_refresh');
   const profile=await googleRead<{emailAddress:string}>(t.access_token,'profile');
   if(!profile.emailAddress)throw Error('Missing account');
   await saveConnection(c,{refreshToken:newRefresh,email:profile.emailAddress});newRefresh=undefined;
   return finish('connected');
 }catch{
   if(newRefresh)await revoke(newRefresh);
   return finish('failed');
 }
}
