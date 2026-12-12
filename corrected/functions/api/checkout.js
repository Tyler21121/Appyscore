import {json,hex,stripe,endpoint,sessionId} from './_shared.js';

export const onRequestPost=endpoint(async ({hash,binding},origin,env)=>{
  if(!hex(binding)) return json({error:'INPUT'},400);
  const s=await stripe(env,'',{
    mode:'payment',
    'payment_method_types[0]':'card',
    'line_items[0][price_data][currency]':'usd',
    'line_items[0][price_data][unit_amount]':'999',
    'line_items[0][price_data][product_data][name]':'ApplyScore professional report',
    'line_items[0][quantity]':'1',
    'metadata[report_hash]':hash,
    'metadata[binding]':binding,
    'metadata[product]':'applyscore-v11',
    success_url:origin+'/?payment=success',
    cancel_url:origin+'/?payment=cancel'
  });
  if(s.failure) return json({error:s.failure},502);
  if(s.livemode!==false || !sessionId(s.id) || typeof s.url!=='string' ||
     !s.url.startsWith('https://checkout.stripe.com/'))
    return json({error:'SESSION'},502);
  return json({url:s.url,id:s.id});
});
