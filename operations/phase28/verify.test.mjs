import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync,backup} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {run} from './monitor.mjs';
import {compare} from './compare.mjs';
function fixture(t,file=':memory:'){
 const sql=new DatabaseSync(file);
 t.after(()=>sql.close());
 sql.exec(`CREATE TABLE orders(session_digest TEXT,intent_digest TEXT,verified_at INTEGER,blocked_at INTEGER);
 CREATE TABLE notices(session_digest TEXT,intent_digest TEXT,kind TEXT,occurred INTEGER);
 CREATE TABLE dispute_events(id TEXT);
 CREATE TABLE dispute_reviews(state TEXT);
 CREATE VIEW dispute_queue AS SELECT * FROM dispute_reviews;
 CREATE VIEW payment_history AS SELECT * FROM orders;
 CREATE TABLE limits(hits INTEGER);
 CREATE TABLE receipt_delivery(state TEXT,changed INTEGER);
 INSERT INTO orders VALUES('private','intent',unixepoch()-601,1);`);
 const sent=[];
 return {sql,sent,MODE:'applyscore-preview',MAIL_CHECK:'enabled',
 DB:{prepare:q=>({first:()=>sql.prepare(q).get()})},
 ALERTS:{fetch:async(_,o)=>{sent.push(o.body);return {ok:true}}}};
}
test('only categories cross the binding',async t=>{
 const e=fixture(t);
 e.sql.exec("INSERT INTO notices VALUES(NULL,'other','charge.refunded',1); INSERT INTO dispute_reviews VALUES('unknown'); INSERT INTO receipt_delivery VALUES('sending',unixepoch()-100)");
 assert.deepEqual(await run(e),['webhook','review','unmatched','mail']);
 assert.deepEqual(JSON.parse(e.sent[0]),{scope:'applyscore-preview',alerts:['webhook','review','unmatched','mail']});
});
test('matched event quiet, drill explicit',async t=>{
 const e=fixture(t);
 e.sql.exec("INSERT INTO notices VALUES('private',NULL,'checkout.session.completed',1)");
 assert.deepEqual(await run(e),[]);assert.equal(e.sent.length,0);
 assert.deepEqual(await run({...e,DRILL:'yes'}),['drill']);
});
test('missing mail table reported when enabled',async t=>{
 const e=fixture(t);e.sql.exec('DROP TABLE receipt_delivery');
 assert.deepEqual(await run(e),['webhook','mail_unavailable']);
 assert.deepEqual(await run({...e,MAIL_CHECK:'disabled'}),['webhook']);
});
test('delivery and mode errors surface',async t=>{
 const e=fixture(t);
 await assert.rejects(run({...e,ALERTS:{fetch:async()=>({ok:false})}}),/delivery failed/);
 await assert.rejects(run({...e,MODE:'live'}),/configuration/);
});
test('restored copy matches then altered block detected with identical counts',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'as27-'));
 try{
 const a=join(dir,'a'),b=join(dir,'b');
 const e=fixture(t);await backup(e.sql,a);await backup(e.sql,b);
 compare(a,b);assert.throws(()=>compare(a,a));
 const d=new DatabaseSync(b);d.exec('UPDATE orders SET blocked_at=NULL');d.close();
 assert.throws(()=>compare(a,b),/Mismatch/);
 }finally{rmSync(dir,{recursive:true,force:true})}
});
test('unlinked completions alert after grace period and clear when linked',async t=>{
 const e=fixture(t);
 e.sql.exec(`INSERT INTO notices VALUES('private','intent','checkout.session.completed',1);
 INSERT INTO notices VALUES('foreign',NULL,'checkout.session.completed',unixepoch());`);
 assert.deepEqual(await run(e),[]);
 e.sql.exec("UPDATE notices SET occurred=unixepoch()-601 WHERE session_digest='foreign'");
 assert.deepEqual(await run(e),['unlinked_completion']);
 assert.ok(!e.sent[0].includes('foreign'));
 e.sql.exec("INSERT INTO orders VALUES('foreign',NULL,NULL,NULL)");
 assert.deepEqual(await run(e),[]);
});
test('delayed success without order triggers review',async t=>{
 const e=fixture(t);
 e.sql.exec("INSERT INTO notices VALUES('private',NULL,'checkout.session.async_payment_succeeded',1),('other',NULL,'checkout.session.async_payment_succeeded',1)");
 assert.deepEqual(await run(e),['unlinked_completion']);
});
