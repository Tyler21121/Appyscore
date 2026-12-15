import {json,hex,stripe,endpoint,sessionId,hash as digest,paid,matchesPrice} from './_shared.js';

export const onRequestPost=endpoint(async ({id,secret,hash},origin,env)=>{
  if(!sessionId(id)||!hex(secret)) return json({error:'INPUT'},400);
  const s=await stripe(env,'/'+id+'?expand%5B%5D=line_items');
  if(s.failure==="MISSING") return json({paid:false,missing:true});
  if(s.failure) return json({error:s.failure},502);
  // Preserve older purchases even when the current catalog price changes.
  const validItem=s.metadata?.product==='applyscore-v11' ||
    matchesPrice(s,s.metadata?.price_id);
  return json({paid:validItem && s.id===id && s.livemode===false && paid(s,hash,await digest(secret))});
});
