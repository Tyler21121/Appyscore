import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {createHash} from 'node:crypto';
import {database} from './d1.mjs';
import {onRequestGet} from '../functions/reader.js';
import {mainPart} from '../public/docx.mjs';
import {deflateRawSync} from 'node:zlib';

test('local parser files match the integrity pins and frame connections are disabled',async()=>{
  const r=onRequestGet();
  assert.match(r.headers.get('content-security-policy'),/connect-src 'none'/);
  assert.doesNotMatch(await r.text(),/https?:/);
  const pins=[...read('public/read.mjs','utf8').matchAll(/\['(\/[^']+)','sha256-([^']+)'\]/g)];
  assert.equal(pins.length,3);
  for(const [,path,digest] of pins)
    assert.equal(createHash('sha256').update(read('public'+path)).digest('base64'),digest);
});
function part(text,size=Buffer.byteLength(text)){
  const data=deflateRawSync(text),name=Buffer.from('word/document.xml');
  const local=Buffer.alloc(30),central=Buffer.alloc(46),end=Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50);local.writeUInt16LE(8,8);local.writeUInt16LE(name.length,26);
  central.writeUInt32LE(0x02014b50);central.writeUInt16LE(8,10);central.writeUInt32LE(data.length,20);
  central.writeUInt32LE(size,24);central.writeUInt16LE(name.length,28);
  end.writeUInt32LE(0x06054b50);end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);
  end.writeUInt32LE(central.length+name.length,12);end.writeUInt32LE(local.length+name.length+data.length,16);
  return new Uint8Array(Buffer.concat([local,name,data,central,name,end])).buffer;
}
test('DOCX part is bounded and rejects document types and malformed archives',async()=>{
  assert.equal(await mainPart(part('fictional')),'fictional');
  for(const input of [part('<!DOCTYPE sample>'),part('text',1),part('text',4194305),new ArrayBuffer(10)])
    await assert.rejects(mainPart(input));
});
test('sandbox review keeps recent events, holds and old verified history separate after backup restore',()=>{
  const {sql}=database();
  sql.exec(`INSERT INTO orders VALUES ('a',1,999,'usd',null,1,null),('b',1,999,'usd','i',1,null),
    ('c',1,999,'usd',null,1,null),('d',1,999,'usd',null,null,null);
    INSERT INTO notices VALUES ('e','charge.dispute.created',2,null,'i'),('f','paid',unixepoch(),'c',null);`);
  const restored=database().sql;
  for(const table of ['orders','notices']){
    for(const row of sql.prepare('SELECT * FROM '+table).all())
      restored.prepare('INSERT INTO '+table+' VALUES ('+Object.keys(row).map(()=>'?').join(',')+')').run(...Object.values(row));
  }
  const query=read('operations/retention-review.sql','utf8');
  restored.exec('PRAGMA query_only=ON');
  const rows=restored.prepare(query).all();
  assert.deepEqual(rows,sql.prepare(query).all());
  assert.deepEqual(Object.fromEntries(rows.map(x=>[x.category,x.records])),
    {'review verified':1,'review unresolved':1,hold:1,recent:1,'unmatched notices over 90 days':0});
});
