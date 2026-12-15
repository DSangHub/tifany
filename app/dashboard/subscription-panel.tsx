'use client';
import {useState} from 'react';
export type SubscriptionStatus='review'|'pending'|'cancelled'|'keep';
type Renewal={id:string;kind:string;title:string;body:string;subscription_status?:SubscriptionStatus};
const labels:Record<SubscriptionStatus,string>={review:'Needs review',pending:'Cancellation in progress',cancelled:'Marked cancelled / unsubscribed',keep:'Keeping'};
export default function SubscriptionPanel({tifs,token,onUpdate}:{tifs:Renewal[];token:string;onUpdate:(id:string,status:SubscriptionStatus)=>void}){
 const [active,A]=useState<string|null>(null),[method,M]=useState<'paid'|'email'>('paid'),[confirmed,C]=useState(false),[busy,B]=useState(false),[message,F]=useState(''),[history,H]=useState(false);
 const renewals=tifs.filter(t=>t.kind==='RENEWAL');
 const open=renewals.filter(t=>!['cancelled','keep'].includes(t.subscription_status||'review'));
 const closed=renewals.filter(t=>['cancelled','keep'].includes(t.subscription_status||'review'));
 const current=renewals.find(t=>t.id===active);
 async function change(id:string,status:SubscriptionStatus){
   B(true);F('');
   try{
     const r=await fetch('/api/ai/tifs',{method:'PATCH',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({id,subscription_status:status})});
     const j=await r.json();if(!r.ok)throw Error(j.error||'Unable to save subscription status');
     onUpdate(id,j.subscription_status);
     F(status==='cancelled'?'Marked cancelled or unsubscribed by you.':status==='pending'?'Cancellation marked in progress.':status==='keep'?'Marked as keeping.':'Moved back to review.');
     if(status!=='pending'){A(null);C(false);}
   }catch(e){F(e instanceof Error?e.message:'Unable to save subscription status');}finally{B(false)}
 }
 function review(id:string){A(id);M('paid');C(false);F('');}
 function item(t:Renewal){
   const status=t.subscription_status||'review';
   return <article key={t.id} className="card orange" style={{marginTop:12}}>
     <small>{labels[status]}</small><h3>{t.title}</h3><p>{t.body}</p>
     <div className="gmail-actions">
       {status==='review'||status==='pending'?<><button type="button" disabled={busy} onClick={()=>review(t.id)}>{status==='pending'?'Continue cancellation':'Cancel or unsubscribe'}</button><button type="button" disabled={busy} onClick={()=>change(t.id,'keep')}>Keep</button></>:<button type="button" disabled={busy} onClick={()=>change(t.id,'review')}>Move back to review</button>}
     </div>
   </article>;
 }
 return <section className="connect subscription-panel" id="subscriptions" aria-label="Manage subscriptions">
   <h2>Cancel unwanted subscriptions</h2>
   <p>Review possible subscriptions, recurring charges, free trials and mailing lists found in your Tifs. You decide which to keep.</p>
   <p><b>{open.length}</b> to review or cancel · <b>{closed.length}</b> reviewed</p>
   {open.length===0?<p>No open subscription alerts. <a href="#gmail-connections">Find subscription emails</a> or generate a Tif from a renewal notice below.</p>:open.map(item)}
   {current&&<div style={{border:'1px solid #d9ccee',borderRadius:12,padding:16,marginTop:16}} aria-label="Cancellation checklist">
     <h3>Review: {current.title}</h3>
     <p>Verify the provider and whether this is a paid subscription or an email mailing list. Tifany does not cancel services or change your Gmail inbox.</p>
     <fieldset style={{border:0,padding:0}}>
       <legend>Subscription type</legend>
       <label className="switch"><input type="radio" name="cancellation-type" checked={method==='paid'} onChange={()=>{M('paid');C(false)}}/> Paid subscription or free trial</label>
       <label className="switch"><input type="radio" name="cancellation-type" checked={method==='email'} onChange={()=>{M('email');C(false)}}/> Newsletter or promotional email</label>
     </fieldset>
     {method==='paid'?<>
       <ol><li>Open the official provider account, not a link from an unfamiliar email.</li><li>Find billing or subscription settings, review the next renewal, and choose cancel or turn off auto-renewal.</li><li>Save the provider's confirmation or cancellation receipt.</li></ol>
       <p><a href="https://support.apple.com/en-us/118428" target="_blank" rel="noopener noreferrer">Apple subscriptions</a> · <a href="https://play.google.com/store/account/subscriptions" target="_blank" rel="noopener noreferrer">Google Play subscriptions</a></p>
       <p>For a direct subscription, use the service's own website or contact its support. Deleting an app or an email does not stop billing.</p>
     </>:<>
       <ol><li>Open the original message in Gmail or visit the sender's official website.</li><li>Use Gmail's unsubscribe control if available. For suspicious email, report spam instead of following links.</li><li>Keep any unsubscribe confirmation.</li></ol>
       <p><a href="https://mail.google.com/" target="_blank" rel="noopener noreferrer">Open Gmail</a> · <a href="https://support.google.com/mail/answer/15621070" target="_blank" rel="noopener noreferrer">Gmail subscription help</a></p>
       <p>Unsubscribing from emails does not cancel a separate paid subscription.</p>
     </>}
     <label className="switch"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>C(e.target.checked)}/> I have completed the cancellation or unsubscribe request with the provider.</label>
     <div className="gmail-actions">
       <button type="button" disabled={busy||!confirmed} onClick={()=>change(current.id,'cancelled')}>Mark cancelled / unsubscribed</button>
       <button type="button" disabled={busy} onClick={()=>change(current.id,'pending')}>Save as in progress</button>
       <button type="button" disabled={busy} onClick={()=>{A(null);C(false)}}>Close checklist</button>
     </div>
   </div>}
   {closed.length>0&&<div style={{marginTop:16}}><button type="button" onClick={()=>H(!history)} aria-expanded={history}>{history?'Hide':'Show'} reviewed subscriptions ({closed.length})</button>{history&&closed.map(item)}</div>}
   {message&&<p role="status">{message}</p>}
 </section>;
}
