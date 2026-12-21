import {stopReader,readDocument} from './read.mjs';
import {receiptEmail} from './launch.mjs';
import {pendingKey,retryPrefix,fresh,pruneTemporary,hour,day} from './retention.mjs';
import {seal,unseal} from './transfer.mjs';
import {breakdown,improve,letter} from './coach.mjs';
import {analyze as legacy} from './legacy.mjs';
import {analyze} from './engine.mjs';
const $=id=>document.getElementById(id);let report=null;let grant=null;const status=t=>$('status').textContent=t;
let revision=0;
// Do not restore passphrases when navigating back from hosted Checkout.
globalThis.addEventListener?.('pagehide',()=>{
  $('vaultPass').value=$('passphrase').value=$('importReceipt').value='';
});
function reset(){stopReader();$('vaultPass').value=$('passphrase').value=$('importReceipt').value='';clearTools();revision++;try{sessionStorage.removeItem('applyscore:pending')}catch{}notice("");$("scan").disabled=false;report=null;grant=null;$('results').hidden=true;}
for(const id of ['resume','job'])$(id).addEventListener('input',reset);
$('clear').onclick=()=>{$('resume').value=$('job').value=$('file').value='';$('remember').checked=false;reset();status('Cleared. Saved receipts remain until you choose Forget saved receipts.');};
$('sample').onclick=()=>{$('resume').value='IT support specialist with Windows, networking, troubleshooting and customer service experience.';$('job').value='Seeking IT support specialist with Windows, networking, troubleshooting, Active Directory, Microsoft 365 and cybersecurity experience.';reset();$('workspace').scrollIntoView?.({block:'start'});status('Example loaded. Select Analyze resume.');};
$('file').onchange=async()=>{const f=$('file').files[0];if(!f)return;$('file').value='';reset();const ticket=revision;$("resume").value="";if(f.size>10*1024*1024){status('File exceeds 10 MB.');return;}status('Reading document…');$('scan').disabled=true;try{let text;const ext=f.name.split('.').pop().toLowerCase();if(ext==='txt')text=await f.text();else text=await readDocument(f,ext);if(ticket!==revision)return;if(!text.trim())throw Error('No selectable text found. Scanned PDFs need OCR; paste text instead.');$('resume').value=text;status('Document loaded.');}catch(e){if(ticket!==revision)return;status('Could not read document. For scanned PDFs use OCR, or paste text instead.');}finally{if(ticket===revision)$('scan').disabled=false;}};
function replaceContent(target,...children){
  if(typeof target.replaceChildren==='function')return target.replaceChildren(...children);
  target.textContent='';
  for(const child of children)target.appendChild(child);
}
function tags(id,items){replaceContent($(id),...items.map(t=>{const el=document.createElement('span');el.textContent=t;return el;}));}
function show(){
  $('confirmation').hidden=!grant;
  $('checkoutIntro').hidden=$('saveOptions').hidden=$('restore').hidden=!!grant;
  $('emailCopy').hidden=$('lockReceipt').hidden=!grant;
$('exportReceipt').hidden=!grant;refreshTools(); $('score').textContent=report.score+'%';$('summary').textContent=`${report.matched.length} of ${report.terms.length} terms matched (required terms weighted twice).`;tags('matched',report.matched.length?report.matched:['None']);tags('missing',report.missing.length?report.missing:['No missing keywords detected']);replaceContent($('tips'),...report.tips.map(t=>{const li=document.createElement('li');li.textContent=t;return li;}));$('results').hidden=false;$('pdf').hidden=!grant;$('premium').hidden=!!grant; }
$('scan').onclick=()=>{if(!$('resume').value.trim()||!$('job').value.trim()){status('Enter both fields.');return;}if(report&&!$('results').hidden){$('results').scrollIntoView?.({block:'start'});return;}reset();report=analyze($('resume').value,$('job').value);if(report.score===null){status('No usable terms.');return;}show();status('Analysis complete.');$('results').scrollIntoView?.({block:'start'});};
async function digest(r){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(r))))].map(x=>x.toString(16).padStart(2,'0')).join('');}
const notice=t=>$('paymentStatus').textContent=t;
const errors={
  FAILED:'Payment failed or was canceled. Your report remains locked. Open Help before trying another payment.',
  PROCESSING:'Payment is still unconfirmed. Wait and choose Restore purchase. Do not pay again.',
  SIZE:'Report too large. Shorten the input.',
  REFUND:'This payment has a full or partial refund. New downloads are disabled. Open Help for a refund review.',
  REVIEW:'This payment needs review. Contact Help before paying again.',
  DISPUTE:'Downloads are paused because the payment is disputed.',
  CHARGE_PENDING:'Payment details unavailable. Retry Restore before paying again.',
  LOCKED:'No eligible payment was found.',
  SITE_ORIGIN:'Check SITE_ORIGIN in the active Pages environment.',
  ORIGIN:'Open the exact HTTPS site configured in SITE_ORIGIN.',
  PAUSED:'New checkouts are paused. Existing Stripe links cannot be reopened here. Choose Restore purchase to check a payment.',
  TEST_KEY:'Configure STRIPE_SECRET_KEY with a test secret in Pages.',
  PRICE_CONFIG:'Set STRIPE_PRICE_ID in Pages to the sandbox price ID beginning with price_.',
  PRICE:'Check that the active price and secret belong to the same Stripe sandbox.',
  PRICE_MISMATCH:'Checkout stopped. The Stripe line item must match the selected $9.99 USD one-time price.',
  PARAMETERS:'Stripe rejected a checkout parameter. Check Workbench Logs.',
  WEBHOOK_CONFIG:'Checkout is temporarily unavailable. No new session was created. Contact Help.',
  STORE:'Payment storage is unavailable. Wait and try Restore before paying again.',
  THROTTLED:'Too many attempts. Wait one minute and use Restore purchase before trying again.',
  RATE_LIMIT:'Too many Stripe requests. Wait before retrying.',
  PERMISSION:'Stripe denied access. Check the sandbox key permissions.',
  AUTH:'Stripe rejected the test credentials. Check the Pages secret.',
  INPUT:'Invalid report or session. Analyze again.',
  SESSION:'Stripe did not return a matching open checkout. Choose Restore purchase or contact Help before paying again.',
  REQUEST_SETUP:'REQUEST_SETUP — The server could not prepare checkout. Check the Pages runtime.',
  TRANSPORT:'TRANSPORT — The server received no usable HTTP response. Check the connection to Stripe.',
  TIMEOUT:'TIMEOUT — The request timed out. Check for an existing session before retrying.',
  RESPONSE:'RESPONSE — The server could not read the checkout response.',
  HANDLER:'HANDLER — The Pages function could not process the request.',
  UPSTREAM_5XX:'UPSTREAM_5XX — The payment service returned a server error.',
  UPSTREAM_OTHER:'UPSTREAM_OTHER — Unexpected payment service status. Check the sandbox logs.',
  PROVIDER:'Stripe request failed. Check test logs and retry.'
};
async function api(path,body){
  let res,data;
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),18000);
  try {
    res=await fetch('/api/'+path,{
      method:'POST',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(body),signal:controller.signal
    });
    if(path==='report'&&res.ok&&res.headers.get('content-type')==='application/pdf')return await res.blob();
    data=await res.json().catch(()=>null);
  } catch {
    throw Error(path==='checkout'?
      'Checkout could not connect. Stay in this tab and retry Unlock with the same inputs. If you already paid, use Restore purchase first.':
      'Payment could not be checked. Stay in this tab and retry Restore purchase before paying again.');
  }
  finally {clearTimeout(timer)}
  if(!data || [404,405,501].includes(res.status))
    throw Error('Check Pages Functions at /api/'+path+' (HTTP '+res.status+').');
  if(!res.ok) throw Error(Object.prototype.hasOwnProperty.call(errors,data.error)?errors[data.error]:
    'Payment request failed (HTTP '+res.status+').');
  return data;
}

