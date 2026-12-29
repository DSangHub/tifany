'use client';
import {useEffect,useState} from 'react';
type Forwarded={id:string;subject:string;preview:string;received_at:string};
type Data={address:string|null;enabled:boolean;messages:Forwarded[]};
export default function ForwardingPanel({token,reload,suggestions}:{token:string;reload:()=>Promise<void>;suggestions:boolean}){
 const [data,D]=useState<Data|null>(null),[status,S]=useState(''),[busy,B]=useState(false),[selected,E]=useState(''),[consent,C]=useState(false),[reset,SetReset]=useState(false);
 const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
 async function load(){
  const r=await fetch('/api/forwarding',{headers,cache:'no-store'});
  const j=await r.json();if(!r.ok)throw Error(j.error||'Inbox unavailable');D(j);
 }
 useEffect(()=>{let alive=true;fetch('/api/forwarding',{headers:{Authorization:'Bearer '+token},cache:'no-store'}).then(async r=>{const j=await r.json();if(!r.ok)throw Error(j.error);if(alive)D(j)}).catch(()=>{if(alive)S('Unable to load personal forwarding address. Please refresh.')});return()=>{alive=false}},[token]);
 async function refresh(){B(true);S('');try{await load()}catch(e){S(e instanceof Error?e.message:'Unable to refresh');}finally{B(false)}}
 async function action(payload:Record<string,unknown>){
  B(true);S('');
  try{const r=await fetch('/api/forwarding',{method:'POST',headers,body:JSON.stringify(payload)});const j=await r.json();if(!r.ok)throw Error(j.error);E('');C(false);SetReset(false);await load();if(payload.action==='analyze')await reload();S(payload.action==='analyze'?'Tif saved. Email preview cleared.':payload.action==='rotate'?'New address created. The old address is disabled.':'Email preview discarded.');}
  catch(e){S(e instanceof Error?e.message:'Request failed');}finally{B(false)}
 }
 async function copy(){if(!data?.address)return;try{await navigator.clipboard.writeText(data.address);S('Address copied.');}catch{S('Select and copy the address manually.');}}
 return <section className="connect" id="personal-forwarding">
  <h2>Forward emails to Tifany</h2><p>From any email app, use Forward and enter your personal Tifany address. Then review the message here.</p>
  {!data&&<p>Loading your address…</p>}
  {data&&<>{data.address?<><label>Your private forwarding address<input type="text" readOnly value={data.address} aria-label="Your private forwarding address" style={{width:'100%',fontSize:'0.9rem'}}/></label>{data.enabled?<div className="gmail-actions"><button type="button" onClick={copy} disabled={busy}>Copy address</button><button type="button" onClick={()=>SetReset(!reset)} disabled={busy}>Reset address</button></div>:<p><b>Receiving setup pending.</b> Your address is reserved but cannot receive mail yet.</p>}</>:<p>Your address is unavailable. Contact Tifany support.</p>}
    {reset&&<p>Resetting invalidates the old address. Existing pending emails stay in your inbox. <button type="button" disabled={busy} onClick={()=>action({action:'rotate'})}>Confirm reset</button></p>}
    <p>Keep the address private. Do not forward passwords, login codes, sensitive account details or attachments. Up to 20 forwarded messages per 24 hours and 50 pending messages; excess or oversized messages are not imported. Tifany saves short plain-text previews, not attachments.</p>
    <p><a href="/privacy#forwarded-email">Forwarded email privacy</a></p>
    <h3>Forwarded emails awaiting review</h3><button type="button" disabled={busy} onClick={refresh}>Refresh inbox</button>
    {data.messages.length===0?<p>No forwarded emails awaiting review.</p>:data.messages.map(m=><article className="connect" key={m.id}>
     <b>{m.subject}</b><p><small>{new Date(m.received_at).toLocaleString()}</small></p>
     <p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{m.preview}</p>
     <button type="button" disabled={busy} onClick={()=>{E(selected===m.id?'':m.id);C(false)}}>Review for AI</button>{' '}
     <button type="button" disabled={busy} onClick={()=>action({action:'discard',id:m.id})}>Discard preview</button>
     {selected===m.id&&<><label className="switch"><input type="checkbox" checked={consent} disabled={busy} onChange={e=>C(e.target.checked)}/> I have reviewed this preview and agree to send the subject, date and preview to OpenAI. It contains no passwords, codes or sensitive personal information.</label><button type="button" disabled={!consent||busy} onClick={()=>action({action:'analyze',id:m.id,consent:true,suggestions})}>Generate Tif from forwarded email</button></>}
    </article>)}
  </>}
  {busy&&<p role="status">Working…</p>}{status&&<p role="status">{status}</p>}
 </section>;
}
