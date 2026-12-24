import {hash} from './_shared.js';
import {run} from '../../operations/phase28/monitor.mjs';
import {receiptContent} from '../../public/launch.mjs';
const origin='https://phase19-launch-preview.appyscore.pages.dev';
const reply=(body,status=200,html=false)=>new Response(body,{status,headers:{
 'Content-Type':html?'text/html;charset=utf-8':'text/plain;charset=utf-8','Cache-Control':'no-store',
 'Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'none';form-action 'self';frame-ancestors 'none'"}});
export async function onRequest({request,env}){
 if(Date.now()>Date.parse('2026-12-24T09:15:00Z')||new URL(request.url).origin!==origin||
    new URL(env.SITE_ORIGIN).origin!==origin ||env.CHECKOUT_MODE!=='sandbox')return reply('Unavailable',404);
 if(request.method==='GET')return reply('<h1>ApplyScore sandbox owner drill</h1><form method="post" autocomplete="off"><label>Owner address <input type="email" name="owner" required></label><label>Drill code <input type="password" name="code" required></label><button>Send one test receipt and one monitor drill</button></form>',200,true);
 if(request.method!=='POST'||request.headers.get('Origin')!==origin||
    !request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded')||
    Number(request.headers.get('Content-Length'))>512)return reply('Request rejected',403);
 const data=new Uint8Array(512);let n=0;
 for await(const chunk of request.body){
  if(n+chunk.length>512)return reply('Size rejected',400);
  data.set(chunk,n);n+=chunk.length;
 }
 const form=new URLSearchParams(new TextDecoder().decode(data.subarray(0,n))),to=form.get('owner');
 if(await hash([to,form.get('code')])!=='3bdf7c7f6a316c3561400c25a2fa5c0efda4dd1219818281791d3856195a12d1')return reply('Request rejected',403);
 if(!env.RESEND_API_KEY||!env.DB)return reply('Missing binding',503);
 const row=await env.DB.prepare("SELECT COUNT(*) AS n FROM orders o JOIN notices n ON n.session_digest=o.session_digest WHERE o.amount=999 AND o.verified_at IS NOT NULL AND o.blocked_at IS NULL AND n.kind='checkout.session.completed' AND n.occurred=1798102168").first();
 if(row.n!==1)return reply('No unique verified test',409);
 async function send(kind,subject,text){
  try{
   const r=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'manual',
    signal:AbortSignal.timeout(7000),headers:{Authorization:'Bearer '+env.RESEND_API_KEY.trim(),
    'Content-Type':'application/json','User-Agent':'ApplyScore-Preview/2.9','Idempotency-Key':'as29-owner-drill-1224-'+kind},
    body:JSON.stringify({from:'ApplyScore <onboarding@resend.dev>',to:[to],subject,text})});
   return r.ok&&(await r.json()).id?'accepted':'rejected '+r.status;
  }catch{return 'unconfirmed'}
 }
 const receipt=await send('receipt','ApplyScore sandbox receipt | AS-29',receiptContent().text);
 let alert='unconfirmed',categories=[];
 try{await run({MODE:'applyscore-preview',MAIL_CHECK:'enabled',DB:env.DB,DRILL:'yes',ALERTS:{
  fetch:async(_,o)=>{categories=JSON.parse(o.body).alerts;
   alert=await send('alert','ApplyScore monitoring drill | AS-29','Sandbox test only. No money collected.\nChecks flagged during the drill — '+categories.join(', ')+'.\nReview unmatched events before launch. No customer data is included.');
   return {ok:alert==='accepted'};}}})}catch{}
 return reply('Matched one verified order and completion. Receipt '+receipt+'. Alert '+alert+'. Flags '+categories.join(', '));
}
