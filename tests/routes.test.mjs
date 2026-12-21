import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequestPost as checkout} from '../functions/api/checkout.js';
import {onRequestPost as verify} from '../functions/api/verify.js';
import {hash as digest} from '../functions/api/_shared.js';
import {readFileSync,existsSync,readdirSync} from 'node:fs';

const origin='https://example.invalid', id='cs_test_Mock', secret='b'.repeat(64);
const hash='a'.repeat(64), binding=await digest(secret);
const env={STRIPE_PRICE_ID:"price_Mock",SITE_ORIGIN:' '+origin+'/ ',STRIPE_SECRET_KEY:['sk','test','Dummy'].join('_')};
const url='https://checkout.stripe.com/c/pay/'+id;
const session={url,id,livemode:false,
    payment_intent:{id:"pi_Mock",livemode:false,status:'succeeded',latest_charge:{amount:999,currency:'usd',
      livemode:false,paid:true,refunded:false,amount_refunded:0,disputed:false}},
    line_items:{has_more:false,data:[{quantity:1,price:{id:'price_Mock',unit_amount:999,currency:'usd',type:'one_time'}}]},status:'complete',payment_status:'paid',
  amount_total:999,currency:'usd',mode:'payment',metadata:{report_hash:hash,binding,product:'applyscore-v11'}};
