import {paymentHold} from './store.js';
import {receiptEmail} from '../public/launch.mjs';

// An optional service binding must deduplicate on the supplied key.
// No binding or delivery flag is included in this preview.
export async function notifyReceipt(env,event,session,key,pi){
  if(env.RECEIPT_DELIVERY!=='sandbox' || env.CHECKOUT_MODE!=='sandbox')return;
  if(event.type!=='checkout.session.completed'||event.livemode!==false||
     session.livemode!==false||session.status!=='complete'||session.payment_status!=='paid'||
     session.metadata?.product!=='applyscore-v12'||session.amount_total!==999||
     session.currency!=='usd'||session.mode!=='payment')return;
  const email=session.customer_details?.email;
  if(typeof email!=='string'||!/^[a-z0-9._+-]{1,64}@example\.com$/i.test(email))return;
  if(await paymentHold(env.DB,key,pi))return;
  const response=await env.RECEIPT_MAIL.fetch('https://receipt.internal/preview',{
    method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':key},
    body:JSON.stringify({to:email,message:receiptEmail()})
  });
  if(!response.ok)throw Error('Receipt service unavailable');
}
