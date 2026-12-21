import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomBytes} from 'node:crypto';
import {database} from './d1.mjs';
import {hash} from '../functions/api/_shared.js';
import {onRequestPost} from '../functions/api/webhook.js';
import {record} from '../lib/store.js';
import {readFileSync} from 'node:fs';

async function harness(t){
  const DB=database(),sent=[],id='cs_test_Example',intent='pi_Example';
  t.after(()=>DB.sql.close());
  await record(DB,await hash(id));
  const env={CHECKOUT_MODE:'sandbox',RECEIPT_DELIVERY:'sandbox',DB,
    STRIPE_WEBHOOK_SECRET:'whsec_'+randomBytes(32).toString('hex'),
    RECEIPT_MAIL:{fetch:async (url,opts)=>{sent.push(opts);return {ok:true}}}};
  const obj={id,payment_intent:intent,metadata:{product:'applyscore-v12'},status:'complete',
    payment_status:'paid',livemode:false,mode:'payment',amount_total:999,currency:'usd',
    customer_details:{email:'test@example.com'}};
  async function post(type='checkout.session.completed',extra={},tamper=false){
    const now=Math.floor(Date.now()/1000);
    const raw=JSON.stringify({type,id:'evt_'+type.replace(/[^a-z]/g,''),created:now,livemode:false,data:{object:{...obj,...extra}}});
    const sig=createHmac('sha256',env.STRIPE_WEBHOOK_SECRET).update(now+'.'+raw).digest('hex');
    const request=new Request('https://example.invalid/api/webhook',{method:'POST',body:raw+(tamper?' ':''),
      headers:{'Stripe-Signature':'t='+now+',v1='+sig}});
    return (await onRequestPost({request,env})).status;
  }
  return {env,post,sent,row:()=>DB.sql.prepare('SELECT * FROM receipt_delivery').get()};
}
test('signed completion and delayed success share one anonymous acceptance record',async t=>{
  const {post,sent,row}=await harness(t);
  assert.equal(await post(),200);assert.equal(await post(),200);
  assert.equal(await post('checkout.session.async_payment_succeeded'),200);
  assert.equal(sent.length,1);
  assert.equal(row().state,'accepted');assert.equal(row().attempts,1);
  assert.doesNotMatch(JSON.stringify(row()),/@|cs_test_|pi_Example/);
  assert.doesNotMatch(JSON.parse(sent[0].body).message,/@|cs_test_|pi_Example/);
});
test('retry reuses idempotency key and never follows redirects',async t=>{
  const {post,env,row}=await harness(t);
  const keys=[];
  env.RECEIPT_MAIL.fetch=async(_,o)=>{assert.equal(o.redirect,'manual');keys.push(o.headers['Idempotency-Key']);return {ok:keys.length>1}};
  assert.equal(await post(),503);assert.equal(row().state,'retry');
  assert.equal(await post(),200);assert.equal(row().attempts,2);
  assert.equal(keys[0],keys[1]);assert.equal(row().state,'accepted');
});
test('refund before retry suppresses delivery',async t=>{
  const {post,env,sent}=await harness(t);
  env.RECEIPT_MAIL.fetch=async()=>{sent.push(1);throw Error('offline')};
  assert.equal(await post(),503);
  assert.equal(await post('charge.refunded',{id:'ch_Example'}),200);
  assert.equal(await post(),200);assert.equal(sent.length,1);
});
test('concurrent webhook delivery cannot dispatch twice and expired leases recover',async t=>{
  const {post,env,row}=await harness(t);
  let start,finish,calls=0;
  const ready=new Promise(r=>start=r);
  const done=new Promise(r=>finish=r);
  env.RECEIPT_MAIL.fetch=async()=>{calls++;start();await done;return {ok:true}};
  const first=post();await ready;
  assert.equal(await post(),503);assert.equal(calls,1);finish();assert.equal(await first,200);
  env.DB.sql.exec("UPDATE receipt_delivery SET state='sending',changed=0");
  assert.equal(await post(),200);assert.equal(row().attempts,2);
});
test('forged events, unpaid sessions, external addresses and disabled delivery stay silent',async t=>{
  const {post,sent,env,row}=await harness(t);
  assert.equal(await post(undefined,{},true),400);
  await post(undefined,{payment_status:'unpaid'});
  await post(undefined,{customer_details:{email:'user@example.net'}});
  env.RECEIPT_DELIVERY='off';await post();
  assert.equal(sent.length,0);assert.equal(row(),undefined);
});
test('optional table absent has no impact while mail is disabled',async t=>{
  const {post,env,sent}=await harness(t);
  env.DB.sql.exec('DROP TABLE receipt_delivery');delete env.RECEIPT_DELIVERY;
  assert.equal(await post(),200);assert.equal(sent.length,0);
});
test('payment support drafts use fixed categories without free-form personal data',async t=>{
  const controls={'#area':{value:'payment'},'#rating':{value:'Blocked'},'#feedbackText':{},'#draftMail':{},
    '#issue':{value:'twice'},'#nextStep':{},'#supportDraft':{removeAttribute(){delete this.href}}};
  globalThis.document={querySelector:k=>controls[k]||{href:'mailto:help@example.invalid'}};
  t.after(()=>delete globalThis.document);
  await import('../public/contact.mjs');
  assert.match(controls['#nextStep'].textContent,/Stop before paying/);
  for(const code of ['refund','locked','cancel','dispute','privacy','pending','unexpected']){
    controls['#issue'].value=code;controls['#issue'].onchange();
    assert.ok(controls['#supportDraft'].href.startsWith('mailto:help@example.invalid?'));
    assert.ok(controls['#nextStep'].textContent.length>40);
  }
  controls['#issue'].value='unknown';controls['#issue'].onchange();
  assert.equal(controls['#supportDraft'].href,undefined);
});
test('every local HTML link and anchor resolves',()=>{
  for(const page of ['index','support','privacy','pricing','terms','ats-checker','resume-keywords','404']){
    const html=readFileSync('public/'+page+'.html','utf8');
    for(const [,link] of html.matchAll(/href="([^"]+)"/g)){
      if(link.startsWith('mailto:'))continue;
      const [path,anchor]=link.split('#');
      const target=path?readFileSync('public'+(path==='/'?'/index.html':path),'utf8'):html;
      if(anchor)assert.ok(target.includes('id="'+anchor+'"'),link);
    }
  }
});
test('Resend simulation sends only static content, retries missing acknowledgement, deduplicates',async t=>{
  const {post,env,row,sent}=await harness(t);
  const calls=[];
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    calls.push({url,...opts});
    return Response.json(calls.length===1?{}:{id:'mock'});
  });
  env.RECEIPT_DELIVERY='resend-test';
  assert.equal(await post(),503);
  assert.equal(calls.length,0);
  env.RESEND_API_KEY='fake';
  assert.equal(await post(),503);
  assert.equal(await post(),200);
  assert.equal(await post(),200);
  assert.equal(calls.length,2);
  assert.equal(sent.length,0);
  assert.equal(row().state,'accepted');
  const a=calls[0];
  assert.equal(a.url,'https://api.resend.com/emails');
  assert.equal(a.redirect,'manual');
  assert.equal(a.headers['Idempotency-Key'],calls[1].headers['Idempotency-Key']);
  assert.equal(a.body,calls[1].body);
  assert.doesNotMatch(a.body,/example.com|cs_test_|pi_Example|fake|report_hash/);
  const msg=JSON.parse(a.body);
  assert.deepEqual(msg.to,['delivered@resend.dev']);
  for(const body of [msg.html,msg.text])assert.match(body,/No money was collected/);
});
test('Resend simulation suppresses customer addresses, failed events, live mode and tampering',async t=>{
  const {post,env}=await harness(t);
  const network=t.mock.method(globalThis,'fetch',async()=>Response.json({id:'mock'}));
  env.RECEIPT_DELIVERY='resend-test';env.RESEND_API_KEY='fake';
  await post(undefined,{customer_details:{email:'other@example.org'}});
  await post('checkout.session.async_payment_failed');
  await post(undefined,{},true);
  env.CHECKOUT_MODE='live';await post();
  assert.equal(network.mock.callCount(),0);
});