function created(source=session){
  return {...source,status:'open',payment_status:'unpaid',payment_intent:null,
    metadata:{product:'applyscore-v12',price_id:'price_Mock',binding,report_hash:hash}};
}
let calls;
function mock(data=session,status=200){
  calls=[];
  globalThis.fetch=async (path,opts)=>{
    calls.push({path,...opts,body:opts.body?new URLSearchParams(opts.body):undefined});
    return Response.json(opts.method==='POST' && data?.id ? created(data):data,{status});
  };
}
let client=0;
function send(handler=checkout,body={hash,binding},config={},source=origin,type='application/json'){
  return handler({env:{...env,...config},request:new Request(origin+'/api/'+(handler===checkout?'checkout':handler===verify?'verify':'report'),
    {method:'POST',headers:{'CF-Connecting-IP':'192.0.2.'+(++client),Origin:source,'Content-Type':type},body:JSON.stringify(body)})});
}
test('checkout sends fixed price, metadata and normalized return URLs',async()=>{
  mock();
  const r=await send();
  assert.deepEqual(await r.json(),{id,url});
  assert.equal(r.headers.get('Cache-Control'),'no-store');
  const [c]=calls;
  assert.equal(c.path,'https://api.stripe.com/v1/checkout/sessions');
  assert.equal(c.method,'POST');
  assert.equal(c.body.get('line_items[0][price]'),'price_Mock');
  assert.equal(c.body.get('expand[0]'),'line_items');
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
  assert.deepEqual(await (await send()).json(),{error:'TRANSPORT'});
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
    assert.ok(new URL(calls[0].path).pathname.endsWith('/'+id));
  }
});
test('all local links and module files exist',()=>{
  for(const file of readdirSync('public').filter(x=>x.endsWith('.html'))){
    for(const [,href] of readFileSync('public/'+file,'utf8').matchAll(/(?:href|src)="([^"]+)"/g))
      assert.ok(href===readFileSync('public/support.html','utf8').match(/href="(mailto:[^"]+)"/)[1] || existsSync('public'+(href.split('#')[0]||'/index.html')),href);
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
  assert.deepEqual(await r.json(),{error:'UPSTREAM_5XX'});
});
test('missing price and product ID rejected before Stripe',async()=>{
  for(const value of [undefined,'prod_example','price_',' price_Mock']){
    mock();
    const r=await send(checkout,undefined,{STRIPE_PRICE_ID:value});
    assert.equal(r.status,503);
    assert.deepEqual(await r.json(),{error:'PRICE_CONFIG'});
    assert.equal(calls.length,0);
  }
});
test('ignore browser price and amount overrides',async()=>{
  mock();
  await send(checkout,{hash,binding,price:'price_Other',amount:1});
  const body=calls[0].body;
  assert.equal(body.get('metadata[product]'),'applyscore-v12');
  assert.equal(body.get('metadata[price_id]'),'price_Mock');
  assert.equal(body.get('line_items[0][price]'),'price_Mock');
  assert.equal(body.get('line_items[0][quantity]'),'1');
  assert.equal(body.get('adaptive_pricing[enabled]'),'false');
  assert.ok(!body.toString().includes('price_data'));
});
for(const patch of [{type:'recurring'},{unit_amount:1000},{currency:'eur'},{id:'price_other'}]){
  test('reject changed catalog item '+JSON.stringify(patch),async()=>{
    const s=structuredClone(session);
    Object.assign(s.line_items.data[0].price,patch);
    s.metadata={...session.metadata,product:'applyscore-v12',price_id:'price_Mock'};
    mock(s);
    assert.deepEqual(await (await send()).json(),{error:'PRICE_MISMATCH'});
    assert.deepEqual(await (await send(verify,{id,secret,hash})).json(),{paid:false});
  });
}
test('restore uses original price after catalog changes',async()=>{
  mock({...session,metadata:{...session.metadata,product:'applyscore-v12',price_id:'price_Mock'}});
  const r=await send(verify,{id,secret,hash},{STRIPE_PRICE_ID:'price_Newer'});
  assert.deepEqual(await r.json(),{paid:true});
});
test('restore a genuine legacy session without a catalog binding',async()=>{
  mock({...session,line_items:undefined});
  const r=await send(verify,{id,secret,hash},{STRIPE_PRICE_ID:undefined});
  assert.deepEqual(await r.json(),{paid:true});
});
test('missing, extra and wrong quantity items are blocked',async()=>{
  const item=session.line_items.data[0];
  for(const line_items of [null,{has_more:true,data:[item]},{has_more:false,data:[item,item]},
    {has_more:false,data:[{...item,quantity:2}]}]){
    mock({...session,line_items});
    assert.deepEqual(await (await send()).json(),{error:'PRICE_MISMATCH'});
  }
});
test('return safe provider categories without private details',async()=>{
  for(const [status,category] of [[400,'PARAMETERS'],[403,'PERMISSION'],[404,'PRICE'],[429,'RATE_LIMIT']]){
    mock({error:{message:'private'}},status);
    assert.deepEqual(await (await send()).json(),{error:category});
  }
});
test('non-JSON successful HTTP response is distinct from a transport failure',async()=>{
  globalThis.fetch=async()=>new Response('private');
  assert.deepEqual(await (await send()).json(),{error:'RESPONSE'});
});
test('untrusted fields cannot substitute a diagnostic code',async()=>{
  mock({failure:'private'});
  assert.deepEqual(await (await send()).json(),{error:'RESPONSE'});
});
test('runtime setup failure is identified before fetch',async()=>{
  const req=new Request(origin+'/api/checkout',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({hash,binding})});
  const saved=globalThis.AbortController;
  mock();
  try {
    globalThis.AbortController=undefined;
    const response=await checkout({request:req,env});
    assert.deepEqual(await response.json(),{error:'REQUEST_SETUP'});
    assert.equal(calls.length,0);
  } finally {globalThis.AbortController=saved}
});
test('form is explicitly encoded with no dependency on static timeout helper',async()=>{
  let sent;
  globalThis.fetch=async(path,opts)=>{sent=opts;return Response.json(created())};
  const timeout=AbortSignal.timeout;
  try {
    AbortSignal.timeout=undefined;
    assert.equal((await send()).status,200);
    assert.equal(typeof sent.body,'string');
    assert.equal(new URLSearchParams(sent.body).get('metadata[binding]'),binding);
    assert.equal(sent.signal.aborted,false);
  } finally {AbortSignal.timeout=timeout}
});
test('aborted requests have their own safe timeout code',async()=>{
  const original=globalThis.setTimeout;
  try {
    globalThis.setTimeout=fn=>{fn();return 0};
    globalThis.fetch=async(path,opts)=>{opts.signal.throwIfAborted();return Response.json(session)};
    assert.deepEqual(await (await send()).json(),{error:'TIMEOUT'});
  } finally {globalThis.setTimeout=original}
});
test('checkout and restore use redirect mode supported by Pages on 2026-12-12',async()=>{
  const sent=[];
  globalThis.fetch=async (url,options)=>{
    // Model the documented pre-flag Workers restriction before network I/O.
    if(options.redirect==='error') throw new TypeError('Unsupported redirect mode');
    sent.push(options.redirect);
    return Response.json(options.method==='POST'?created():session);
  };
  assert.equal((await send()).status,200);
  assert.deepEqual(await (await send(verify,{id,secret,hash})).json(),{paid:true});
  assert.deepEqual(sent,['manual','manual']);
});
test('redirects never return a checkout URL or payment grant',async()=>{
  for(const status of [301,302,303,307,308]){
    const calls=[];
    globalThis.fetch=async(url,options)=>{
      calls.push(options.redirect);
      return new Response(null,{status,headers:{Location:'https://example.invalid/other'}});
    };
    for(const res of [await send(),await send(verify,{id,secret,hash})]){
      assert.equal(res.status,502);
      assert.deepEqual(await res.json(),{error:'UPSTREAM_OTHER'});
    }
    assert.deepEqual(calls,['manual','manual']);
  }
});
test('Stripe Endive checkout sends only the card allowlist and no removed method parameter',async()=>{
  mock();
  const res=await send(checkout,{hash,binding,payment_method_types:['cashapp']});
  assert.equal(res.status,200);
  const methods=[...calls[0].body].filter(([key])=>key.includes('payment_method_types'));
  assert.deepEqual(methods,[['allowed_payment_method_types[0]','card']]);
});
test('card-only sandbox checkout overrides Managed Payments for this session',async()=>{
  let form;
  globalThis.fetch=async (url,options)=>{
    form=new URLSearchParams(options.body);
    if(form.has('allowed_payment_method_types[0]') && form.get('managed_payments[enabled]')!=='false')
      return Response.json({error:{type:'invalid_request_error'}},{status:400});
    return Response.json(options.method==='POST'?created():session);
  };
  const res=await send(checkout,{hash,binding,managed_payments:{enabled:true}});
  assert.equal(res.status,200);
  assert.deepEqual(form.getAll('managed_payments[enabled]'),['false']);
  assert.equal(form.get('allowed_payment_method_types[0]'),'card');
  assert.deepEqual(await res.json(),{url,id});
});
import {onRequestPost as download} from '../functions/api/report.js';
import {analyze} from '../public/engine.mjs';
import {render} from '../lib/report.js';
const report=analyze('Experience\nSQL','Required: SQL Python');
const body={id,secret,hash:await digest(report),report};
function purchase(charge={}){
  const s=structuredClone(session);
  Object.assign(s.metadata,{report_hash:body.hash,product:'applyscore-v12',price_id:'price_Mock'});
  Object.assign(s.payment_intent.latest_charge,charge);
  return s;
}
test('report checks paid session, latest charge, and returns private PDF',async()=>{
  mock(purchase());
  const r=await send(download,body);
  assert.equal(r.status,200);
  assert.equal(r.headers.get('content-type'),'application/pdf');
  assert.match(r.headers.get('cache-control'),/no-store/);
  assert.ok(new URL(calls[0].path).searchParams.getAll('expand[]').includes('payment_intent.latest_charge'));
  const doc=await r.text();
  assert.match(doc,/^%PDF-1.4/);
  assert.match(doc,/50%/);
  assert.match(doc,/%%EOF/);
});
for(const [label,change,reason] of [
  ['partial refund',{amount_refunded:1},'REFUND'],
  ['full refund',{amount_refunded:999,refunded:true},'REFUND'],
  ['dispute',{disputed:true},'DISPUTE'],
  ['unknown refund',{refunded:undefined},'CHARGE_PENDING'],
  ['live charge',{livemode:true},'CHARGE_PENDING']
])test('verify and export both block '+label,async()=>{
  mock(purchase(change));
  for(const fn of [verify,download]){
    const res=await send(fn,body);
    const data=await res.json();
    assert.equal(data.reason||data.error,reason);
    assert.notEqual(data.paid,true);
    if(fn===download)assert.ok(res.status>=400);
  }
});
test('refund after unlock blocks next export',async()=>{
  mock(purchase());
  assert.equal((await (await send(verify,body)).json()).paid,true);
  mock(purchase({refunded:true,amount_refunded:999}));
  assert.equal((await send(download,body)).status,403);
});
test('tampered analysis and oversized payload blocked before Stripe',async()=>{
  mock(purchase());
  assert.equal((await send(download,{...body,report:{...report,score:100}})).status,400);
  assert.equal((await send(download,{...body,extra:'x'.repeat(66000)})).status,413);
  assert.equal(calls.length,0);
});
test('wrong secret and wrong price cannot download',async()=>{
  mock(purchase());
  assert.equal((await send(download,{...body,secret:'d'.repeat(64)})).status,403);
  const s=purchase();s.metadata.price_id='price_Other';mock(s);
  assert.equal((await send(download,body)).status,403);
});
test('long report paginates without dropping last term',()=>{
  const r=analyze('SQL',Array.from({length:60},(_,i)=>'term'+i).join(' '));
  const pdf=render(r);
  assert.match(pdf,/term59/);
  assert.ok(pdf.match(/\/Type \/Page\b/g).length>=4);
});

