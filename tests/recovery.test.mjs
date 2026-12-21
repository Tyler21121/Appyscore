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
  if(['FAILED','PROCESSING'].includes(mode))return Response.json({paid:false,reason:mode});
  if(mode==='open')return Response.json({paid:false,resume:'https://checkout.stripe.com/existing'});
  if(mode==='expired')return Response.json({paid:false,expired:true});
  if(mode==='outage')return Response.json({error:'TRANSPORT'},{status:502});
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
  if(opt)el.vaultPass.value='my fictional password';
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
  el.sample.onclick();el.scan.onclick();el.vaultPass.value='my fictional password';await el.restore.onclick();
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

for(const state of ['paid','open','expired','unpaid','outage','refund']){
  test('repeat Unlock checks saved receipt first — '+state,async()=>{
    await begin();
    mode=state;
    const el=await load('?payment=cancel');
    let destination='';
    location.assign=url=>{destination=url};
    await el.premium.onclick();
    assert.equal(requests[1][0],'/api/verify');
    assert.equal(requests.filter(([path])=>path==='/api/checkout').length,state==='expired'?2:1);
    assert.equal(!el.pdf.hidden,state==='paid');
    assert.equal(destination,state==='open'?'https://checkout.stripe.com/existing':
      state==='expired'?'https://checkout.stripe.com/mock':'');
    assert.ok(!JSON.stringify([...Array(session.length)].map((_,i)=>session.getItem(session.key(i)))).includes('https://checkout'));
  });
}
test('lost response reuses the binding and Forget removes it',async t=>{
  session.clear();device.clear();
  const el=await load();
  el.sample.onclick();el.scan.onclick();
  const original=globalThis.fetch;
  t.after(()=>{globalThis.fetch=original});
  const attempts=[];
  globalThis.fetch=async (_,opts)=>{attempts.push(JSON.parse(opts.body));throw Error('offline')};
  await el.premium.onclick();await el.premium.onclick();
  assert.equal(attempts.length,2);
  assert.deepEqual(attempts[0],attempts[1]);
  el.forget.onclick();
  assert.equal(session.length,0);
  await el.premium.onclick();
  assert.notEqual(attempts[2].binding,attempts[0].binding);
});
test('expired attempts do not accumulate in remembered or tab receipts',async()=>{
  await begin(true);
  mode='expired';
  const el=await load('?payment=cancel');
  el.remember.checked=true;el.vaultPass.value='my fictional password';
  await el.premium.onclick();
  const key='applyscore-payment:'+requests[0][1].hash;
  assert.equal(JSON.parse(session.getItem(key)).length,1);
  assert.equal(JSON.parse(device.getItem('applyscore:receipts')).length,1);
});

test('fresh device restores only a matching Stripe-verified encrypted receipt',async()=>{
  const {seal,unseal}=await import('../public/transfer.mjs');
  await begin();
  const key='applyscore-payment:'+requests[0][1].hash;
  const [receipt]=JSON.parse(session.getItem(key));
  const pass='fictional example passphrase';
  const text=await seal({...receipt,resume:'must omit'},pass);
  assert.ok(!text.includes(receipt.secret)&&!text.includes(receipt.id));
  assert.deepEqual(await unseal(text,pass),receipt);
  const box=JSON.parse(text);
  box.data=(box.data[0]==='A'?'B':'A')+box.data.slice(1);
  await assert.rejects(unseal(JSON.stringify(box),pass));
  await assert.rejects(seal(receipt,'weak'));
  session.clear();device.clear();requests=[];
  const el=await load();
  el.sample.onclick();el.scan.onclick();
  async function restore(password){
    el.passphrase.value=password;
    el.importReceipt.files=[{size:text.length,text:async()=>text}];
    await el.importReceipt.onchange();
    assert.equal(el.passphrase.value,'');
  }
  await restore('wrong long passphrase');
  assert.equal(requests.length,0);
  el.resume.value='Different role';el.resume.input();el.scan.onclick();
  await restore(pass);
  assert.equal(requests.length,0);
  el.sample.onclick();el.scan.onclick();
  mode='refund';await restore(pass);
  assert.equal(el.pdf.hidden,true);assert.equal(session.getItem(key),null);
  mode='paid';await restore(pass);
  assert.equal(el.pdf.hidden,false);assert.equal(el.exportReceipt.hidden,false);
  assert.deepEqual(JSON.parse(session.getItem(key)),[receipt]);
  assert.equal(requests.length,2);
  for(const [path,body] of requests){assert.equal(path,'/api/verify');assert.deepEqual(body,receipt)}
});

