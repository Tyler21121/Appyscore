import {record,checkoutConflict} from '../../lib/store.js';
import {hash as digest} from './_shared.js';
import {json,hex,stripe,endpoint,sessionId,priceId,matchesPrice} from './_shared.js';

export const onRequestPost=endpoint(async ({hash,binding},origin,env)=>{
  if(!hex(binding)) return json({error:'INPUT'},400);
  if((env.CHECKOUT_MODE ?? 'sandbox') !== 'sandbox') return json({error:'PAUSED'},503);
  const price=env.STRIPE_PRICE_ID;
  if(!priceId(price)) return json({error:'PRICE_CONFIG'},503);
  if(env.DB){
    try{
      // Validate the view and its dependencies before creating a payable session.
      await env.DB.prepare('SELECT state FROM dispute_queue WHERE intent_digest=? LIMIT 0').bind('').first();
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
