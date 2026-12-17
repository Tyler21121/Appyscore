import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomBytes} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {database} from './d1.mjs';
import {record,sharedLimit} from '../lib/store.js';
import {onRequestPost} from '../functions/api/webhook.js';
import {hash} from '../functions/api/_shared.js';
const key='whsec_'+randomBytes(24).toString('hex');
const now=()=>Math.floor(Date.now()/1000);
const session='cs_test_Fiction',intent='pi_Demo';
function event(type='checkout.session.completed',id='evt_Test'){
  return {id,created:now(),type,livemode:false,data:{object:{id:session,livemode:false,
    payment_intent:intent,metadata:{product:'applyscore-v12'},email:'omit@example.invalid'}}};
}
function post(DB,e,{t=now(),tamper=false,secret=key}={}){
  const raw=JSON.stringify(e);
  const sig=createHmac('sha256',secret).update(t+'.'+raw).digest('hex');
  const request=new Request('https://example.invalid/api/webhook',{method:'POST',body:raw+(tamper?' ':''),
    headers:{'Stripe-Signature':'t='+t+',v1='+'0'.repeat(64)+',v1='+sig}});
  return onRequestPost({request,env:{DB,STRIPE_WEBHOOK_SECRET:key}});
}
test('signed duplicate notices are idempotent, omit raw details and never grant access',async()=>{
  const db=database();
  await record(db,await hash(session));
  for(let i=0;i<2;i++)assert.equal((await post(db,event())).status,200);
  const rows=db.sql.prepare('SELECT * FROM payment_history').all();
  assert.equal(rows.length,1);assert.equal(rows[0].verified_at,null);
  assert.doesNotMatch(JSON.stringify(db.sql.prepare('SELECT * FROM notices').all()),/cs_test_|pi_Demo|omit@/);
});
test('stale, future, forged, altered and live events are refused',async()=>{
  const db=database();
  for(const opts of [{t:now()-400},{t:now()+400},{secret:'wrong'},{tamper:true}])
    assert.equal((await post(db,event(),opts)).status,400);
  assert.equal((await post(db,{...event(),livemode:true})).status,400);
  assert.equal(db.sql.prepare('SELECT count(*) n FROM notices').get().n,0);
});
test('refund before completion joins later without overwriting history',async()=>{
  const db=database(),sid=await hash(session);
  await record(db,sid);
  const refund=event('charge.refunded','evt_Refund');
  refund.data.object.id='ch_Example';
  await post(db,refund);
  await post(db,event());
  assert.equal(db.sql.prepare('SELECT count(*) n FROM payment_history').get().n,2);
  await record(db,sid,await hash(intent),'blocked');
  await record(db,sid,await hash(intent),'paid');
  assert.ok(db.sql.prepare('SELECT blocked_at FROM orders').get().blocked_at);
});
test('unsupported notifications ignored and database failures ask for retry',async()=>{
  const db=database();
  assert.equal((await (await post(db,event('customer.created'))).json()).ignored,true);
  assert.equal((await post(null,event())).status,503);
  db.sql.close();
  assert.equal((await post(db,event())).status,503);
});
test('orders persist after restart, counters shared between two connections and old windows pruned',async t=>{
  const folder=mkdtempSync(join(tmpdir(),'as17-'));
  t.after(()=>rmSync(folder,{force:true,recursive:true}));
  const path=join(folder,'sandbox.db');
  const a=database(path),b=database(path);
  await record(a,await hash(session),await hash(intent),'paid');
  for(let i=0;i<6;i++)assert.equal(await sharedLimit(i%2?a:b,'client','checkout',0),0);
  a.sql.close();
  assert.equal(await sharedLimit(b,'client','checkout',59000),1);
  assert.equal(await sharedLimit(b,'client','verify',59000),0);
  assert.equal(await sharedLimit(b,'client','checkout',120000),0);
  assert.equal(b.sql.prepare('SELECT count(*) n FROM limits').get().n,1);
  b.sql.close();
  const c=database(path);
  assert.ok(c.sql.prepare('SELECT verified_at FROM orders').get().verified_at);
  c.sql.close();
});
test('oversized webhook body and missing signature fail before storage',async()=>{
  const db=database();
  const request=new Request('https://example.invalid/api/webhook',{method:'POST',body:'{}'});
  assert.equal((await onRequestPost({request,env:{DB:db,STRIPE_WEBHOOK_SECRET:key}})).status,400);
  assert.equal((await post(db,{...event(),padding:'x'.repeat(262145)})).status,413);
  assert.equal(db.sql.prepare('SELECT count(*) n FROM notices').get().n,0);
});

import {paymentHold} from '../lib/store.js';
import {readFileSync} from 'node:fs';
const approve=readFileSync('operations/review-win.sql','utf8');
async function fixture(){
  const db=database(),pi=await hash(intent),sid=await hash(session);
  await record(db,sid,pi,'paid');
  const add=async(code,status)=>{
    const e=event('charge.dispute.'+(status==='open'?'created':'closed'),'evt_'+code+status);
    e.data.object.id='dp_'+code;e.data.object.status=status;
    e.created=now()-(status==='open'?60:10);
    assert.equal((await post(db,e)).status,200);
    return await hash(e.id);
  };
  return {db,add,hold:()=>paymentHold(db,sid,pi),review:k=>db.sql.prepare(approve).run(k).changes,
    state:()=>db.sql.prepare('SELECT state FROM dispute_queue').get()?.state};
}
test('signed win delivered first requires matching open and operator approval',async()=>{
  const {db,add,hold,review,state}=await fixture();
  const key=await add('A','won');
  assert.equal(review(key),0);assert.equal(await hold(),true);
  await add('A','open');await add('A','won');
  assert.equal(state(),'review win');assert.equal(await hold(),true);
  assert.equal(review(key),1);assert.equal(review(key),0);
  assert.equal(await hold(),false);
  assert.doesNotMatch(JSON.stringify(db.sql.prepare('SELECT * FROM dispute_events').all()),/dp_A|evt_A/);
  await add('A','lost');assert.equal(await hold(),true);
});
test('independent disputes must each be resolved and refund still overrides',async()=>{
  const {db,add,hold,review}=await fixture();
  for(const name of ['A','B']){await add(name,'open');await add(name,'won')}
  review(await hash('evt_Awon'));assert.equal(await hold(),true);
  review(await hash('evt_Bwon'));assert.equal(await hold(),false);
  await post(db,event('charge.refunded','evt_Back'));assert.equal(await hold(),true);
});
test('unknown and lost outcomes stay locked',async()=>{
  for(const outcome of ['lost','unrecognized']){
    const {add,hold,review}=await fixture();
    await add('A','open');assert.equal(review(await add('A',outcome)),0);
    assert.equal(await hold(),true);
  }
});
test('legacy events remain on hold after additive migration and reapplication',async()=>{
  const {db,hold}=await fixture();
  db.sql.prepare("INSERT INTO notices VALUES ('old','charge.dispute.closed',1,null,?)").run(await hash(intent));
  db.sql.exec(readFileSync('migrations/003-dispute-review.sql','utf8'));
  assert.equal(await hold(),true);
  assert.equal(db.sql.prepare(readFileSync('operations/dispute-counts.sql','utf8')).get().state,'unknown');
});
test('operator review cannot clear earlier blocks',async()=>{
  const {db,add,hold,review}=await fixture();
  await record(db,await hash(session),await hash(intent),'blocked');
  await add('A','open');assert.equal(review(await add('A','won')),0);assert.equal(await hold(),true);
});