test('pause, invalid modes and live mode stop new sessions before Stripe',async()=>{
  mock();
  for(const value of ['paused','live','', 'Sandbox']){
    const r=await send(checkout,{hash,binding},{CHECKOUT_MODE:value});
    assert.equal(r.status,503);
    assert.deepEqual(await r.json(),{error:'PAUSED'});
  }
  assert.equal(calls.length,0);
});
test('pause preserves verified sandbox receipts',async()=>{
  mock();
  assert.deepEqual(await (await send(verify,{id,secret,hash},{CHECKOUT_MODE:'paused'})).json(),{paid:true});
});
test('explicit sandbox still creates a mocked checkout',async()=>{
  mock();
  assert.equal((await send(checkout,{hash,binding},{CHECKOUT_MODE:'sandbox'})).status,200);
});
test('support summary never echoes arbitrary text',async()=>{
  const {summary}=await import('../public/help.mjs');
  const date=new Date(0);
  assert.equal(summary('private resume',date),'ApplyScore 2.5 sandbox\nHelp requested at 1970-01-01T00:00:00.000Z\nStep — Other');
  assert.match(summary('restore',date),/Restoring a receipt/);
});

test('Stripe retries reuse the key only for identical checkout parameters',async()=>{
  mock();
  await send();await send();await send(checkout,{hash,binding:'c'.repeat(64)});
  const keys=calls.map(c=>c.headers['Idempotency-Key']);
  assert.match(keys[0],/^as16-[a-f0-9]{64}$/);
  assert.equal(keys[0],keys[1]);
  assert.notEqual(keys[0],keys[2]);
});
test('only the matching open sandbox session supplies a checkout link',async()=>{
  const open={...session,payment_intent:null,status:'open',payment_status:'unpaid',
    metadata:{...session.metadata,product:'applyscore-v12',price_id:'price_Mock'}};
  for(const [patch,expected] of [[{},{paid:false,resume:url}],[{status:'expired'},{paid:false,expired:true}],
    [{livemode:true},{paid:false}],[{url:'https://example.invalid/'},{paid:false}],
    [{metadata:{...open.metadata,binding:secret}},{paid:false}],[{amount_total:500},{paid:false}]]){
    mock({...open,...patch});
    assert.deepEqual(await (await send(verify,{id,hash,secret})).json(),expected);
  }
});
test('checkout throttles the seventh request without contacting Stripe',async()=>{
  mock();
  const run=()=>checkout({env,request:new Request(origin+'/api/checkout',{method:'POST',
    headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':'198.51.100.8'},
    body:JSON.stringify({hash,binding})})});
  for(let i=0;i<6;i++)assert.equal((await run()).status,200);
  const r=await run();
  assert.equal(r.status,429);
  assert.equal((await r.json()).error,'THROTTLED');
  assert.ok(Number(r.headers.get('Retry-After'))>0);
  assert.equal(calls.length,6);
});
test('throttles are separate by client and function, resetting after one minute',async()=>{
  const limit=(await import('../lib/throttle.js')).makeLimiter();
  for(const [route,max] of [['checkout',6],['verify',36],['report',12]]){
    for(let i=0;i<max;i++)assert.equal(limit('a',route,0),0);
    assert.equal(limit('a',route,59000),1);
    assert.equal(limit('b',route,59000),0);
    assert.equal(limit('a',route,60000),0);
  }
});