test('lock removes only the unlocked receipt and requires recovery',async()=>{
  await begin(true);
  const el=await load('?payment=success');
  session.setItem('other','keep');
  await el.lockReceipt.onclick();
  assert.equal(el.pdf.hidden,true);
  assert.equal(el.emailCopy.hidden,true);
  assert.equal(device.length,0);
  assert.equal(session.getItem('other'),'keep');
  await el.restore.onclick();
  assert.match(el.paymentStatus.textContent,/No receipt/);
});
test('refunded purchase cannot generate a new receipt email',async()=>{
  await begin();
  const el=await load('?payment=success');
  mode='refund';
  await el.emailCopy.onclick();
  assert.equal(el.pdf.hidden,true);
  assert.match(el.paymentStatus.textContent,/refund/);
});

test('sample, repeated analysis and clear work without replaceChildren',async()=>{
  session.clear();device.clear();
  const el=await load();
  for(const id of ['matched','missing','tips','bands']){
    el[id].replaceChildren=undefined;
    el[id].appendChild=()=>{};
  }
  for(let i=0;i<2;i++){
    el.sample.onclick();el.scan.onclick();
    assert.equal(el.score.textContent,'57%');
    el.clear.onclick();
    assert.equal(el.score.textContent,'');
    assert.equal(el.results.hidden,true);
  }
});

test('encrypted browser recovery fails closed before a duplicate checkout',async()=>{
  await begin(true);
  const [tab]=JSON.parse(session.getItem('applyscore-payment:'+requests[0][1].hash));
  const data=device.getItem('applyscore:receipts');
  for(const value of [tab.id,tab.secret,'my fictional password'])assert.ok(!data.includes(value));
  session.clear();
  const el=await load();
  el.sample.onclick();el.scan.onclick();
  el.vaultPass.value='wrong fictional password';
  await el.premium.onclick();
  assert.equal(requests.length,1);
  assert.equal(el.vaultPass.value,'');
  assert.match(el.paymentStatus.textContent,/passphrase/);
});
test('legacy receipt can migrate after verification',async()=>{
  await begin();
  const [tab]=JSON.parse(session.getItem('applyscore-payment:'+requests[0][1].hash));
  device.setItem('applyscore:receipts',JSON.stringify([{...tab,expires:Date.now()+600000}]));
  session.clear();
  const el=await load();
  el.sample.onclick();el.scan.onclick();el.remember.checked=true;
  el.vaultPass.value='my fictional password';
  await el.restore.onclick();
  assert.equal(el.pdf.hidden,false);
  assert.ok(!device.getItem('applyscore:receipts').includes(tab.secret));
});
test('locked sibling receipt does not hide a valid paid backup',async()=>{
  await begin(true);session.clear();
  const key='applyscore:receipts', [good]=JSON.parse(device.getItem(key));
  device.setItem(key,JSON.stringify([{...good,tag:'a'.repeat(64),box:'invalid'},good]));
  const el=await load();
  el.sample.onclick();el.scan.onclick();el.vaultPass.value='my fictional password';
  await el.restore.onclick();
  assert.equal(el.pdf.hidden,false);
  assert.equal(el.vaultPass.value,'');
  assert.deepEqual(requests.map(x=>x[0]),['/api/checkout','/api/verify']);
});

