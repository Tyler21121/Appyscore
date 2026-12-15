export const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
export const hex=s=>
  typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
export const sessionId=id=>typeof id==='string' && /^cs_test_[A-Za-z0-9]+$/.test(id);

export function endpoint(action){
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
    let data;
    try {
      data=await request.json();
      if(!data || !hex(data.hash)) throw Error();
    } catch {return json({error:'INPUT'},400)}
    try {return await action(data,origin,env)}
    catch {return json({error:'PROVIDER'},502)}
  };
}

export async function stripe(env,path,body){
  const r=await fetch('https://api.stripe.com/v1/checkout/sessions'+path,{
    method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(12000),
    headers:{Authorization:'Bearer '+env.STRIPE_SECRET_KEY,
      ...(body?{'Content-Type':'application/x-www-form-urlencoded'}:{})},
    body:body?new URLSearchParams(body):undefined
  });
  if(!body && r.status===404) return {failure:"MISSING"};
  if(!r.ok){
    const error=(await r.json().catch(()=>null))?.error;
    const failure=({401:'AUTH',403:'PERMISSION',429:'RATE_LIMIT'})[r.status] ||
      (body && (r.status===404 || error?.param==='line_items[0][price]')?'PRICE':
        r.status===400?'PARAMETERS':'PROVIDER');
    return {failure};
  }
  return r.json();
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
