import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync,backup} from 'node:sqlite';
import {database} from './d1.mjs';
import {json} from '../functions/api/_shared.js';
import {onRequestPost} from '../functions/api/checkout.js';
import {paymentHold,record} from '../lib/store.js';

const origin='https://local.invalid';
function start(DB,extra={}){
  const request=new Request(origin+'/api/checkout',{method:'POST',
    headers:{Origin:origin,'Content-Type':'application/json'},
    body:JSON.stringify({hash:'a'.repeat(64),binding:'b'.repeat(64)})});
  return onRequestPost({request,env:{DB,SITE_ORIGIN:origin,STRIPE_SECRET_KEY:['sk','test','Example'].join('_'),
    STRIPE_PRICE_ID:'price_Example',CHECKOUT_MODE:'sandbox',...extra}});
}
test('server error logging only uses fixed categories, without user or provider text',t=>{
  const log=t.mock.method(console,'error',()=>{});
  json({error:'STORE',message:'private'},503);
  json({error:'private'},502);
  json({error:'private'},403);
  assert.deepEqual(log.mock.calls.map(c=>c.arguments),[
    ['ApplyScore payment service',503,'STORE'],['ApplyScore payment service',502,'OTHER']]);
  log.mock.mockImplementation(()=>{throw Error()});
  assert.equal(json({error:'STORE'},503).status,503);
});
test('missing webhook configuration or payment tables stop new checkout before Stripe',async t=>{
  const network=t.mock.method(globalThis,'fetch',async()=>Response.json({}, {status:503}));
  for(const [sql,cfg,error] of [
    ['', {REQUIRE_DB:'true'},'WEBHOOK_CONFIG'],
    ['ALTER TABLE orders RENAME COLUMN amount TO wrong',{},'STORE'],
    ['DROP TABLE receipt_delivery',{RECEIPT_DELIVERY:'resend-test'},'STORE'],
    ['DROP VIEW dispute_queue',{},'STORE']]){
    const db=database();t.after(()=>db.sql.close());
    if(sql)db.sql.exec(sql);
    const response=await start(db,cfg);
    assert.equal(response.status,503);
    assert.deepEqual(await response.json(),{error});
  }
  assert.equal(network.mock.calls.length,0);
  const db=database();t.after(()=>db.sql.close());
  db.sql.exec('DROP TABLE receipt_delivery');
  await start(db,{REQUIRE_DB:'true',STRIPE_WEBHOOK_SECRET:'whsec_dummy'});
  assert.equal(network.mock.calls.length,1);
});
test('separate SQLite backup restores verification, payment holds, and aggregate health reports',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'applyscore-drill-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const db=database(join(dir,'fixture.db'));
  db.sql.exec(readFileSync('migrations/002-retention.sql','utf8'));
  for(const id of ['ok','refund','case','block'])await record(db,id,id,id==='block'?'blocked':'paid');
  db.sql.exec(`INSERT INTO notices VALUES ('r','charge.refunded',1,NULL,'refund'),
    ('d','charge.dispute.created',2,NULL,'case'),('x','charge.refunded',3,NULL,'unmatched');
    INSERT INTO receipt_delivery VALUES ('ok','retry',1,1,NULL)`);
  const copy=join(dir,'backup.db');
  await backup(db.sql,copy);
  db.sql.close();
  const sql=new DatabaseSync(copy,{readOnly:true});
  try{
    assert.equal(sql.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
    assert.deepEqual(sql.prepare('PRAGMA foreign_key_check').all(),[]);
    const restored={prepare:q=>({bind:(...params)=>({first:()=>sql.prepare(q).get(...params)})})};
    for(const id of ['ok','refund','case','block'])assert.equal(await paymentHold(restored,id,id),id!=='ok');
    const query=name=>sql.prepare(readFileSync('operations/'+name+'.sql','utf8')).get();
    assert.deepEqual({...query('health')},{blocked_orders:1,manual_review:1,unmatched_events:1,recent_over_limit_buckets:0});
    assert.equal(query('mail-health').attention,1);
  }finally{sql.close()}
});
