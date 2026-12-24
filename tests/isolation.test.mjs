import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomBytes} from 'node:crypto';
import {database} from './d1.mjs';
import {onRequestPost} from '../functions/api/webhook.js';
import {hash} from '../functions/api/_shared.js';
import {record} from '../lib/store.js';
const origin='https://preview.invalid',id='cs_test_Isolation';
function fixture(t){
 const DB=database(),secret='whsec_'+randomBytes(32).toString('hex');
 t.after(()=>DB.sql.close());
 const count=()=>DB.sql.prepare('SELECT COUNT(*) AS n FROM notices').get().n;
 async function post(url,type='checkout.session.completed',site=origin){
  const now=Math.floor(Date.now()/1000);
  const body=JSON.stringify({id:'evt_Isolation',type,created:now,livemode:false,data:{object:{
   id:type.startsWith('charge.')?'ch_Isolation':id,livemode:false,success_url:url,
   payment_intent:'pi_Isolation',metadata:{product:'applyscore-v12'}}}});
  const sig=createHmac('sha256',secret).update(now+'.'+body).digest('hex');
  return onRequestPost({request:new Request(origin+'/api/webhook',{method:'POST',body,
   headers:{'Stripe-Signature':'t='+now+',v1='+sig}}),env:{DB,SITE_ORIGIN:site,STRIPE_WEBHOOK_SECRET:secret}});
 }
 return {DB,post,count};
}
for(const type of ['completed','expired','async_payment_succeeded','async_payment_failed']){
 test('foreign session ignored before storage '+type,async t=>{
  const {post,count}=fixture(t);
  const r=await post('https://main.invalid/?payment=success','checkout.session.'+type);
  assert.equal(r.status,200);assert.equal((await r.json()).ignored,true);assert.equal(count(),0);
 });
}
test('preview accepts one copy of an early matching completion',async t=>{
 const {post,count}=fixture(t);
 for(let i=0;i<2;i++)assert.equal((await post(origin+'/?payment=success')).status,200);
 assert.equal(count(),1);
});
test('legacy snapshot waits for its local order',async t=>{
 const {DB,post,count}=fixture(t);
 assert.equal((await post(null)).status,503);assert.equal(count(),0);
 await record(DB,await hash(id));assert.equal((await post(null)).status,200);assert.equal(count(),1);
});
test('wrong configured host requests retry',async t=>{
 const {post,count}=fixture(t);
 assert.equal((await post(origin+'/?payment=success',undefined,'https://other.invalid')).status,503);
 assert.equal(count(),0);
});
test('early refund still stored',async t=>{
 const {post,count}=fixture(t);
 assert.equal((await post(null,'charge.refunded')).status,200);assert.equal(count(),1);
});
