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
