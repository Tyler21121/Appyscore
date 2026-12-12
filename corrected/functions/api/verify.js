import {json,hex,stripe,endpoint,sessionId,hash as digest,paid} from './_shared.js';

export const onRequestPost=endpoint(async ({id,secret,hash},origin,env)=>{
  if(!sessionId(id)||!hex(secret)) return json({error:'INPUT'},400);
  const s=await stripe(env,'/'+id);
  if(s.failure==="MISSING") return json({paid:false,missing:true});
  if(s.failure) return json({error:s.failure},502);
  return json({paid:s.id===id && s.livemode===false && paid(s,hash,await digest(secret))});
});