function retrySecret(hash){
  const key=retryPrefix+hash;
  const prior=parse(sessionStorage,key,null);

  if(fresh(prior?.created,hour) && /^[a-f0-9]{64}$/.test(prior?.secret))return prior.secret;
  const secret=[...crypto.getRandomValues(new Uint8Array(32))]
    .map(x=>x.toString(16).padStart(2,'0')).join('');
  sessionStorage.setItem(key,JSON.stringify({secret,created:Date.now()}));
  return secret;
}

const prefix='applyscore-payment:';
const deviceKey='applyscore:receipts';
const lifetime=30*86400000;
function validReceipt(s){
  return !!s && /^cs_test_[a-zA-Z0-9]+$/.test(s.id)&&
    /^[a-f0-9]{64}$/.test(s.hash)&&/^[a-f0-9]{64}$/.test(s.secret);
}
function parse(store,key,fallback){
  try {return JSON.parse(store.getItem(key))??fallback} catch {return fallback}
}
function remembered(){
  try{
    const list=parse(localStorage,deviceKey,[]);
    const active=list.filter(s=>(validReceipt(s)||sealed(s))&&Number.isSafeInteger(s.expires)&&s.expires>Date.now()&&s.expires<=Date.now()+lifetime);
    if(active.length!==list.length){
      try{localStorage.setItem(deviceKey,JSON.stringify(active))}catch{}
    }
    return active;
  }catch{return []}
}
function sealed(s){
  return s && /^[a-f0-9]{64}$/.test(s.tag)&&/^[a-f0-9]{64}$/.test(s.hash)&&typeof s.box==='string';
}
async function remember(receipt,password){
  const tag=await digest(receipt.id),box=await seal(receipt,password);
  const active=remembered().filter(s=>s.id!==receipt.id&&s.tag!==tag);
  localStorage.setItem(deviceKey,JSON.stringify([{hash:receipt.hash,tag,box,expires:Date.now()+lifetime},...active]));
}
async function *recover(hash,password){
  const available=receipts(hash);
  yield* available;
  const seen=new Set(await Promise.all(available.map(r=>digest(r.id))));
  let locked=false,attempts=0;
  for(const entry of remembered()){
    if(!sealed(entry)||entry.hash!==hash||seen.has(entry.tag))continue;
    if(!password||++attempts>8){locked=true;break}
    let receipt;
    try{
      receipt=await unseal(entry.box,password);
      if(!validReceipt(receipt)||receipt.hash!==hash||await digest(receipt.id)!==entry.tag)throw Error();
    }catch{locked=true;continue}
    seen.add(entry.tag);
    yield receipt;
  }
  if(locked)throw Error('A saved receipt is locked. Check the browser passphrase or import a backup before paying again.');
}
function receipts(hash){
  const old=parse(sessionStorage,'applyscore-payment',null);
  const raw=parse(sessionStorage,prefix+hash,[]);
  const list=[...Array.isArray(raw)?raw:[],old,...remembered()];
  const seen=new Set();
  return list.filter(s=>validReceipt(s)&&s.hash===hash&&!seen.has(s.id)&&seen.add(s.id));
}
let busy=false;
function lock(yes){
  busy=yes;
  for(const id of ['emailCopy','lockReceipt','vaultPass','passphrase','exportReceipt','importReceipt','premium','restore','pdf','forget','scan','sample','file','clear','resume','job','remember'])
    $(id).disabled=yes;
}
async function saveChoice(saved,password){
  if(!$('remember').checked)return '';
  try{await remember(saved,password);return ' Encrypted receipt saved for 30 days.'}
  catch{return ' Unable to save. Keep this tab open and export a receipt.'}
}
async function payment(restore,automatic=false){
  if(!report||busy)return;
  if(!restore && ($('draft').value.trim()||$('evidence').value.trim()) &&
     !confirm('Checkout will clear your writing draft. Download it first if you need a copy. Continue?'))return;
  const current=report;
  lock(true);
  notice(restore?'Checking payment…':'Opening Stripe test checkout…');
  try{
    const password=$('vaultPass').value||'';
    $('vaultPass').value='';
    if($('remember').checked&&password.trim().length<14)throw Error('Choose a browser passphrase of at least 14 characters or uncheck Remember.');
    if(!globalThis.crypto?.subtle)throw Error('Open the secure HTTPS site.');
    const hash=await digest(current);
    if(current!==report)return;
    const expiredIds=new Set();
    {
      grant=null;show();
      const candidates=[[current,hash]];
      if($('resume').value && $('job').value){
        const previous=legacy($('resume').value,$('job').value);
        const oldHash=await digest(previous);
        if(oldHash!==hash)candidates.push([previous,oldHash]);
      }
      let found=0,missing=0,expired=0,reason='',resume=null;
      for(const [snapshot,key] of candidates){
        for await(const saved of recover(key,password)){
          if(current!==report)return;
          found++;
          const result=await api('verify',{id:saved.id,hash:key,secret:saved.secret});
          if(current!==report)return;
          if(result.expired===true){
            expired++;
            if(key===hash)expiredIds.add(saved.id);
          }
          if(key===hash && !resume && typeof result.resume==='string' &&
             result.resume.startsWith('https://checkout.stripe.com/'))resume={url:result.resume,saved};
          if(result.missing)missing++;
          if(result.reason && (!reason||['DISPUTE','REFUND','REVIEW'].includes(result.reason)))reason=result.reason;
          if(result.paid===true){
            report=snapshot;grant=saved;
            show();
            notice((await saveChoice(saved,password)).trim());
            status(automatic?'Your paid report was restored automatically.':'Your report is ready.');
            return;
          }
        }
      }
      if(reason)throw Error(errors[reason]||errors.LOCKED);
      if(!restore && resume && found===expired+1){
        sessionStorage.setItem(pendingKey,JSON.stringify({report:current,hash,created:Date.now()}));
        if($('remember').checked)await remember(resume.saved,password);
        location.assign(resume.url);
        return;
      }
      if(!restore && found!==expired)
        throw Error('An earlier checkout is unresolved. Use Restore purchase or contact Help before paying again.');
      if(restore && resume && found!==expired+1)
        throw Error('Multiple checkouts need review. Contact Help before paying again.');
      if(restore && resume)throw Error('Payment not confirmed. Choose Unlock to reopen the existing checkout.');
      if(restore && found && found===expired)throw Error('Checkout expired without payment. Choose Unlock to start again.');
      if(restore && !found)throw Error('No receipt for this report. Use the same browser and original input.');
      if(restore && missing===found)throw Error('Saved session unavailable. Check the original sandbox before retrying.');
      if(restore)throw Error('Payment not confirmed. If you just paid, try Restore again.');
    }
    sessionStorage.setItem(pendingKey,JSON.stringify({report:current,hash,created:Date.now()}));
    const secret=retrySecret(hash);
    const binding=await digest(secret);
    if(current!==report)return;
    const {url,id}=await api('checkout',{hash,binding});
    if(current!==report)return;
    const saved={id,hash,secret};
    if(!validReceipt(saved)||typeof url!=='string'||!url.startsWith('https://checkout.stripe.com/'))
      throw Error('Invalid Stripe test session.');
    sessionStorage.setItem(prefix+hash,JSON.stringify([saved,...receipts(hash).filter(s=>!expiredIds.has(s.id))]));
    sessionStorage.removeItem(retryPrefix+hash);
    if(expiredIds.size){
      try{
        const tags=new Set(await Promise.all([...expiredIds].map(digest)));
        const active=remembered();
          localStorage.setItem(deviceKey,JSON.stringify(active.filter(s=>!expiredIds.has(s.id)&&!tags.has(s.tag))));
      }catch{}
    }
    if($('remember').checked){
      try{await remember(saved,password)}catch{throw Error('Storage unavailable. Uncheck Remember to use this tab only.')}
    }
    location.assign(url);
  }catch(e){
    if(!restore && current===report)try{sessionStorage.removeItem(pendingKey)}catch{}
    if(current===report){notice(e.message);if(automatic)status('Check the payment message below.')}
  }finally{lock(false)}
}
// Web Locks prevent simultaneous checkout requests in cooperating tabs.
// No extra identifiers or credentials go into persistent browser storage.
$('premium').onclick=async()=>{
  if(busy||!report)return;
  const current=report;
  const locks=globalThis.navigator?.locks;
  if(!locks?.request)return payment(false);
  try{
    await locks.request('applyscore:checkout',{ifAvailable:true},async held=>{
      if(current!==report||busy)return;
      if(!held){notice('Checkout is starting in another tab. Return to that tab before trying again.');return}
      await payment(false);
    });
  }catch{
    if(current===report)notice('Unable to coordinate checkout. Close other ApplyScore tabs and use Restore purchase before retrying.');
  }
};
$('restore').onclick=()=>payment(true);
$('forget').onclick=()=>{
  if(busy)return;
  if(!confirm('Remove all ApplyScore receipts from this browser and current tab? This can permanently prevent recovery.'))return;
  let failed=false;
  try{localStorage.removeItem(deviceKey)}catch{failed=true}
  try{
    for(let i=sessionStorage.length-1;i>=0;i--){
      const key=sessionStorage.key(i);
      if(key.startsWith(retryPrefix)||key.startsWith(prefix)||key==='applyscore-payment'||key===pendingKey)sessionStorage.removeItem(key);
    }
  }catch{failed=true}
  $('vaultPass').value=$('passphrase').value=$('importReceipt').value='';
  grant=null;if(report)show();$('remember').checked=false;
  if(!failed)$('legacyWarning').hidden=true;
  const message=failed?'Storage could not be fully cleared. Clear site data in your browser.':'Receipts removed. Close other ApplyScore tabs too.';
  status(message);notice(message);
};
$('pdf').onclick=async()=>{
  if(!grant||!report||busy)return;
  const current=report;
  lock(true);notice('Verifying payment and preparing your PDF…');
  try{
    const {id,secret,hash}=grant;
    const blob=await api('report',{id,secret,hash,report:current});
    if(current!==report)return;
    if(!(blob instanceof Blob)||blob.type!=='application/pdf')throw Error('No PDF returned.');
    const link=document.createElement('a');
    link.href=URL.createObjectURL(blob);link.download='ApplyScore-professional.pdf';
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    notice('Your PDF download has started.');
  }catch(e){
    if(current===report){grant=null;show();notice(e.message+' Select Restore to check again.')}
  }finally{lock(false)}
};
async function onReturn(){
  try{pruneTemporary(sessionStorage)}catch{} // Storage can be disabled.

  if(remembered().some(validReceipt))$('legacyWarning').hidden=false;
  const outcome=new URLSearchParams(location.search).get('payment');
  if(!['cancel','success'].includes(outcome))return;
  const ticket=revision;
  try{
    const saved=parse(sessionStorage,pendingKey,null);
    sessionStorage.removeItem(pendingKey);
    if(saved?.report && fresh(saved.created,day) && await digest(saved.report)===saved.hash){
      if(ticket!==revision||report)return;
      report=saved.report;grant=null;show();
      $('results').scrollIntoView?.({block:'start'});
      if(outcome==='success')await payment(true,true);
      else notice('Checkout canceled. Restore purchase to check payment or choose Unlock to resume.');
      if(ticket===revision){
        $('purchase').scrollIntoView?.({block:'start'});
        $('purchase').focus?.({preventScroll:true});
      }
      if(outcome==='success')return;
    }
  }catch{}
  status(outcome==='cancel'?'Checkout canceled. Use Restore purchase with the original inputs if you may have paid.':
    'Analyze the original input and choose Restore purchase.');
}
let displayed=null;
function refreshTools(){
  if(displayed===report)return;
  displayed=report;
  const rows=breakdown(report.entries);
  const sum=field=>rows.reduce((acc,row)=>acc+row[field],0);
  $('formula').textContent=sum('points')+' of '+sum('possible')+' weighted points. Required terms are worth two points each. All others are worth one.';
  replaceContent($('bands'),...rows.map(row=>{
    const el=document.createElement('div');
    const title=row.kind==='unspecified'?'Other terms':row.kind==='preferred'?'Preferred':'Required';
    el.textContent=title+' · '+(row.total?row.matched+'/'+row.total+' matched ('+row.percent+'%)':'None detected');
    return el;
  }));
  const top=report.entries.find(e=>!e.matched&&e.kind==='required')||report.entries.find(e=>!e.matched);
  $('priority').textContent=top?'Review “'+top.term+'” first. Add evidence only if it reflects your experience.':'Read the posting again for requirements the checker may have missed.';
  const lines=$('resume').value.split(/\n/).map(x=>x.trim()).filter(x=>x.length>=18&&x.length<=400&&!/@/.test(x));
  $('bullet').value=lines.find(x=>/^(?:[-•*]|responsible for|managed|developed|resolved|supported)/i.test(x))||lines[0]||'';
  $('evidence').value='';
  $('rewrite').textContent='';
  $('draft').value='';
  $('letterStatus').textContent='';
}
function clearTools(){
  displayed=null;
  for(const id of ['bullet','draft','evidence','person','role','company','interest'])$(id).value='';
  for(const id of ['rewrite','letterStatus','priority','formula','summary','score'])$(id).textContent='';
  for(const id of ['matched','missing','tips','bands'])replaceContent($(id));
}
$('improve').onclick=()=>{
  if(report)$('rewrite').textContent=improve($('bullet').value,report.entries)||'Paste a bullet to begin.';
};
$('compose').onclick=()=>{
  if(!report)return;
  if($('draft').value.trim()&&!confirm('Replace your edited draft?'))return;
  const read=id=>$(id).value;
  $('draft').value=letter({name:read('person'),role:read('role'),company:read('company'),
    evidence:read('evidence'),interest:read('interest')},report.entries);
  $('letterStatus').textContent='Edit your draft below. Replace brackets and check every claim.';
};
$('saveLetter').onclick=()=>{
  const value=$('draft').value.trim();
  if(!value||/\[[^\]]*\]/.test(value)){
    $('letterStatus').textContent='Complete the draft and replace all bracketed prompts before downloading.';
    return;
  }
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([value],{type:'text/plain;charset=utf-8'}));
  link.download='ApplyScore-cover-letter.txt';link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  $('letterStatus').textContent='Text file download started.';
};

