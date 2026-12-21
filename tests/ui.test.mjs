import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('button through both Pages handlers with only Stripe mocked',async()=>{
  const {onRequestPost:create}=await import('../functions/api/checkout.js');
  const {onRequestPost:verify}=await import('../functions/api/verify.js');
  const elements={};
  const element=()=>({addEventListener(k,fn){this[k]=fn},replaceChildren(){}});
  for(const [,id] of readFileSync('public/index.html','utf8').matchAll(/ id="([^"]+)"/g))
    elements[id]=element();
  globalThis.document={getElementById:id=>elements[id],createElement:element};
  const origin='https://example.invalid',env={STRIPE_PRICE_ID:"price_Mock",SITE_ORIGIN:origin,STRIPE_SECRET_KEY:['sk','test','Fake'].join('_')};
  const saved=new Map();
  Object.defineProperty(globalThis,'sessionStorage',{value:{
    setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k),getItem:k=>saved.get(k)
  }});
  let redirect,session,count=0,missing=true;
  globalThis.location={search:'',assign:url=>redirect=url};
  globalThis.fetch=async (path,options)=>{
    if(path.startsWith('/api/')){
      assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');
      assert.equal(options.cache,'no-store');assert.equal(options.referrerPolicy,'no-referrer');
      if(missing)return new Response('missing',{status:404});
      const request=new Request(origin+path,options);
      request.headers.set('Origin',origin);
      return (path==='/api/checkout'?create:verify)({request,env});
    }
    if(options.method==='POST'){
      count++;
      const form=new URLSearchParams(options.body);
      session={id:'cs_test_Demo',url:'https://checkout.stripe.com/mock',livemode:false,
    payment_intent:{id:"pi_Mock",livemode:false,status:'succeeded',latest_charge:{amount:999,currency:'usd',
      livemode:false,paid:true,refunded:false,amount_refunded:0,disputed:false}},
    line_items:{has_more:false,data:[{quantity:1,price:{id:'price_Mock',unit_amount:999,currency:'usd',type:'one_time'}}]},
        status:'open',payment_status:'unpaid',mode:'payment',amount_total:999,currency:'usd',
        metadata:Object.fromEntries(['product','binding','report_hash','price_id'].map(k=>[k,form.get('metadata['+k+']')]))};
    }
    if(options.method==='POST')return Response.json({...session,payment_intent:null});
    return Response.json(session);
  };
  await import('../public/app.mjs');
  const {sample,scan,premium,restore,pdf,paymentStatus,resume,file,clear}=elements;
  sample.onclick();scan.onclick();
  await premium.onclick();
  assert.match(paymentStatus.textContent,/404/);
  missing=false;
  await Promise.all([premium.onclick(),premium.onclick()]);
  assert.equal(count,1);
  assert.equal(redirect,session.url);
  await restore.onclick();
  assert.equal(pdf.hidden,true);
  session.status='complete';session.payment_status='paid';
  await restore.onclick();
  assert.equal(pdf.hidden,false);
  const pending=restore.onclick();
  resume.input();
  await pending;
  assert.equal(elements.results.hidden,true);
  file.files=[{name:'example.txt',size:4,text:async()=>'test'}];
  const read=file.onchange();
  elements.remember.checked=true;
  elements.passphrase.value="temporary";
  clear.onclick();
  await read;
  assert.equal(elements.remember.checked,false);
  assert.equal(elements.passphrase.value,"");
  assert.ok([...saved.keys()].some(k=>k.startsWith("applyscore-payment:")));
  assert.equal(resume.value,'');
});
