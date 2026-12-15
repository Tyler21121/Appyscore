import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('help controls build a local summary and clear stale results',async t=>{
  const html=readFileSync('public/support.html','utf8');
  const options=[];
  const controls={topic:{add:o=>options.push(o)},prepare:{},summary:{}};
  for(const name of Object.keys(controls)) assert.ok(html.includes('id="'+name+'"'));
  assert.ok(html.includes('src="/help.mjs"'));
  t.after(()=>{delete globalThis.document;delete globalThis.Option});
  globalThis.document={querySelector:key=>controls[key.slice(1)]};
  globalThis.Option=class {constructor(label,key){this.key=key}};
  await import('../public/help.mjs');
  assert.equal(options.length,6);
  controls.topic.value='pdf';
  controls.prepare.onclick();
  assert.match(controls.summary.textContent,/Downloading the PDF/);
  controls.topic.onchange();
  assert.equal(controls.summary.textContent,'');
});

for (const page of ['support','privacy','terms']) {
  test(page+' uses the approved support address without prefilled data',()=>{
    const html=readFileSync('public/'+page+'.html','utf8');
    const email='t03490925@gmail.com';
    assert.deepEqual([...html.matchAll(/href="mailto:([^"]+)"/g)].map(m=>m[1]),[email]);
    assert.ok(html.includes('>'+email+'</a>'));
  });
}