test('Resend preview declares a user agent and logs only the rejection status',async t=>{
  const {post,env,row}=await harness(t);
  env.RECEIPT_DELIVERY='resend-test';
  env.RESEND_API_KEY='fake';
  const warnings=t.mock.method(console,'warn',()=>{});
  const mock=t.mock.method(globalThis,'fetch',async()=>new Response('private detail',{status:403}));
  assert.equal(await post(),503);
  assert.equal(mock.mock.calls[0].arguments[1].headers['User-Agent'],'ApplyScore-Preview/2.3.1');
  assert.deepEqual(warnings.mock.calls.map(c=>c.arguments),[['Resend simulation rejected',403]]);
  assert.equal(row().state,'retry');
});
test('Pages transport survives missing timeout helper, redirect, network outage and rate limit',async t=>{
  const {post,env,row}=await harness(t);
  env.RECEIPT_DELIVERY='resend-test';env.RESEND_API_KEY='fake';
  const original=AbortSignal.timeout;
  t.after(()=>{AbortSignal.timeout=original});
  AbortSignal.timeout=undefined;
  const logs=t.mock.method(console,'warn',()=>{});
  const calls=[];
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    calls.push([url,opts.redirect,opts.headers['Idempotency-Key']]);
    if(opts.redirect!=='manual')throw Error('Unsupported redirect');
    if(calls.length===1)return Response.redirect('https://example.invalid/',307);
    if(calls.length===2)throw Error('private network details');
    if(calls.length===3)return new Response('private body',{status:429});
    return Response.json({id:'accepted'});
  });
  for(let i=1;i<=3;i++){
    assert.equal(await post(),503);assert.equal(row().state,'retry');
    assert.equal(calls.length,i);
  }
  assert.equal(await post(),200);assert.equal(await post(),200);
  assert.equal(row().state,'accepted');assert.equal(calls.length,4);
  for(const call of calls)assert.deepEqual(call,calls[0]);
  assert.doesNotMatch(JSON.stringify(logs.mock.calls.map(c=>c.arguments)),/private|fake/);
});
test('hung provider is aborted, retryable, and does not leave a lease',async t=>{
  const {post,env,row}=await harness(t);
  env.RECEIPT_DELIVERY='resend-test';env.RESEND_API_KEY='fake';
  t.mock.method(console,'warn',()=>{});
  t.mock.method(globalThis,'fetch',async(_,opts)=>new Promise((resolve,reject)=>{
    opts.signal.addEventListener('abort',()=>reject(Error('timeout')),{once:true});
  }));
  assert.equal(await post(),503);assert.equal(row().state,'retry');assert.equal(row().lease,null);
});