export const ready=onReturn();
// A browser back/forward cache restore skips module startup. Recheck without
// opening Checkout. If no pending order remains, never reuse an old grant.
globalThis.addEventListener?.('pageshow',event=>{
  if(!event.persisted||busy||!report)return;
  grant=null;show();
  $('remember').checked=false;
  try{
    const pending=parse(sessionStorage,pendingKey,null);
    if(pending && fresh(pending.created,day)){
      sessionStorage.removeItem(pendingKey);
      void payment(true,true);
      return;
    }
  }catch{}
  notice('Choose Restore purchase to recheck your payment before downloading.');
});

function takePassword(){
  const value=$('passphrase').value;
  $('passphrase').value='';
  return value;
}
$('exportReceipt').onclick=async()=>{
  if(!grant||busy)return;
  const saved=grant;
  lock(true);
  try{
    const text=await seal(saved,takePassword());
    if(grant!==saved)return;
    const link=document.createElement('a');
    const url=URL.createObjectURL(new Blob([text],{type:'application/octet-stream'}));
    link.href=url;link.download='ApplyScore.asreceipt';
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    link.click();
    notice('Receipt download started. Keep the passphrase separate from the file.');
  }catch{notice('Cannot export. Use a unique passphrase of at least 14 characters on HTTPS.')}
  finally{lock(false)}
};
$('importReceipt').onchange=async()=>{
  const file=$('importReceipt').files[0],current=report;
  $('importReceipt').value='';
  if(!file||busy||!current)return;
  lock(true);
  try{
    const password=takePassword();
    let saved;
    try{
      if(file.size>4096)throw Error();
      saved=await unseal(await file.text(),password);
      if(!validReceipt(saved))throw Error();
    }catch{notice('Check your encrypted receipt and passphrase.');return}
    let snapshot=current;
    if(saved.hash!==await digest(current) && $('resume').value && $('job').value)
      snapshot=legacy($('resume').value,$('job').value);
    if(saved.hash!==await digest(snapshot)){notice('Analyze the same original inputs before importing.');return}
    if(current!==report)return;
    const result=await api('verify',saved);
    if(current!==report)return;
    if(result.paid!==true){notice(errors[result.reason]||'Receipt not verified. Contact Help before paying again.');return}
    sessionStorage.setItem(prefix+saved.hash,JSON.stringify([saved,...receipts(saved.hash).filter(s=>s.id!==saved.id)]));
    report=snapshot;grant=saved;show();
    notice('Payment verified. Premium PDF unlocked.');
  }catch{notice('Recovery unavailable. Keep your file and try again later.')}
  finally{lock(false)}
};

