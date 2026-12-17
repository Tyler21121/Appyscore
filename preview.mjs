import {createServer} from 'node:http';
import {readFileSync,readdirSync} from 'node:fs';
import {onRequestGet} from './functions/reader.js';
const files=new Set(readdirSync('public').filter(p=>/\.(html|css|mjs|txt)$/.test(p)));
for(const path of ['pdf.min.mjs','pdf.worker.min.mjs','pdf-license.txt'])files.add('vendor/'+path);
const headers=Object.fromEntries(readFileSync('public/_headers','utf8').trim().split('\n').slice(1).map(line=>{
  const i=line.indexOf(':');return [line.slice(0,i).trim(),line.slice(i+1).trim()];
}));
createServer(async(req,res)=>{
  if(req.headers.host!=='127.0.0.1:8000'){res.writeHead(403);res.end();return}
  const path=req.url.split('?')[0];
  if(path==='/reader'){
    const response=onRequestGet();
    res.writeHead(200,Object.fromEntries(response.headers));res.end(await response.text());return;
  }
  if(path.startsWith('/api/')){
    res.writeHead(503,{'Content-Type':'application/json'});res.end('{"error":"PAUSED"}');return;
  }
  const name=path==='/'?'index.html':path.slice(1);
  const file=files.has(name)?name:'404.html';
  const type={html:'text/html',css:'text/css',mjs:'text/javascript',txt:'text/plain'}[file.split('.').pop()];
  res.writeHead(files.has(name)?200:404,{...headers,'Content-Type':type+'; charset=utf-8'});
  res.end(readFileSync('public/'+file));
}).listen(8000,'127.0.0.1',()=>console.log('ApplyScore preview at http://127.0.0.1:8000/ — checkout paused'));
