import {record,checkoutConflict} from '../../lib/store.js';
import {hash as digest} from './_shared.js';
import {json,hex,stripe,endpoint,sessionId,priceId,matchesPrice} from './_shared.js';

export const onRequestPost=endpoint(async ({hash,binding},origin,env)=>{
  if(!hex(binding)) return json({error:'INPUT'},400);
  if((env.CHECKOUT_MODE ?? 'sandbox') !== 'sandbox') return json({error:'PAUSED'},503);
  const price=env.STRIPE_PRICE_ID;
  if(!priceId(price)) return json({error:'PRICE_CONFIG'},503);
  if(env.REQUIRE_DB && env.REQUIRE_DB!=='false' &&
     !/^whsec_[^\s]+$/.test(env.STRIPE_WEBHOOK_SECRET||''))return json({error:'WEBHOOK_CONFIG'},503);
  if(env.DB){
    try{
      // Compile a zero-row query against the columns used for fulfillment.
      // Do not read customer records or run migrations during checkout.
      const mail=['sandbox','resend-test'].includes(env.RECEIPT_DELIVERY);
      const optional=mail?', d.state,d.changed,d.attempts,d.lease':'';
      const join=mail?' LEFT JOIN receipt_delivery d ON d.session_digest=o.session_digest':'';
      await env.DB.prepare(`SELECT o.created,o.amount,o.currency,o.verified_at,o.blocked_at,
        n.occurred,n.kind,n.intent_digest,q.state${optional}
        FROM orders o LEFT JOIN notices n ON n.session_digest=o.session_digest
        LEFT JOIN dispute_queue q ON q.intent_digest=o.intent_digest${join}
        WHERE o.session_digest=? LIMIT 0`).bind('').first();
    }catch{return json({error:'STORE'},503)}
  }
  const s=await stripe(env,'',{
    // Stripe Checkout collects the email. Use Stripe's Successful payments
    // setting for payment receipts. Never accept a client-supplied recipient.
    mode:'payment',
    'branding_settings[display_name]':'ApplyScore',
    // Managed Payments conflicts with the card allowlist. Override only this test session.
    'managed_payments[enabled]':'false',
    'allowed_payment_method_types[0]':'card',
    'line_items[0][price]':price,
    'expand[0]':'line_items',
    'adaptive_pricing[enabled]':'false',
    'metadata[price_id]':price,
    'line_items[0][quantity]':'1',
    'metadata[report_hash]':hash,
    'metadata[binding]':binding,
    'metadata[product]':'applyscore-v12',
    success_url:origin+'/?payment=success',
    cancel_url:origin+'/?payment=cancel'
  });
  if(s.failure) return json({error:s.failure},502);
  if(s.livemode!==false || !sessionId(s.id) || typeof s.url!=='string' ||
     !s.url.startsWith('https://checkout.stripe.com/'))
    return json({error:'SESSION'},502);
  if(!matchesPrice(s,price)) return json({error:'PRICE_MISMATCH'},502);
  if(s.status!=='open'||s.payment_status!=='unpaid'||
     s.metadata?.binding!==binding||s.metadata.report_hash!==hash||
     s.metadata.product!=='applyscore-v12'||s.metadata.price_id!==price)
    return json({error:'SESSION'},502);
  if(env.DB){
    try{
      const sid=await digest(s.id);
      await record(env.DB,sid);
      if(await checkoutConflict(env.DB,sid,null,true))return json({error:'REVIEW'},409);
    }catch{return json({error:'STORE'},503)}
  }
  return json({url:s.url,id:s.id});
},'checkout');
