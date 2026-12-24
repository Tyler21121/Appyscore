import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomBytes} from 'node:crypto';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {backup} from 'node:sqlite';
import {database} from './d1.mjs';
import {record,paymentHold} from '../lib/store.js';
import {hash} from '../functions/api/_shared.js';
import {onRequestPost} from '../functions/api/webhook.js';
import {run} from '../operations/phase28/monitor.mjs';
import {compare} from '../operations/phase28/compare.mjs';

test('release labels stay consistent',()=>{
 for(const file of ['index.html','launch.mjs','contact.mjs','help.mjs'])
  assert.match(readFileSync('public/'+file,'utf8'),/ApplyScore (?:· Phase )?2[.]9\b/);
});

test('signed preview flow, receipt failure, alert, replay, refund and recovery',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'applyscore29-'));
 const source=join(dir,'source.db'),copy=join(dir,'copy.db');
 const DB=database(source),origin='https://preview.invalid';
 t.after(()=>{DB.sql.close();rmSync(dir,{recursive:true,force:true})});
 DB.sql.exec(readFileSync('migrations/002-retention.sql','utf8'));
 const secret='whsec_'+randomBytes(32).toString('hex');
 const id='cs_test_Local',intent='pi_Local',sid=await hash(id),pi=await hash(intent);
 const mail=[],alerts=[];
 const env={DB,SITE_ORIGIN:origin,STRIPE_WEBHOOK_SECRET:secret,CHECKOUT_MODE:'sandbox',
  RECEIPT_DELIVERY:'sandbox',RECEIPT_MAIL:{fetch:async(_,o)=>{mail.push(o);return {ok:mail.length>1}}}};
 const monitor=()=>run({MODE:'applyscore-preview',MAIL_CHECK:'enabled',
  DB:{prepare:q=>({first:()=>DB.sql.prepare(q).get()})},
  ALERTS:{fetch:async(_,o)=>{alerts.push(JSON.parse(o.body));return {ok:true}}}});
 async function send(host,evt,type='checkout.session.completed'){
  const now=Math.floor(Date.now()/1000);
  const body=JSON.stringify({id:evt,created:now,type,livemode:false,data:{object:{
   id:type==='charge.refunded'?'ch_Test':id,livemode:false,success_url:host+'/?payment=success',
   metadata:{product:'applyscore-v12'},payment_intent:intent,mode:'payment',status:'complete',
   payment_status:'paid',amount_total:999,currency:'usd',customer_details:{email:'demo@example.com'}}}});
  const sig=createHmac('sha256',secret).update(now+'.'+body).digest('hex');
  return onRequestPost({env,request:new Request(origin+'/api/webhook',{method:'POST',body,
   headers:{'Stripe-Signature':'t='+now+',v1='+sig}})});
 }
 await record(DB,sid,pi,'paid');
 assert.equal((await (await send('https://other.invalid','evt_Other')).json()).ignored,true);
 assert.equal(mail.length,0);
 assert.equal((await send(origin,'evt_Test')).status,503);
 assert.deepEqual(await monitor(),['mail']);
 assert.deepEqual(alerts,[{scope:'applyscore-preview',alerts:['mail']}]);
 for(let i=0;i<2;i++)assert.equal((await send(origin,'evt_Test')).status,200);
 assert.equal(mail.length,2);
 assert.equal(mail[0].headers['Idempotency-Key'],mail[1].headers['Idempotency-Key']);
 assert.equal(DB.sql.prepare('SELECT COUNT(*) n FROM notices').get().n,1);
 assert.equal(DB.sql.prepare('SELECT state FROM receipt_delivery').get().state,'accepted');
 assert.deepEqual(await monitor(),[]);
 assert.equal(await paymentHold(DB,sid,pi),false);
 assert.equal((await send(origin,'evt_Refund','charge.refunded')).status,200);
 assert.equal(await paymentHold(DB,sid,pi),true);
 await backup(DB.sql,copy);
 compare(source,copy);
 const restored=database(copy);
 try{assert.equal(await paymentHold(restored,sid,pi),true)}
 finally{restored.sql.close()}
});
