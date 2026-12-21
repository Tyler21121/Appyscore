import assert from 'node:assert/strict';
import test from 'node:test';
import {onRequestGet} from '../functions/reader.js';
import {render} from '../lib/report.js';
import {analyze} from '../public/engine.mjs';
import {readFileSync} from 'node:fs';
// Node does not support blob: module imports. Use the exact pinned files locally.
const html=await onRequestGet().text();
const script=html.match(/<script[^>]+>([\s\S]*)<\/script>/)[1];
const deps=['pdf.min.mjs','pdf.worker.min.mjs'].map(f=>new URL('../public/vendor/'+f,import.meta.url));
globalThis.DOMMatrix??=class {};
globalThis.location=new URL('https://local.invalid/reader');
globalThis.parent={};
let deliver;
globalThis.addEventListener=(name,cb)=>{if(name==='message')deliver=cb};
globalThis.fetch=async()=>{throw Error('No network in reader test')};
const local=script.replace('await import(url)','await import(source)');
await import('data:text/javascript;base64,'+Buffer.from(local).toString('base64'));
async function extract(bytes){
 let result;
 await deliver({source:parent,origin:location.origin,ports:[{postMessage:value=>{result=value}}],
  data:{ext:'pdf',modules:deps.map(u=>u.href),bytes:Uint8Array.from(bytes).buffer}});
 return result;
}
test('both local PDF modules are on the security release',()=>{
 for(const file of deps)assert.match(readFileSync(file,'utf8').slice(0,1000),/pdfjsVersion = 6\.2\.108\s/);
});
test('real report round trip in the text-only handler',async()=>{
 const report=analyze('Technical support Windows networking','Windows networking troubleshooting customer support');
 const result=await extract(Buffer.from(render(report)));
 assert.match(result,/ApplyScore/);
 assert.match(result,/Your editing plan/i);
});
test('invalid and oversized PDFs fail closed',async()=>{
 assert.equal(await extract([1,2,3]),null);
 assert.equal(await extract(new Uint8Array(10485761)),null);
});
test('page limit refuses a 51-page PDF before extracting page text',async()=>{
 const ids=Array.from({length:51},(_,i)=>i+3);
 const objects=['<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Count 51 /Kids ['+ids.map(id=>id+' 0 R').join(' ')+'] >>',
  ...ids.map(()=> '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Resources << >> >>')];
 let doc='%PDF-1.4\n',xref='0000000000 65535 f \n';
 for(const [i,body] of objects.entries()){
   xref+=String(doc.length).padStart(10,'0')+' 00000 n \n';
   doc+=(i+1)+' 0 obj\n'+body+'\nendobj\n';
 }
 doc+='xref\n0 54\n'+xref+'trailer\n<< /Size 54 /Root 1 0 R >>\nstartxref\n'+doc.length+'\n%%EOF\n';
 assert.equal(await extract(Buffer.from(doc)),null);
});
