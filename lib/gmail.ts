import {randomBytes,createCipheriv,createDecipheriv,createHash,timingSafeEqual} from 'node:crypto';
import {ApiError,Context,rest} from './ai-tifs';
import {z} from 'zod';

export const scope='https://www.googleapis.com/auth/gmail.readonly';
export const cookieName='__Secure-tifany-gmail-oauth';
export const callbackPath='/api/gmail/callback';
export function configuration(){
  // Only report fixed diagnostic labels; never log environment variable values.
  const bad=(reason:string):never=>{
    console.warn('[Tifany Gmail configuration] '+reason);
    throw new ApiError(503,reason);
  };
  const clientId=process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret=process.env.GOOGLE_CLIENT_SECRET?.trim();
  const redirect=process.env.GMAIL_REDIRECT_URI?.trim();
  const encodedKey=process.env.GMAIL_TOKEN_ENCRYPTION_KEY?.trim();
  if(!clientId||!clientId.endsWith('.apps.googleusercontent.com'))return bad('GOOGLE_CLIENT_ID must be a Google OAuth web client ID');
  if(!clientSecret)return bad('GOOGLE_CLIENT_SECRET is missing');
  if(!redirect)return bad('GMAIL_REDIRECT_URI is missing');
  let uri:URL;try{uri=new URL(redirect);}catch{return bad('GMAIL_REDIRECT_URI is not a valid URL');}
  if(uri.protocol!=='https:'||uri.pathname!==callbackPath||uri.search||uri.hash||uri.username||uri.password)return bad('GMAIL_REDIRECT_URI must be an exact HTTPS /api/gmail/callback URL');
  if(!encodedKey||!/^[A-Za-z0-9+/_-]{43}=?$/.test(encodedKey))return bad('GMAIL_TOKEN_ENCRYPTION_KEY must be a Base64-encoded 32-byte random key');
  const encryptionKey=Buffer.from(encodedKey,'base64');
  if(encryptionKey.length!==32)return bad('GMAIL_TOKEN_ENCRYPTION_KEY must decode to 32 bytes');
  return {clientId,clientSecret,redirect,uri,encryptionKey};
}
// On Vercel, the externally accessed HTTPS host is carried by the proxy headers.
export function matchesCallbackOrigin(req:Request,uri:URL){
  if(new URL(req.url).origin===uri.origin)return true;
  const expected=uri.host.toLowerCase();
  const host=req.headers.get('host')?.toLowerCase();
  const proto=req.headers.get('x-forwarded-proto')?.toLowerCase();
  // Require the production HTTPS host, never a hostname taken from OAuth input.
  return host===expected&&proto==='https';
}
export function seal(value:unknown,aad:string){
  const iv=randomBytes(12);const cipher=createCipheriv('aes-256-gcm',configuration().encryptionKey,iv);
  cipher.setAAD(Buffer.from(aad));
  return [iv.toString('base64url'),Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]).toString('base64url'),cipher.getAuthTag().toString('base64url')].join('.');
}
export function unseal(token:string,aad:string):unknown{
  const parts=token.split('.');if(parts.length!==3)throw new Error('Invalid encrypted value');
  const [iv,encrypted,tag]=parts.map(x=>Buffer.from(x,'base64url'));
  const decipher=createDecipheriv('aes-256-gcm',configuration().encryptionKey,iv);
  decipher.setAAD(Buffer.from(aad));decipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([decipher.update(encrypted),decipher.final()]).toString('utf8'));
}
export function equals(a:string,b:string){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
export function oauthStart(auth:string,userId:string){
  const cfg=configuration(),state=randomBytes(32).toString('base64url'),verifier=randomBytes(48).toString('base64url');
  const cookie=seal({state,verifier,auth,userId,expiresAt:Date.now()+600000},'oauth-state');
  if(cookie.length>3700)throw new ApiError(400,'Session is too large; sign in again');
  const url=new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search=new URLSearchParams({client_id:cfg.clientId,redirect_uri:cfg.redirect,response_type:'code',scope,access_type:'offline',prompt:'consent select_account',state,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'}).toString();
  return {url:url.toString(),cookie};
}
export const pendingSchema=z.object({state:z.string(),verifier:z.string(),auth:z.string(),userId:z.string(),expiresAt:z.number()});
const credentialsSchema=z.object({refreshToken:z.string().min(1),email:z.string().email()});
export type Credentials=z.infer<typeof credentialsSchema>;
export async function connection(c:Context){
  const r=await rest(c,'tifany_gmail_connections?user_id=eq.'+encodeURIComponent(c.user.id)+'&select=encrypted_credentials');
  if(!r.ok)throw new ApiError(502,'Unable to check Gmail connection');
  const rows=await r.json() as {encrypted_credentials:string}[];
  if(!rows[0])return null;
  try{return credentialsSchema.parse(unseal(rows[0].encrypted_credentials,'gmail:'+c.user.id));}catch{throw new ApiError(409,'Stored Gmail connection cannot be opened. Disconnect and reconnect.');}
}
export async function googleToken(params:Record<string,string>){
  const cfg=configuration();
  const r=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({...params,client_id:cfg.clientId,client_secret:cfg.clientSecret}),cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw new ApiError(r.status===400||r.status===401?409:502,'Gmail authorization expired or failed. Reconnect Gmail.');
  const t=z.object({access_token:z.string(),refresh_token:z.string().optional(),scope:z.string().optional()}).parse(await r.json());
  if(t.scope&&!t.scope.split(' ').includes(scope))throw new ApiError(403,'Gmail read permission was not granted');
  return t;
}
export async function googleRead<T>(access:string,path:string){
  const r=await fetch('https://gmail.googleapis.com/gmail/v1/users/me/'+path,{headers:{Authorization:'Bearer '+access},cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw new ApiError(r.status===401||r.status===403?409:502,'Unable to read Gmail. Check permissions or reconnect.');
  return await r.json() as T;
}
export async function saveConnection(c:Context,credentials:Credentials){
  const r=await rest(c,'tifany_gmail_connections',{method:'POST',body:JSON.stringify({user_id:c.user.id,encrypted_credentials:seal(credentials,'gmail:'+c.user.id)})});
  if(!r.ok)throw new ApiError(502,'Unable to save Gmail connection');
}
export async function revoke(refreshToken:string){
  try{const r=await fetch('https://oauth2.googleapis.com/revoke',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({token:refreshToken}),cache:'no-store',signal:AbortSignal.timeout(10000)});return r.ok;}catch{return false;}
}
export async function accessFor(c:Context){
  const connectionData=await connection(c);if(!connectionData)throw new ApiError(409,'Connect Gmail first');
  const token=await googleToken({refresh_token:connectionData.refreshToken,grant_type:'refresh_token'});
  return {access:token.access_token,email:connectionData.email};
}
type GmailMessage={id:string;snippet?:string;labelIds?:string[];internalDate?:string;payload?:{headers?:{name:string,value:string}[]}};
export function messageDetails(m:GmailMessage){
  const header=(name:string)=>m.payload?.headers?.find(h=>h.name.toLowerCase()===name.toLowerCase())?.value||'';
  return {id:m.id,subject:header('Subject').slice(0,300)||'(No subject)',from:header('From').slice(0,300),date:header('Date').slice(0,100),snippet:(m.snippet||'').slice(0,2000)};
}
export async function inbox(access:string,subscriptions=false){
  const query=subscriptions?'newer_than:365d {subscription renewal "auto-renew" "free trial" "membership renewal" unsubscribe}':'newer_than:30d';
  const q=new URLSearchParams({labelIds:'INBOX',maxResults:'10',q:query});
  const result=await googleRead<{messages?:{id:string}[]}>(access,'messages?'+q);
  return Promise.all((result.messages||[]).slice(0,10).map(async m=>{
    const p=new URLSearchParams({format:'metadata',fields:'id,payload(headers),labelIds'});
    p.append('metadataHeaders','Subject');p.append('metadataHeaders','From');p.append('metadataHeaders','Date');
    const {snippet,...details}=messageDetails(await googleRead<GmailMessage>(access,'messages/'+encodeURIComponent(m.id)+'?'+p));return details;
  }));
}
export async function selectedMessage(access:string,id:string){
  const p=new URLSearchParams({format:'full',fields:'id,snippet,labelIds,payload(headers)'});
  const m=await googleRead<GmailMessage>(access,'messages/'+encodeURIComponent(id)+'?'+p);
  if(!m.labelIds?.includes('INBOX'))throw new ApiError(400,'Select a message currently in your inbox');
  return messageDetails(m);
}
export function sourceKey(email:string,id:string){
  return createHash('sha256').update(email.toLowerCase()+'\0'+id).digest('hex');
}
