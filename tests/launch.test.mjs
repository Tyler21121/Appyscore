import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {onRequestGet} from '../functions/reader.js';
import {feedback,receiptEmail} from '../public/launch.mjs';
import {notifyReceipt} from '../lib/mail.js';
import {database} from './d1.mjs';
import {sharedLimit,record} from '../lib/store.js';

test('local scripts confined to opaque reader with fresh nonce',async()=>{
  const response=onRequestGet(),policy=response.headers.get('Content-Security-Policy');
  assert.match(policy,/sandbox allow-scripts;/);
  assert.doesNotMatch(policy,/allow-same-origin/);
  assert.notEqual(policy,onRequestGet().headers.get('Content-Security-Policy'));
  const html=await response.text();
  assert.ok(html.includes(policy.match(/nonce-(\w+)/)[1]));
  assert.doesNotMatch(readFileSync('public/_headers','utf8'),/esm\.sh|jsdelivr/);
  assert.doesNotMatch(readFileSync('public/app.mjs','utf8'),/import\('https:/);
});
test('feedback is limited to fixed labels',()=>{
  assert.equal(feedback('private input','Helpful'),'');
  assert.equal(feedback('payment','secret'),'');
  assert.match(feedback('refund','Blocked'),/Refund review/);
});
test('receipt adapter is off by default and only accepts fictional paid sandbox recipients',async()=>{
  const DB=database(),sent=[];
  await record(DB,'key','intent');
  const env={DB,CHECKOUT_MODE:'sandbox',RECEIPT_MAIL:{fetch:async(url,opts)=>{sent.push(opts);return {ok:true}}}};
  const event={type:'checkout.session.completed',livemode:false};
  const s={livemode:false,metadata:{product:'applyscore-v12'},status:'complete',payment_status:'paid',amount_total:999,currency:'usd',mode:'payment',customer_details:{email:'demo@example.com'}};
  const send=extra=>notifyReceipt(env,event,{...s,...extra},'key','intent');
  await send({});
  env.RECEIPT_DELIVERY='sandbox';
  for(const extra of [{payment_status:'unpaid'},{livemode:true},{amount_total:99},{customer_details:{email:'user@example.org'}}])await send(extra);
  assert.equal(sent.length,0);
  await send({});
  assert.equal(sent.length,1);
  assert.equal(sent[0].headers['Idempotency-Key'],'key');
  assert.deepEqual(JSON.parse(sent[0].body),{to:'demo@example.com',message:receiptEmail()});
  DB.sql.exec("INSERT INTO notices VALUES ('n','charge.refunded',1,null,'intent')");
  await send({});
  assert.equal(sent.length,1);
  assert.doesNotMatch(receiptEmail(),/cs_test_|secret|hash|@/);
});
test('checkout prunes old expired sessions but preserves ambiguous and protected records',async()=>{
  const db=database(),now=40*86400;
  db.sql.exec(readFileSync('migrations/002-retention.sql','utf8'));
  for(const id of ['old','paid','blocked','intent','recent','unknown','conflict']){
    db.sql.prepare("INSERT INTO orders VALUES(?,1,999,'usd',?,?,?)").run(id,id==='intent'?'pi':null,id==='paid'?2:null,id==='blocked'?2:null);
    if(id!=='unknown')db.sql.prepare("INSERT INTO notices VALUES(?,'checkout.session.expired',?,?,NULL)").run(id,id==='recent'?now:1,id);
  }
  db.sql.exec("INSERT INTO notices VALUES('extra','checkout.session.completed',1,'conflict',NULL)");
  await sharedLimit(db,'test','checkout',now*1000);
  assert.deepEqual(db.sql.prepare('SELECT session_digest FROM orders ORDER BY 1').all().map(x=>x.session_digest),['blocked','conflict','intent','paid','recent','unknown']);
  assert.equal(db.sql.prepare("SELECT count(*) n FROM notices WHERE event_digest='old'").get().n,0);
});
test('editing a feedback draft replaces prior selections without nesting mail links',async t=>{
  const controls={'#area':{value:'analysis'},'#rating':{value:'Helpful'},'#feedbackText':{},'#draftMail':{}};
  globalThis.document={querySelector:q=>controls[q]||(controls['#draftMail'].href?controls['#draftMail']:{href:'mailto:support@example.invalid'})};
  t.after(()=>delete globalThis.document);
  await import('../public/contact.mjs');
  controls['#area'].value='refund';
  controls['#area'].onchange();
  controls['#rating'].value='Blocked';
  controls['#rating'].onchange();
  const url=new URL(controls['#draftMail'].href);
  assert.deepEqual(url.searchParams.getAll('body'),['ApplyScore 2.3 sandbox · Refund review · Blocked']);
  assert.equal(url.searchParams.get('body'),controls['#feedbackText'].textContent);
});
test('feedback works without Object.hasOwn and rejects inherited properties',()=>{
  const original=Object.hasOwn;
  try{
    Object.hasOwn=undefined;
    assert.equal(feedback('refund','Blocked'),'ApplyScore 2.3 sandbox · Refund review · Blocked');
    assert.equal(feedback('constructor','Blocked'),'');
  }finally{Object.hasOwn=original}
});