test('configured storage outage stops session creation before Stripe',async()=>{
  mock();
  for(const cfg of [{REQUIRE_DB:'true'},{DB:{}}])
    assert.equal((await send(checkout,{hash,binding},cfg)).status,503);
  assert.equal(calls.length,0);
});
test('checkout, verification and refund update one durable sandbox record',async()=>{
  const DB=(await import('./d1.mjs')).database();
  mock();
  assert.equal((await send(checkout,{hash,binding},{DB})).status,200);
  const row=()=>DB.sql.prepare('SELECT * FROM orders').get();
  assert.equal(row().verified_at,null);
  assert.equal((await (await send(verify,{id,secret,hash},{DB})).json()).paid,true);
  assert.ok(row().verified_at);
  const refunded=structuredClone(session);
  refunded.payment_intent.latest_charge.refunded=true;
  mock(refunded);
  assert.equal((await (await send(verify,{id,secret,hash},{DB})).json()).paid,false);
  assert.ok(row().blocked_at);
  assert.equal(DB.sql.prepare('SELECT count(*) n FROM orders').get().n,1);
});

test('reject inconsistent score even if the supplied digest matches',async()=>{
  mock(purchase());
  const changed={...report,score:100};
  assert.equal((await send(download,{...body,report:changed,hash:await digest(changed)})).status,400);
  assert.equal(calls.length,0);
});
test('duplicate terms cannot inflate PDF points',()=>{
  const duplicate=structuredClone(report);
  duplicate.entries[1].term=duplicate.entries[0].term;
  assert.throws(()=>render(duplicate),/Invalid report/);
});
test('report gives specific questions in priority order and avoids unsupported claims',()=>{
  const result=render(analyze('Windows','Windows networking; Preferred: SQL; Required: Python'));
  const page=result.slice(result.indexOf('Turn keywords into evidence'));
  assert.ok(page.indexOf('What did your script')>=0);
  assert.ok(page.indexOf('What did your script')<page.indexOf('Which question'));
  assert.ok(page.indexOf('Which question')<page.indexOf('What connection failed'));
  assert.ok(page.includes('Diagnosed [Windows issue]'));
  const full=render(analyze('Python','Python'));
  assert.match(full,/Check the evidence behind your matches/);
  assert.doesNotMatch(full,/Check missing required terms first/);
  assert.doesNotMatch(render(analyze('nothing','Windows')),/Diagnosed \[Windows issue\]/);
});
test('missing payment intent identity never grants or generates a report',async()=>{
  const paid=purchase();delete paid.payment_intent.id;mock(paid);
  for(const handler of [verify,download])
    assert.equal((await send(handler,body)).status,503);
});
for(const kind of ['charge.refunded','charge.dispute.created','charge.dispute.closed']){
  test('signed '+kind+' holds verification and download despite a paid response',async()=>{
    const DB=(await import('./d1.mjs')).database();
    const {onRequestPost}=await import('../functions/api/webhook.js');
    const {createHmac,randomBytes}=await import('node:crypto');
    const key='whsec_'+randomBytes(24).toString('hex'),t=Math.floor(Date.now()/1000);
    const raw=JSON.stringify({created:t,id:'evt_Notice',livemode:false,type:kind,
      data:{object:{id:'ch_Mock',livemode:false,payment_intent:'pi_Mock'}}});
    const sig=createHmac('sha256',key).update(t+'.'+raw).digest('hex');
    const request=new Request(origin+'/api/webhook',{method:'POST',body:raw,
      headers:{'Stripe-Signature':'t='+t+',v1='+sig}});
    assert.equal((await onRequestPost({request,env:{DB,STRIPE_WEBHOOK_SECRET:key}})).status,200);
    mock(purchase());
    assert.deepEqual(await (await send(verify,body,{DB})).json(),{paid:false,reason:'REVIEW'});
    assert.equal((await send(download,body,{DB})).status,403);
    assert.equal(DB.sql.prepare('SELECT verified_at FROM orders').get().verified_at,null);
  });
}
test('prior block persists across stale paid results',async()=>{
  const DB=(await import('./d1.mjs')).database();
  mock(purchase({amount_refunded:1}));
  assert.equal((await (await send(verify,body,{DB})).json()).reason,'REFUND');
  mock(purchase());
  assert.equal((await send(download,body,{DB})).status,403);
});
test('payment intent changes require review but unrelated notices do not block',async()=>{
  const DB=(await import('./d1.mjs')).database();
  DB.sql.exec("INSERT INTO notices VALUES ('other','charge.refunded',1,null,'other')");
  mock(purchase());
  assert.equal((await send(download,body,{DB})).status,200);
  const next=purchase();next.payment_intent.id='pi_Unrelated';mock(next);
  assert.equal((await send(download,body,{DB})).status,403);
});
test('unavailable history lookup pauses protected operations without exposing the error',async()=>{
  const DB=(await import('./d1.mjs')).database();
  const prepare=DB.prepare.bind(DB);
  DB.prepare=query=>{
    if(query.includes('AS adverse'))throw Error('private database diagnostic');
    return prepare(query);
  };
  mock(purchase());
  for(const handler of [verify,download]){
    const result=await send(handler,body,{DB,REQUIRE_DB:'true'});
    assert.equal(result.status,503);
    assert.deepEqual(await result.json(),{error:'STORE'});
  }
});
test('hosted checkout uses the fixed ApplyScore name without accepting a client override',async()=>{
  mock();await send(checkout,{binding,hash,branding_settings:{display_name:'Untrusted'}});
  assert.equal(calls[0].body.get('branding_settings[display_name]'),'ApplyScore');
  assert.equal(calls[0].body.get('line_items[0][price]'),'price_Mock');
});
test('missing dispute migration fails closed for an otherwise paid report',async()=>{
  const DB=(await import('./d1.mjs')).database();
  DB.sql.exec('DROP VIEW dispute_queue');
  mock(purchase());
  const response=await send(download,body,{DB});
  assert.equal(response.status,503);assert.deepEqual(await response.json(),{error:'STORE'});
});
test('schema readiness check stops new Stripe sessions before migration',async()=>{
  const DB=(await import('./d1.mjs')).database();
  DB.sql.exec('DROP VIEW dispute_queue');
  mock();
  assert.equal((await send(checkout,{hash,binding},{DB})).status,503);
  assert.equal(calls.length,0);
});
test('completed unpaid checkout distinguishes failure from processing only for bound receipts',async()=>{
  for(const status of ['processing','requires_payment_method','canceled']){
    const attempt={...session,metadata:{...session.metadata,product:'applyscore-v12',price_id:'price_Mock'},
      payment_status:'unpaid',payment_intent:{livemode:false,status}};
    mock(attempt);
    assert.deepEqual(await (await send(verify,{id,hash,secret})).json(),
      {paid:false,reason:status==='processing'?'PROCESSING':'FAILED'});
    mock(attempt);
    assert.deepEqual(await (await send(verify,{id,hash,secret:hash})).json(),{paid:false});
  }
});