test('confirmation requires paid verification and disappears after lock',async()=>{
  await begin();
  const el=await load('?payment=success');
  assert.equal(el.confirmation.hidden,false);
  assert.equal(el.restore.hidden,true);
  assert.equal(el.saveOptions.hidden,true);
  await el.lockReceipt.onclick();
  assert.equal(el.confirmation.hidden,true);
  assert.equal(el.restore.hidden,false);
});
test('canceled and unpaid returns have a visible recovery path',async()=>{
  for(const value of ['cancel','unpaid']){
    await begin();mode=value;
    const el=await load('?payment='+(value==='cancel'?'cancel':'success'));
    assert.equal(el.confirmation.hidden,true);assert.equal(el.restore.hidden,false);
    assert.match(el.paymentStatus.textContent,/Restore/i);
  }
});
test('encrypted backup for the earlier scoring engine still requires verification',async()=>{
  const {seal}=await import('../public/transfer.mjs');
  const {analyze}=await import('../public/legacy.mjs');
  await begin();
  const [receipt]=JSON.parse(session.getItem('applyscore-payment:'+requests[0][1].hash));
  session.clear();device.clear();requests=[];
  const el=await load();
  el.sample.onclick();el.job.value="Requirements: MS 365 and Windows";el.scan.onclick();
  const old=analyze(el.resume.value,el.job.value);
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(old)));
  const hash=Buffer.from(bytes).toString('hex');
  const modern=(await import("../public/engine.mjs")).analyze(el.resume.value,el.job.value);assert.notDeepEqual(old,modern);
  const pass='fictional example passphrase';
  const text=await seal({...receipt,hash},pass);
  for(const state of ['refund','paid']){
    mode=state;el.passphrase.value=pass;
    el.importReceipt.files=[{size:text.length,text:async()=>text}];
    await el.importReceipt.onchange();
    assert.equal(el.pdf.hidden,state!=='paid');
    assert.equal(requests.at(-1)[1].hash,hash);
  }
});
test('pending and failed returns stay locked and do not create another checkout',async()=>{
  for(const state of ['FAILED','PROCESSING']){
    await begin();mode=state;
    const el=await load('?payment=success');
    await el.premium.onclick();
    assert.match(el.paymentStatus.textContent,state==='FAILED'?/Payment failed/:/still unconfirmed/);
    assert.equal(el.pdf.hidden,true);
    assert.equal(requests.filter(([path])=>path==='/api/checkout').length,1);
  }
});

test('return from browser history rechecks a pending payment without creating another session',async t=>{
  const listeners={};
  t.after(()=>{delete globalThis.addEventListener});
  globalThis.addEventListener=(name,cb)=>{listeners[name]=cb};
  await begin();
  const el=await load();
  const pending=session.getItem('applyscore:pending');
  el.sample.onclick();el.scan.onclick();
  session.setItem('applyscore:pending',pending);
  listeners.pageshow({persisted:true});
  for(let n=0;n<50&&el.pdf.hidden;n++)await new Promise(resolve=>setTimeout(resolve,5));
  assert.equal(el.pdf.hidden,false);
  assert.equal(session.getItem('applyscore:pending'),null);
  listeners.pageshow({persisted:true});
  assert.equal(el.pdf.hidden,true);
  assert.deepEqual(requests.map(r=>r[0]),['/api/checkout','/api/verify']);
});
test('web lock contention never creates a second checkout',async t=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  t.after(()=>{if(original)Object.defineProperty(globalThis,'navigator',original);else delete globalThis.navigator});
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{locks:{request:async(name,options,fn)=>{
    assert.equal(name,'applyscore:checkout');
    assert.equal(options.ifAvailable,true);
    return fn(null);
  }}}});
  session.clear();device.clear();requests=[];
  const el=await load();
  el.sample.onclick();el.scan.onclick();
  await el.premium.onclick();
  assert.match(el.paymentStatus.textContent,/another tab/);
  assert.equal(requests.length,0);
});
test('multiple open sessions do not suggest another payment or redirect',async()=>{
  await begin();
  const el=await load('?payment=cancel');
  const key='applyscore-payment:'+requests[0][1].hash;
  const [saved]=JSON.parse(session.getItem(key));
  session.setItem(key,JSON.stringify([saved,{...saved,id:'cs_test_Second'}]));
  mode='open';
  await el.restore.onclick();
  assert.match(el.paymentStatus.textContent,/Multiple checkouts/);
  await el.premium.onclick();
  assert.equal(requests.filter(r=>r[0]==='/api/checkout').length,1);
  assert.equal(el.pdf.hidden,true);
});