$('emailCopy').onclick=async()=>{
  if(!grant||busy)return;
  const saved=grant;
  lock(true);
  try{
    const {id,hash,secret}=saved;
    const result=await api('verify',{id,hash,secret});
    if(saved!==grant)return;
    if(result.paid!==true){
      grant=null;show();notice(errors[result.reason]||errors.LOCKED);return;
    }
    const a=document.createElement('a');
    const url=URL.createObjectURL(new Blob([receiptEmail()],{type:'message/rfc822'}));
    a.href=url;a.download='ApplyScore-test.eml';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    notice('Test email downloaded. Nothing was sent.');
  }catch{notice('Could not verify payment. Try Restore before retrying.')}
  finally{lock(false)}
};

$('lockReceipt').onclick=async()=>{
  if(!grant||busy||!confirm('Keep an encrypted backup before continuing. Remove this saved receipt from this tab and browser? You may lose access.'))return;
  const {id,hash}=grant;
  lock(true);
  let tag;
  try{tag=await digest(id)}
  catch{notice('Unable to lock this receipt. Keep your backup and try again.');return}
  finally{lock(false)}
  $('vaultPass').value=$('passphrase').value=$('importReceipt').value='';
  grant=null;
  $('remember').checked=false;
  $('passphrase').value='';
  show();
  let partial=false;
  for(const kind of ['sessionStorage','localStorage']){
    try{
      const store=globalThis[kind];
      const key=kind==='sessionStorage'?prefix+hash:deviceKey;
      const list=JSON.parse(store.getItem(key)||'[]');
      const rest=list.filter(x=>x.id!==id&&x.tag!==tag);
      if(rest.length)store.setItem(key,JSON.stringify(rest));
      else store.removeItem(key);
      if(kind==='sessionStorage'){
        if(JSON.parse(store.getItem('applyscore-payment')||'null')?.id===id)store.removeItem('applyscore-payment');
        store.removeItem(retryPrefix+hash);
        store.removeItem(pendingKey);
      }
    }catch{partial=true}
  }
  notice(partial?'Local removal incomplete. Clear site data before leaving.':'Report locked. Close other tabs and use your encrypted backup to recover.');
};

// Recheck expiry on return to an idle tab without touching paid tab receipts.
globalThis.addEventListener?.('focus',()=>{
  try{pruneTemporary(sessionStorage)}catch{}
  remembered();
});