test('Stripe collects contact details without app email overrides or paid invoicing',async()=>{
  mock();
  const email='fictional@example.com';
  const r=await send(checkout,{hash,binding,email,customer_email:email,receipt_email:email,
    'payment_intent_data[receipt_email]':email,customer_creation:'always',invoice_creation:{enabled:true},
    resume:'private resume text',passphrase:'private passphrase'});
  assert.equal(r.status,200);
  assert.equal(calls.length,1);
  const {body}=calls[0];
  assert.equal(body.get('mode'),'payment');
  assert.doesNotMatch([...body.keys()].join(' '),/customer|receipt_email|invoice_creation|passphrase|resume/);
  assert.doesNotMatch([...body.values()].join(' '),/example.com|private/);
  assert.deepEqual(await r.json(),{url,id});
});
test('privacy headers apply to rejected and successful checkout responses',async()=>{
  mock();
  for(const r of [await send(),await send(checkout,{})]){
    assert.equal(r.headers.get('Cross-Origin-Resource-Policy'),'same-origin');
    assert.equal(r.headers.get('Referrer-Policy'),'no-referrer');
    assert.equal(r.headers.get('X-Content-Type-Options'),'nosniff');
    assert.equal(r.headers.get('Cache-Control'),'no-store');
  }
});

