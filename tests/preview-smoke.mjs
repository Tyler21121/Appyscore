import {readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
const server=spawn(process.execPath,['preview.mjs'],{stdio:['ignore','pipe','inherit']});
try{
 await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Stop any server on port 8000 first')})]);
 const paths=['','vendor/pdf.min.mjs','vendor/pdf.worker.min.mjs',...readdirSync('public').filter(p=>/\.(html|css|mjs|txt)$/.test(p)),'reader','absent.html','api/checkout'];
 for(const path of paths){
   const r=await fetch('http://127.0.0.1:8000/'+path);
   assert.equal(r.status,({'absent.html':404,'api/checkout':503})[path]||200,path);
   const body=await r.text();
   if(path==='reader'){
     assert.match(r.headers.get('Content-Security-Policy'),/sandbox allow-scripts/);
     const script=body.match(/<script[^>]+>([\s\S]*)<\/script>/)[1];
     const {Script}=await import('node:vm');
     new Script(script);
   }
   if(!path){
     assert.match(body,/Phase 1.9.1/);
     const ids=Array.from(body.matchAll(/ id="([^"]+)"/g),m=>m[1]);
     assert.equal(ids.length,new Set(ids).size);
   }
 }
 console.log('PASS',paths.length,'loopback checks including restricted reader, 404 and paused payment route');
}finally{server.kill()}
