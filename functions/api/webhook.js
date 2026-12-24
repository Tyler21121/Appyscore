import {notifyReceipt} from '../../lib/mail.js';
import {json,hash,sessionId,hex} from './_shared.js';
const checkout=new Set(['checkout.session.completed','checkout.session.expired',
  'checkout.session.async_payment_succeeded','checkout.session.async_payment_failed']);
const charges=new Set(['charge.refunded','charge.dispute.created','charge.dispute.closed']);
const bytes=new TextEncoder();
async function authentic(raw,header,secret){
  const parts=header.split(',').map(x=>x.trim());
  const t=parts.find(x=>x.startsWith('t='))?.slice(2);
  if(!/^\d{10}$/.test(t)||Math.abs(Date.now()/1000-Number(t))>300)return false;
  const key=await crypto.subtle.importKey('raw',bytes.encode(secret),
    {name:'HMAC',hash:'SHA-256'},false,['verify']);
  const prefix=bytes.encode(t+'.');
  const signed=new Uint8Array(prefix.length+raw.length);
  signed.set(prefix);signed.set(raw,prefix.length);
  for(const entry of parts){
    if(!entry.startsWith('v1=')||!hex(entry.slice(3)))continue;
    const sig=Uint8Array.from(entry.slice(3).match(/../g),s=>parseInt(s,16));
    if(await crypto.subtle.verify('HMAC',key,sig,signed))return true;
  }
  return false;
}
export async function onRequestPost({request,env}){
  const secret=env.STRIPE_WEBHOOK_SECRET;
  if(!env.DB||!secret?.startsWith('whsec_'))return json({error:'CONFIG'},503);
  const header=request.headers.get('Stripe-Signature');
  if(!header||header.length>2048||!request.body)return json({error:'SIGNATURE'},400);
  try{
    const reader=request.body.getReader(),buffer=new Uint8Array(262144);
    let size=0;
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      if(size+value.length>buffer.length){await reader.cancel();return json({error:'SIZE'},413)}
      buffer.set(value,size);size+=value.length;
    }
    const raw=buffer.subarray(0,size);
    if(!await authentic(raw,header,secret))return json({error:'SIGNATURE'},400);
    let event;
    try{event=JSON.parse(new TextDecoder().decode(raw))}catch{return json({error:'FORMAT'},400)}
    if(event?.livemode!==false||!/^evt_[a-zA-Z0-9]+$/.test(event.id)||
       !Number.isSafeInteger(event.created))return json({error:'EVENT'},400);
    const obj=event.data?.object;
    const isSession=checkout.has(event.type);
    if(!isSession&&!charges.has(event.type))return json({ignored:true});
    if(obj?.livemode!==false)return json({error:'MODE'},400);
    if(isSession&&(!sessionId(obj.id)||obj.metadata?.product!=='applyscore-v12'))
      return json({ignored:true});
    const intent=obj.payment_intent?.id??obj.payment_intent;
    const pi=typeof intent==='string'&&/^pi_[a-zA-Z0-9]+$/.test(intent)?await hash(intent):null;
    if(!isSession&&!pi)return json({ignored:true});
    const sid=isSession?await hash(obj.id):null;
    const db=env.DB;
    // Use only the authenticated Stripe snapshot and local configuration.
    // Charges have no Checkout return URL. Keep early refund/dispute evidence.
    if(isSession){
      const expected=new URL(env.SITE_ORIGIN ?? request.url);
      if(expected.protocol!=='https:' || expected.username || expected.password ||
         expected.origin!==new URL(request.url).origin)
        return json({error:'SITE_ORIGIN'},503);
      if(obj.success_url!=null){
        if(obj.success_url!==expected.origin+'/?payment=success')
          return json({ignored:true});
      }else{
        // An older snapshot without a return URL needs an existing local order.
        const local=await db.prepare('SELECT 1 AS found FROM orders WHERE session_digest=?')
          .bind(sid).first();
        if(!local)return json({error:'RETRY'},503);
      }
    }
    const eventKey=await hash(event.id);
    const insert=db.prepare(`INSERT INTO notices VALUES(?,?,?,?,?)
      ON CONFLICT(event_digest) DO NOTHING`).bind(eventKey,event.type,event.created,sid,pi);
    if(event.type.startsWith('charge.dispute.')&&typeof obj.id==='string'&&/^dp_[A-Za-z0-9]+$/.test(obj.id)){
      const outcome=event.type==='charge.dispute.created'?'open':
        ['won','lost'].includes(obj.status)?obj.status:'unknown';
      await db.batch([insert,db.prepare(
        'INSERT INTO dispute_events VALUES(?,?,?) ON CONFLICT(event_digest) DO NOTHING')
        .bind(eventKey,await hash(obj.id),outcome)]);
    }else if(sid&&pi)await db.batch([insert,db.prepare(
      'UPDATE orders SET intent_digest=COALESCE(intent_digest,?) WHERE session_digest=?').bind(pi,sid)]);
    else await insert.run();
    if(sid)await notifyReceipt(env,event,obj,sid,pi);
    return json({received:true});
  }catch{return json({error:'RETRY'},503)}
}