test('checkout never redirects to a closed, paid, or mismatched session',async()=>{
  const open=created();
  for(const fields of [{status:'expired'},{status:'complete'},{payment_status:'paid'},
    {metadata:null},...['binding','report_hash','product','price_id'].map(k=>({metadata:{...open.metadata,[k]:'unrelated'}}))]){
    globalThis.fetch=async()=>Response.json({...open,...fields});
    const result=await send();
    assert.equal(result.status,502);
    assert.deepEqual(await result.json(),{error:'SESSION'});
  }
});
test('pause blocks reopening but allows paid receipt verification',async()=>{
  mock(created());
  const r=await send(verify,{id,hash,secret},{CHECKOUT_MODE:'paused'});
  assert.deepEqual(await r.json(),{paid:false,reason:'PAUSED'});
});
test('inconsistent open and expired attempts never invite a new charge',async()=>{
  for(const status of ['open','expired']){
    for(const [patch,reason] of [
      [{status:'processing'},'PROCESSING'],[{status:'succeeded'},'PROCESSING'],
      [{status:'requires_capture'},'PROCESSING'],[{status:'unknown'},'REVIEW'],
      [{latest_charge:{amount_refunded:1}},'REFUND'],[{latest_charge:{disputed:true}},'DISPUTE']]){
      mock({...created(),status,payment_intent:{id:'pi_Mock',livemode:false,...patch}});
      assert.deepEqual(await (await send(verify,{id,hash,secret})).json(),{paid:false,reason});
    }
  }
});
test('new checkout and recovery both honor a previous paid or blocked record',async()=>{
  for(const state of ['paid','blocked']){
    const DB=(await import('./d1.mjs')).database();
    await (await import('../lib/store.js')).record(DB,await digest(id),'intent',state);
    mock();
    assert.equal((await send(checkout,{hash,binding},{DB})).status,409);
    for(const status of ['open','expired']){
      mock({...created(),status});
      assert.deepEqual(await (await send(verify,{id,hash,secret},{DB})).json(),{paid:false,reason:'REVIEW'});
    }
    DB.sql.close();
  }
});
test('an interrupted card attempt can resume unless its intent is on hold',async()=>{
  for(const kind of [null,'charge.refunded','charge.dispute.created','charge.dispute.closed']){
    const DB=(await import('./d1.mjs')).database();
    if(kind)DB.sql.prepare('INSERT INTO notices VALUES (?,?,1,NULL,?)').run('ev',kind,await digest('pi_Mock'));
    mock({...created(),payment_intent:{id:'pi_Mock',livemode:false,status:'requires_payment_method'}});
    assert.deepEqual(await (await send(verify,{id,hash,secret},{DB})).json(),
      kind?{paid:false,reason:'REVIEW'}:{paid:false,resume:url});
    DB.sql.close();
  }
});
test('a refund arriving during verification blocks that same PDF request',async()=>{
  const DB=(await import('./d1.mjs')).database(),prepare=DB.prepare.bind(DB);
  const pi=await digest('pi_Mock');
  let checks=0;
  DB.prepare=query=>{
    if(query.includes('AS adverse') && ++checks===2)
      DB.sql.prepare("INSERT INTO notices VALUES ('event','charge.refunded',1,NULL,?)").run(pi);
    return prepare(query);
  };
  mock(purchase());
  const result=await send(download,body,{DB});
  assert.equal(result.status,403);
  assert.deepEqual(await result.json(),{error:'REVIEW'});
  DB.sql.close();
});
