'use client';
import {useEffect,useState} from 'react';
type Entry={id:string;subject:string;from:string;date:string};
export default function GmailPanel({token,reload,suggestions}:{token:string;reload:()=>Promise<void>;suggestions:boolean}){
 const [configured,C]=useState(false),[connected,K]=useState(false),[ready,R]=useState(false),[entries,E]=useState<Entry[]>([]),[selected,S]=useState(''),[consent,A]=useState(false),[busy,B]=useState(false),[status,F]=useState(''),[confirmDelete,D]=useState(false),[loaded,L]=useState(false),[subscriptionSearch,SS]=useState(false);
 const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
 useEffect(()=>{let active=true;fetch('/api/gmail',{headers:{Authorization:'Bearer '+token},cache:'no-store'}).then(async r=>{const j=await r.json();if(!r.ok)throw Error(j.error);if(active){C(j.configured);K(j.connected);R(true)}}).catch(e=>{if(active)F(e instanceof Error?e.message:'Unable to check Gmail')});return()=>{active=false}},[token]);
 async function action(payload:Record<string,unknown>){
   B(true);F('');
   try{const r=await fetch('/api/gmail',{method:'POST',headers,body:JSON.stringify(payload)});const j=await r.json();if(!r.ok)throw Error(j.error);
     if(payload.action==='connect'){sessionStorage.setItem('tifany_oauth_return',token);window.location.assign(j.url);return;}
     if(payload.action==='list'||payload.action==='list-renewals'){E(j.messages);L(true);SS(payload.action==='list-renewals');S('');A(false);}
     if(payload.action==='analyze'){F('Tif generated and saved.');A(false);S('');await reload();}
     if(payload.action==='disconnect'){K(false);E([]);S('');A(false);L(false);F(j.revoked?'Gmail disconnected and access revoked.':'Gmail disconnected locally. Review and revoke remaining Tifany access in your Google Account if needed.');}
     if(payload.action==='delete-tifs'){D(false);F('Gmail-derived Tifs deleted.');await reload();}
   }catch(e){F(e instanceof Error?e.message:'Gmail request failed');}finally{B(false);}
 }
 return <section className="connect gmail-panel" id="gmail-connections">
   <h2>Gmail connections</h2>
   <p>Connect your Gmail inbox securely. Tifany cannot send, delete, or alter email.</p>
   {!ready&&!status&&<p>Checking connection…</p>}
   {ready&&!configured&&<p>Gmail setup is not complete. Contact the Tifany administrator.</p>}
   {ready&&<div className="gmail-actions">{connected?<><b>Gmail connected · Read only</b><button type="button" disabled={busy||!configured} onClick={()=>action({action:'list'})}>Find recent emails</button><button type="button" disabled={busy||!configured} onClick={()=>action({action:'list-renewals'})}>Find subscription emails</button><button type="button" disabled={busy} onClick={()=>action({action:'disconnect'})}>Disconnect Gmail</button></>:<button type="button" disabled={!configured||busy} onClick={()=>action({action:'connect'})}>Connect Gmail</button>}</div>}
   {connected&&loaded&&<div><h3>{subscriptionSearch?'Possible subscription emails':'Recent inbox emails'}</h3>{subscriptionSearch&&<p>Up to 10 inbox matches from the last year. These are keyword matches, not confirmed active subscriptions. Select relevant messages to generate renewal Tifs for review.</p>}<p>Choose a message to create a Tif from its subject, date and short preview. No full message or attachment is sent.</p>
     {entries.length===0?<p>No recent messages found.</p>:<div className="gmail-entries">{entries.map(m=><label key={m.id} className="gmail-entry"><input type="radio" name="gmail-message" checked={selected===m.id} disabled={busy} onChange={()=>{S(m.id);A(false)}}/><span><b>{m.subject}</b><small>{m.from} {m.date}</small></span></label>)}</div>}
     {selected&&<><label className="switch"><input type="checkbox" checked={consent} disabled={busy} onChange={e=>A(e.target.checked)}/> I agree to send this email's subject, date and short preview to OpenAI to create a private Tif. I will not select messages containing passwords, login codes or sensitive personal information.</label><button type="button" disabled={busy||!consent} onClick={()=>action({action:'analyze',id:selected,consent:true,suggestions})}>Generate Tif from email</button><p>Uses one of your 10 daily AI analyses. Saved Tifs remain available after disconnecting.</p></>}
   </div>}
   <div className="gmail-actions"><button type="button" disabled={busy} onClick={()=>D(!confirmDelete)}>Delete Gmail-derived Tifs</button>
     {confirmDelete&&<><span>Delete all saved Tifs generated from Gmail and their subscription review statuses? Your emails and manually generated Tifs will not be affected.</span><button type="button" disabled={busy} onClick={()=>action({action:'delete-tifs'})}>Confirm deletion</button></>}
   </div>
   <p><a href="https://myaccount.google.com/connections" target="_blank" rel="noreferrer">Manage Google access</a> · <a href="/privacy">Gmail data and privacy</a></p>
   {busy&&<p role="status">Working…</p>}{status&&<p role="status">{status}</p>}
 </section>
}
