import {simulateDelivery} from './resend.js';
import {paymentHold} from './store.js';
import {receiptEmail} from '../public/launch.mjs';

// An optional service binding must deduplicate on the supplied key.
// No binding or delivery flag is included in this preview.
export async function notifyReceipt(env,event,session,key,pi){
  const simulate=env.RECEIPT_DELIVERY==='resend-test';
  if((!simulate && env.RECEIPT_DELIVERY!=='sandbox') || env.CHECKOUT_MODE!=='sandbox')return;
  if(!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)||event.livemode!==false||
     session.livemode!==false||session.status!=='complete'||session.payment_status!=='paid'||
     session.metadata?.product!=='applyscore-v12'||session.amount_total!==999||
     session.currency!=='usd'||session.mode!=='payment')return;
  const email=session.customer_details?.email;
  if(typeof email!=='string'||!/^[a-z0-9._+-]{1,64}@example\.com$/i.test(email))return;
  if(await paymentHold(env.DB,key,pi))return;
  // One active worker per session. The adapter must also deduplicate if an
  // acknowledgement is lost after acceptance, before this worker records it.
  const token=crypto.randomUUID();
  const claimed=await env.DB.prepare(`INSERT INTO receipt_delivery VALUES (?,'sending',unixepoch(),1,?)
    ON CONFLICT(session_digest) DO UPDATE SET state='sending',changed=unixepoch(),
    attempts=receipt_delivery.attempts+1,lease=excluded.lease
    WHERE receipt_delivery.state='retry' OR
      (receipt_delivery.state='sending' AND receipt_delivery.changed<unixepoch()-90)
    RETURNING attempts`).bind(key,token).first();
  if(!claimed){
    const row=await env.DB.prepare('SELECT state FROM receipt_delivery WHERE session_digest=?').bind(key).first();
    if(row?.state==='accepted')return;
    throw Error('Delivery already in progress');
  }
  const finish=state=>env.DB.prepare(`UPDATE receipt_delivery SET state=?,changed=unixepoch(),lease=NULL
    WHERE session_digest=? AND lease=?`).bind(state,key,token).run();
  try{
    if(await paymentHold(env.DB,key,pi)){await finish('retry');return}
    if(simulate)await simulateDelivery(env,key);
    else {
      const response=await env.RECEIPT_MAIL.fetch('https://receipt.internal/preview',{
        method:'POST',redirect:'manual',headers:{'Content-Type':'application/json','Idempotency-Key':key},
        body:JSON.stringify({to:email,message:receiptEmail()})
      });
      if(!response.ok)throw Error('Receipt service unavailable');
    }
    await finish('accepted');
  }catch{
    await finish('retry');
    throw Error('Receipt delivery needs retry');
  }
}
