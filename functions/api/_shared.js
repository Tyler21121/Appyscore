import {sharedLimit} from '../../lib/store.js';
import {throttle} from '../../lib/throttle.js';
// Do not pass request data, provider text, payment IDs or addresses to the logger.
const categories=new Set(['STORE','CONFIG','WEBHOOK_CONFIG','HANDLER','TEST_KEY','PRICE_CONFIG',
  'SITE_ORIGIN','RETRY','AUTH','PERMISSION','PRICE','PARAMETERS','PRICE_MISMATCH','SESSION',
  'RATE_LIMIT','TRANSPORT','TIMEOUT','UPSTREAM_OTHER','UPSTREAM_5XX','RESPONSE','CHARGE_PENDING']);
export function json(data,status=200){
  if(status>=500){
    const code=categories.has(data?.error)?data.error:'OTHER';
    try{console.error('ApplyScore payment service',status,code)}catch{}
  }
  return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store',
  'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
  'Cross-Origin-Resource-Policy':'same-origin',"Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'" }});
}
export const hex=s=>
  typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
export const sessionId=id=>typeof id==='string' && /^cs_test_[A-Za-z0-9]+$/.test(id);

export function endpoint(action,route){
  return async ({request,env})=>{
    let origin;
    try {
      const raw=env.SITE_ORIGIN.trim();
      const u=new URL(raw);
      if(u.protocol!=='https:' || u.username || u.password || u.pathname!=='/' ||
         u.search || u.hash) throw Error();
      origin=u.origin;
    } catch {return json({error:'SITE_ORIGIN'},503)}
    if(new URL(request.url).origin!==origin || request.headers.get('Origin')!==origin)
      return json({error:'ORIGIN'},403);
    if(request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/json')
      return json({error:'JSON'},415);
    if(!/^sk_test_[a-zA-Z0-9]+$/.test(env.STRIPE_SECRET_KEY||''))
      return json({error:'TEST_KEY'},503);
    if(route){
      const client=await hash(request.headers.get('CF-Connecting-IP') || 'unknown');
      let retry;
      try{
        if(env.REQUIRE_DB && env.REQUIRE_DB!=='false' && !env.DB)throw Error();
        retry=env.DB?await sharedLimit(env.DB,client,route):throttle(client,route);
      }catch{return json({error:'STORE'},503)}
      if(retry){
        const response=json({error:'THROTTLED'},429);
        response.headers.set('Retry-After',String(retry));
        return response;
      }
    }
    let data;
    try {
      const reader=request.body.getReader();
      const decoder=new TextDecoder();
      let raw='',size=0;
      for(;;){
        const {value,done}=await reader.read();
        if(done)break;
        if((size+=value.length)>65536){
          await reader.cancel();
          return json({error:'SIZE'},413);
        }
        raw+=decoder.decode(value,{stream:true});
      }
      data=JSON.parse(raw+decoder.decode());
      if(!data || !hex(data.hash)) throw Error();
    } catch {return json({error:'INPUT'},400)}
    try {return await action(data,origin,env)}
    catch {return json({error:'HANDLER'},500)}
  };
}

export async function stripe(env,path,body){
  // Never log headers, request bodies, session URLs, or raw provider errors.
  let stage='REQUEST_SETUP', timer, controller;
  try {
    controller=new AbortController();
    timer=setTimeout(()=>controller.abort(),12000);
    const options={
      method:body?'POST':'GET', redirect:'manual', signal:controller.signal,
      headers:{Authorization:'Bearer '+env.STRIPE_SECRET_KEY,
        ...(body?{'Idempotency-Key':'as16-'+await hash(body),'Content-Type':'application/x-www-form-urlencoded'}:{})},
      body:body?new URLSearchParams(body).toString():undefined
    };
    stage='TRANSPORT';
    const r=await fetch('https://api.stripe.com/v1/checkout/sessions'+path,options);
    stage='RESPONSE';
    // Older Workers reject redirect mode error. Never follow a Stripe redirect.
    if(r.status>=300 && r.status<400) return {failure:'UPSTREAM_OTHER'};
    if(!body && r.status===404) return {failure:'MISSING'};
    if(!r.ok){
      const error=(await r.json().catch(()=>null))?.error;
      const failure=({401:'AUTH',403:'PERMISSION',429:'RATE_LIMIT'})[r.status] ||
        (body && (r.status===404 || error?.param==='line_items[0][price]')?'PRICE':
          r.status===400?'PARAMETERS':r.status>=500?'UPSTREAM_5XX':'UPSTREAM_OTHER');
      return {failure};
    }
    const data=await r.json();
    if(!data || typeof data!=='object' || Array.isArray(data) || 'failure' in data)
      return {failure:'RESPONSE'};
    return data;
  } catch {
    return {failure:controller?.signal?.aborted?'TIMEOUT':stage};
  } finally {
    if(timer!==undefined) clearTimeout(timer);
  }
}
export async function hash(value){
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value))))]
    .map(x=>x.toString(16).padStart(2,'0')).join('');
}
export function paid(s,hash,binding){return s.status==='complete'&&s.payment_status==='paid'&&s.mode==='payment'&&s.amount_total===999&&s.currency==='usd'&&s.metadata?.report_hash===hash&&s.metadata?.binding===binding&&['applyscore-v11','applyscore-v12'].includes(s.metadata?.product);}

export const priceId=value=>typeof value==='string' && /^price_[A-Za-z0-9]+$/.test(value);

// Compare Stripe's expanded line item with the server-selected price.
export function matchesPrice(session,expected){
  const items=session.line_items;
  const item=items?.data?.[0];
  return priceId(expected) && items?.has_more===false && items.data.length===1 &&
    item?.quantity===1 && item.price?.id===expected && item.price.type==='one_time' &&
    item.price.currency==='usd' && item.price.unit_amount===999 &&
    session.mode==='payment' && session.currency==='usd' && session.amount_total===999;
}
