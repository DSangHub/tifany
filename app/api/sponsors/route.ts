import {z} from 'zod';
import {context,rest,failure,ApiError} from '../../../lib/ai-tifs';
import {cats,today,safeLink} from '../../../lib/sponsors';
export const dynamic='force-dynamic';
const json=(x:unknown)=>Response.json(x,{headers:{'Cache-Control':'no-store'}});
const schema=z.discriminatedUnion('enabled',[z.object({enabled:z.literal(false)}).strict(),z.object({enabled:z.literal(true),categories:z.array(z.enum(cats)).min(1).max(7)}).strict()]);
export async function GET(req:Request){try{
 const c=await context(req.headers.get('authorization'));
 const r=await rest(c,'tifany_sponsor_preferences?user_id=eq.'+encodeURIComponent(c.user.id)+'&select=categories');
 if(!r.ok)throw new ApiError(503,'Unable to load preferences');
 const [p]=await r.json();const interests=z.array(z.enum(cats)).min(1).max(7).safeParse(p?.categories);
 if(!interests.success)return json({enabled:false,categories:[],offers:[]});
 // No email data or private Tifs are queried for advertising.
 const o=await rest(c,'tifany_sponsored_campaigns?status=eq.approved&withdrawn=eq.false&expires_on=gte.'+today()+'&category=in.('+interests.data.join(',')+')&select=id,business_name,category,headline,description,destination_url,expires_on&order=created_at.desc&limit=12');
 if(!o.ok)throw new ApiError(503,'Unable to load offers');
 return json({enabled:true,categories:interests.data,offers:(await o.json()).filter((x:{destination_url:string})=>safeLink(x.destination_url))});
}catch(e){return failure(e)}}
export async function POST(req:Request){try{
 const c=await context(req.headers.get('authorization')),p=schema.safeParse(await req.json().catch(()=>null));
 if(!p.success)throw new ApiError(400,'Choose interests or turn off offers');
 const d=p.data,r=d.enabled?await rest(c,'tifany_sponsor_preferences?on_conflict=user_id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({user_id:c.user.id,categories:[...new Set(d.categories)]})}):await rest(c,'tifany_sponsor_preferences?user_id=eq.'+encodeURIComponent(c.user.id),{method:'DELETE'});
 if(!r.ok)throw new ApiError(503,'Unable to save preferences');return json({ok:true});
}catch(e){return failure(e)}}
