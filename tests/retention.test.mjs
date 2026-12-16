import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh,pruneTemporary,pendingKey,retryPrefix,hour,day} from '../public/retention.mjs';
const now=day*10;
for(const [key,limit] of [[pendingKey,day],[retryPrefix+'A',hour]]){
  test(key+' enforces the time boundary',()=>{
    assert.ok(fresh(now-limit+1,limit,now));
    for(const time of [now-limit,now+1,null,String(now),undefined])
      assert.equal(fresh(time,limit,now),false);
  });
}
test('only stale or malformed temporary records are removed',()=>{
  const record=created=>JSON.stringify({created});
  const data=new Map([[pendingKey,record(now-day)],[retryPrefix+'A',record(now-hour)],
    [retryPrefix+'B','{'],[retryPrefix+'C',record(now)],['applyscore-payment:paid','keep'],['other','keep']]);
  pruneTemporary({get length(){return data.size},key:i=>[...data.keys()][i],
    getItem:k=>data.get(k),removeItem:k=>data.delete(k)},now);
  assert.deepEqual([...data.keys()],[retryPrefix+'C','applyscore-payment:paid','other']);
});
import {readFileSync} from 'node:fs';
test('writing fields request private input and static policy defaults to deny',()=>{
  const html=readFileSync('public/index.html','utf8');
  for(const id of ['resume','job','bullet','draft','person','role','company','interest','evidence','passphrase']){
    const field=html.match(new RegExp('<(?:textarea|input) [^>]*id="'+id+'"[^>]*>'))[0];
    assert.match(field,/autocomplete="off"/);
    assert.match(field,/spellcheck="false"/);
  }
  assert.match(readFileSync('public/_headers','utf8'),/Content-Security-Policy: default-src 'none';/);
});
