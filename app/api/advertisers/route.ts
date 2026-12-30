import {z} from 'zod';
import {context,rest,failure,ApiError} from '../../../lib/ai-tifs';
import {cats,today,safeLink,sameHost,validDate} from '../../../lib/sponsors';
export const dynamic='force-dynamic';
const json=(x:unknown)=>Response.json(x,{headers:{'Cache-Control':'no-store'}});
const schema=z.discriminatedUnion('action',[
 z.object({action:z.literal('register'),business_name:z.string().trim().min(2).max(100),website:z.string().trim().max(500),consent:z.literal(true)}).strict(),
 z.object({action:z.literal('submit'),category:z.enum(cats),headline:z.string().trim().min(5).max(100),description:z.string().trim().min(10).max(500),destination_url:z.string().max(500),expires_on:z.string(),consent:z.literal(true)}).strict(),
 z.object({action:z.literal('withdraw'),id:z.string().uuid()}).strict()]);
async function profile(c:Awaited<ReturnType<typeof context>>){const r=await rest(c,'tifany_advertisers?user_id=eq.'+encodeURIComponent(c.user.id)+'&select=id,business_name,website,status');if(!r.ok)throw new ApiError(503,'Unable to load business');return (await r.json())[0]||null}
export async function GET(req:Request){try{
 const c=await context(req.headers.get('authorization')),p=await profile(c);if(!p)return json({profile:null,campaigns:[]});
 const r=await rest(c,'tifany_sponsored_campaigns?advertiser_id=eq.'+encodeURIComponent(p.id)+'&select=id,category,headline,description,destination_url,expires_on,status,withdrawn&order=created_at.desc&limit=100');
 if(!r.ok)throw new ApiError(503,'Unable to load campaigns');return json({profile:p,campaigns:await r.json()});
}catch(e){return failure(e)}}
export async function POST(req:Request){try{
 const c=await context(req.headers.get('authorization')),d=schema.safeParse(await req.json().catch(()=>null));if(!d.success)throw new ApiError(400,'Check all fields and confirm consent');
 const a=d.data,p=await profile(c);
 if(a.action==='register'){if(p)throw new ApiError(409,'Business already registered');const website=safeLink(a.website);if(!website)throw new ApiError(400,'Enter a valid HTTPS business website');const r=await rest(c,'tifany_advertisers',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({user_id:c.user.id,business_name:a.business_name,website})});if(!r.ok)throw new ApiError(503,'Unable to register business');return json({ok:true})}
 if(!p)throw new ApiError(400,'First register your business');
 if(a.action==='withdraw'){const r=await rest(c,'tifany_sponsored_campaigns?id=eq.'+encodeURIComponent(a.id)+'&advertiser_id=eq.'+encodeURIComponent(p.id)+'&withdrawn=eq.false',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({withdrawn:true})});if(!r.ok)throw new ApiError(503,'Unable to withdraw');if(!(await r.json()).length)throw new ApiError(404,'Offer not found');return json({ok:true})}
 if(!['approved','pending'].includes(p.status))throw new ApiError(403,'Business cannot submit offers');
 const url=safeLink(a.destination_url);if(!url||!sameHost(p.website,url)||!validDate(a.expires_on))throw new ApiError(400,'Use your website and an expiration within 180 days');
 const limit=await rest(c,'tifany_sponsored_campaigns?advertiser_id=eq.'+encodeURIComponent(p.id)+'&withdrawn=eq.false&expires_on=gte.'+today()+'&select=id&limit=20');if(!limit.ok)throw new ApiError(503,'Unable to check offer limit');if((await limit.json()).length>=20)throw new ApiError(429,'Limit of 20 active submissions');
 const r=await rest(c,'tifany_sponsored_campaigns',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({advertiser_id:p.id,category:a.category,headline:a.headline,description:a.description,destination_url:url,expires_on:a.expires_on})});if(!r.ok)throw new ApiError(503,'Unable to submit offer');return json({ok:true});
}catch(e){return failure(e)}}
