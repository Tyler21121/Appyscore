import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const storage=()=>{
  const m=new Map();
  return {get length(){return m.size},key:i=>[...m.keys()][i],setItem:(k,v)=>m.set(k,v),
    getItem:k=>m.get(k)||null,removeItem:k=>m.delete(k),clear:()=>m.clear()};
};
const session=storage(),device=storage();
for(const [name,value] of [['sessionStorage',session],['localStorage',device]])
  Object.defineProperty(globalThis,name,{value,configurable:true});
let mode,requests,serial=0;
globalThis.confirm=()=>true;
globalThis.fetch=async (path,opts)=>{
  const body=JSON.parse(opts.body);
  requests.push([path,body]);
  if(path==='/api/checkout')return Response.json({id:'cs_test_demo',url:'https://checkout.stripe.com/mock'});
  assert.equal(path,'/api/verify');
  return Response.json({paid:mode==='paid',reason:mode==='refund'?'REFUND':undefined});
};
async function load(search=''){
  const els={};
  const make=()=>({value:'',hidden:false,checked:false,addEventListener(k,f){this[k]=f},replaceChildren(){}});
  for(const [,id] of readFileSync('public/index.html','utf8').matchAll(/ id="([^"]+)"/g))els[id]=make();
  globalThis.document={getElementById:id=>els[id],createElement:make};
  globalThis.location={search,assign(){}};
  const app=await import('../public/app.mjs?test='+serial++);
  await app.ready;
  return els;
}
async function begin(opt=false){
  session.clear();device.clear();requests=[];mode='paid';
  const el=await load();
  el.sample.onclick();el.scan.onclick();el.remember.checked=opt;
  await el.premium.onclick();
  assert.equal(requests[0][0],'/api/checkout');
  assert.deepEqual(Object.keys(requests[0][1]).sort(),['binding','hash']);
  assert.ok(!session.getItem('applyscore:pending').includes('Seeking IT'));
}
test('successful return automatically checks receipt without raw inputs',async()=>{
  await begin();
  const el=await load('?payment=success');
  assert.equal(el.pdf.hidden,false);
  assert.equal(el.score.textContent,'57%');
  assert.equal(requests[1][0],'/api/verify');
  assert.equal(el.resume.value,'');
  assert.equal(device.length,0);
  assert.equal(session.getItem('applyscore:pending'),null);
});
test('cancel, unpaid and refund never unlock',async()=>{
  for(const state of ['cancel','unpaid','refund']){
    await begin();mode=state;
    const el=await load('?payment='+(state==='cancel'?'cancel':'success'));
    assert.equal(el.pdf.hidden,true);
    if(state==='cancel')assert.equal(requests.length,1);
    if(state==='refund')assert.match(el.paymentStatus.textContent,/refund/);
  }
});
test('opt-in recovery after tab closure requires matching analysis',async()=>{
  await begin(true);session.clear();
  const el=await load();
  el.resume.value='SQL';el.job.value='SQL';el.scan.onclick();await el.restore.onclick();
  assert.equal(el.pdf.hidden,true);
  el.sample.onclick();el.scan.onclick();await el.restore.onclick();
  assert.equal(el.pdf.hidden,false);
  el.forget.onclick();
  assert.equal(el.pdf.hidden,true);
  assert.equal(device.length,0);
  await el.restore.onclick();
  assert.equal(el.pdf.hidden,true);
});
test('expired receipts are pruned without server calls',async()=>{
  await begin(true);session.clear();
  const key=device.key(0),saved=JSON.parse(device.getItem(key));
  saved[0].expires=0;device.setItem(key,JSON.stringify(saved));
  const el=await load('?payment=success');
  el.sample.onclick();el.scan.onclick();await el.restore.onclick();
  assert.equal(el.pdf.hidden,true);
  assert.equal(requests.length,1);
  assert.deepEqual(JSON.parse(device.getItem(key)),[]);
});
test('writing is local, clear removes draft, and user content stays out of checkout',async()=>{
  session.clear();device.clear();requests=[];
  const el=await load();
  el.sample.onclick();el.scan.onclick();
  el.bullet.value='Responsible for resolving tickets';
  el.improve.onclick();
  assert.match(el.rewrite.textContent,/Resolved tickets/);
  el.person.value='Fictional Writer';
  el.compose.onclick();
  assert.match(el.draft.value,/Fictional Writer/);
  el.saveLetter.onclick();
  assert.match(el.letterStatus.textContent,/bracketed/);
  assert.equal(requests.length,0);
  await el.premium.onclick();
  assert.equal(requests.length,1);
  assert.ok(!JSON.stringify(requests).includes('Fictional Writer'));
  assert.ok(!session.getItem('applyscore:pending').includes('Fictional Writer'));
  el.clear.onclick();
  assert.equal(el.draft.value,'');
  assert.equal(el.person.value,'');
  assert.equal(el.rewrite.textContent,'');
});
