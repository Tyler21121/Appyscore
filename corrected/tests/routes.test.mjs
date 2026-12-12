import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequestPost as checkout} from '../functions/api/checkout.js';
import {onRequestPost as verify} from '../functions/api/verify.js';
import {hash as digest} from '../functions/api/_shared.js';
import {readFileSync,existsSync,readdirSync} from 'node:fs';

const origin='https://example.invalid', id='cs_test_Mock', secret='b'.repeat(64);
const hash='a'.repeat(64), binding=await digest(secret);
const env={SITE_ORIGIN:' '+origin+'/ ',STRIPE_SECRET_KEY:['sk','test','Dummy'].join('_')};
const url='https://checkout.stripe.com/c/pay/'+id;
const session={url,id,livemode:false,status:'complete',payment_status:'paid',
  amount_total:999,currency:'usd',mode:'payment',metadata:{report_hash:hash,binding,product:'applyscore-v11'}};
let calls;
function mock(data=session,status=200){
  calls=[];
  globalThis.fetch=async (path,opts)=>{
    calls.push({path,...opts});
    return Response.json(data,{status});
  };
}
function send(handler=checkout,body={hash,binding},config={},source=origin,type='application/json'){
  return handler({env:{...env,...config},request:new Request(origin+'/api/'+(handler===checkout?'checkout':'verify'),
    {method:'POST',headers:{Origin:source,'Content-Type':type},body:JSON.stringify(body)})});
}
test('checkout sends fixed price, metadata and normalized return URLs',async()=>{
  mock();
  const r=await send();
  assert.deepEqual(await r.json(),{id,url});
  assert.equal(r.headers.get('Cache-Control'),'no-store');
  const [c]=calls;
  assert.equal(c.path,'https://api.stripe.com/v1/checkout/sessions');
  assert.equal(c.method,'POST');
  assert.equal(c.body.get('line_items[0][price_data][unit_amount]'),'999');
  assert.equal(c.body.get('line_items[0][price_data][currency]'),'usd');
  assert.equal(c.body.get('metadata[binding]'),binding);
  assert.equal(c.body.get('metadata[report_hash]'),hash);
  for(const k of ['success','cancel']) assert.equal(c.body.get(k+'_url'),origin+'/?payment='+k);
});
for(const [name,config,source,type,status] of [
  ['missing origin',{SITE_ORIGIN:''},origin,undefined,503],
  ['path',{SITE_ORIGIN:origin+'/abc'},origin,undefined,503],
  ['wrong origin',{},'https://other.invalid',undefined,403],
  ['wrong content type',{},origin,'application/jsonp',415],
  ['missing key',{STRIPE_SECRET_KEY:''},origin,undefined,503],
  ['live key',{STRIPE_SECRET_KEY:['sk','live','Dummy'].join('_')},origin,undefined,503]
]) test(name,async()=>{
  mock();assert.equal((await send(checkout,undefined,config,source,type)).status,status);
  assert.equal(calls.length,0);
});
test('reject malformed inputs before network',async()=>{
  mock();
  for(const data of [null,{}, {hash,binding:'x'}]) assert.equal((await send(checkout,data)).status,400);
  assert.equal((await send(verify,{id:'cs_live_Fake',secret,hash})).status,400);
  assert.equal(calls.length,0);
});
test('sanitize upstream failures',async()=>{
  mock({message:'private'},401);
  assert.deepEqual(await (await send()).json(),{error:'AUTH'});
  globalThis.fetch=async()=>{throw Error('private')};
  assert.deepEqual(await (await send()).json(),{error:'PROVIDER'});
});
test('reject bad redirects and non-test sessions',async()=>{
  for(const patch of [{url:null},{url:'https://example.invalid/'},{livemode:true},{id:null}]){
    mock({...session,...patch});assert.equal((await send()).status,502);
  }
});
test('verify binds session, test mode, product, payment and report',async()=>{
  for(const patch of [{},{id:'cs_test_Other'},{livemode:true},{payment_status:'unpaid'},
    {metadata:{...session.metadata,product:'other'}},{metadata:{...session.metadata,binding:secret}}]){
    mock({...session,...patch});
    const r=await send(verify,{id,secret,hash});
    assert.deepEqual(await r.json(),{paid:Object.keys(patch).length===0});
    assert.equal(calls[0].method,'GET');
    assert.ok(calls[0].path.endsWith('/'+id));
  }
});
test('all local links and module files exist',()=>{
  for(const file of readdirSync('public').filter(x=>x.endsWith('.html'))){
    for(const [,href] of readFileSync('public/'+file,'utf8').matchAll(/(?:href|src)="([^"]+)"/g))
      assert.ok(existsSync('public'+(href==='/'?'/index.html':href)),href);
  }
  assert.ok(existsSync('public/engine.mjs'));
});
test('missing Stripe session can be skipped during restore',async()=>{
  mock({error:{message:'private'}},404);
  const r=await send(verify,{id,secret,hash});
  assert.equal(r.status,200);
  assert.deepEqual(await r.json(),{paid:false,missing:true});
});
test('verification outage must not be recorded as unpaid',async()=>{
  mock({},503);
  const r=await send(verify,{id,secret,hash});
  assert.equal(r.status,502);
  assert.deepEqual(await r.json(),{error:'PROVIDER'});
});
