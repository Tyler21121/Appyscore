export const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
export const hex=s=>
  typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
export async function stripe(env,path,body){
  if(!env.STRIPE_SECRET_KEY)throw Error('Not configured');const r=await fetch('https://api.stripe.com/v1/'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+env.STRIPE_SECRET_KEY,...(body?{'Content-Type':'application/x-www-form-urlencoded'}:{})},body:body?new URLSearchParams(body):undefined});if(!r.ok)throw Error('Stripe request failed');return r.json();}
export function allowed(request, env) {
    try {
        const configured = new URL(
            env.SITE_ORIGIN.trim()
        ).origin;

        const actual = new URL(request.url).origin;
        const origin = request.headers.get('Origin');
        const contentType =
            request.headers.get('Content-Type') || '';

        return actual === configured
            && origin === configured
            && contentType.toLowerCase()
                .startsWith('application/json');
    } catch {
        return false;
    }
}

export async function hash(value){
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value))))]
    .map(x=>x.toString(16).padStart(2,'0')).join('');
}
export function paid(s,hash,binding){return s.status==='complete'&&s.payment_status==='paid'&&s.mode==='payment'&&s.amount_total===999&&s.currency==='usd'&&s.metadata?.report_hash===hash&&s.metadata?.binding===binding&&s.metadata?.product==='applyscore-v11';}
