import {analyze} from './engine.mjs';
const $=id=>document.getElementById(id);let report=null;let grant=null;const status=t=>$('status').textContent=t;
let revision=0;
function reset(){revision++;notice("");$("scan").disabled=false;report=null;grant=null;$('results').hidden=true;}
for(const id of ['resume','job'])$(id).addEventListener('input',reset);
$('clear').onclick=()=>{$('resume').value=$('job').value=$('file').value='';reset();status('Cleared.');};
$('sample').onclick=()=>{$('resume').value='IT support specialist with Windows, networking, troubleshooting and customer service experience.';$('job').value='Seeking IT support specialist with Windows, networking, troubleshooting, Active Directory, Microsoft 365 and cybersecurity experience.';reset();};
$('file').onchange=async()=>{const f=$('file').files[0];if(!f)return;reset();const ticket=revision;$("resume").value="";if(f.size>10*1024*1024){status('File exceeds 10 MB.');return;}status('Reading document…');$('scan').disabled=true;try{let text;const ext=f.name.split('.').pop().toLowerCase();if(ext==='txt')text=await f.text();else if(ext==='docx'){const m=await import('https://esm.sh/mammoth@1.9.0');text=(await (m.default||m).extractRawText({arrayBuffer:await f.arrayBuffer()})).value;}else if(ext==='pdf'){const p=await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.mjs');p.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.mjs';const doc=await p.getDocument({data:new Uint8Array(await f.arrayBuffer()),isEvalSupported:false}).promise;const pages=[];for(let i=1;i<=doc.numPages;i++){const page=await doc.getPage(i);pages.push((await page.getTextContent()).items.map(x=>x.str||'').join(' '));}text=pages.join('\n');await doc.destroy();}else throw Error('Unsupported file.');if(ticket!==revision)return;if(!text.trim())throw Error('No selectable text found. Scanned PDFs need OCR; paste text instead.');$('resume').value=text;status('Document loaded.');}catch(e){if(ticket!==revision)return;status('Could not read document: '+e.message+' You can paste text instead.');}finally{if(ticket===revision)$('scan').disabled=false;}};
function tags(id,items){$(id).replaceChildren(...items.map(t=>{const el=document.createElement('span');el.textContent=t;return el;}));}
function show(){ $('score').textContent=report.score+'%';$('summary').textContent=`${report.matched.length} of ${report.terms.length} terms matched (required terms weighted twice).`;tags('matched',report.matched.length?report.matched:['None']);tags('missing',report.missing.length?report.missing:['No missing keywords detected']);$('tips').replaceChildren(...report.tips.map(t=>{const li=document.createElement('li');li.textContent=t;return li;}));$('results').hidden=false;$('pdf').hidden=!grant;$('premium').hidden=!!grant; }
$('scan').onclick=()=>{if(!$('resume').value.trim()||!$('job').value.trim()){status('Enter both fields.');return;}notice("");grant=null;report=analyze($('resume').value,$('job').value);if(report.score===null){status('No usable terms.');return;}show();status('Analysis complete.');};
async function digest(r){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(r))))].map(x=>x.toString(16).padStart(2,'0')).join('');}
const notice=t=>$('paymentStatus').textContent=t;
const errors={
  SITE_ORIGIN:'Check SITE_ORIGIN in the active Pages environment.',
  ORIGIN:'Open the exact HTTPS site configured in SITE_ORIGIN.',
  TEST_KEY:'Configure STRIPE_SECRET_KEY with a test secret in Pages.',
  PRICE_CONFIG:'Set STRIPE_PRICE_ID in Pages to the sandbox price ID beginning with price_.',
  PRICE:'Check that the active price and secret belong to the same Stripe sandbox.',
  PRICE_MISMATCH:'Checkout stopped. The Stripe line item must match the selected $9.99 USD one-time price.',
  PARAMETERS:'Stripe rejected a checkout parameter. Check Workbench Logs.',
  RATE_LIMIT:'Too many Stripe requests. Wait before retrying.',
  PERMISSION:'Stripe denied access. Check the sandbox key permissions.',
  AUTH:'Stripe rejected the test credentials. Check the Pages secret.',
  INPUT:'Invalid report or session. Analyze again.',
  SESSION:'Stripe did not return a usable hosted test session.',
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
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(body),signal:controller.signal
    });
    data=await res.json().catch(()=>null);
  } catch {throw Error('Payment request timed out or could not connect.')}
  finally {clearTimeout(timer)}
  if(!data || [404,405,501].includes(res.status))
    throw Error('Check Pages Functions at /api/'+path+' (HTTP '+res.status+').');
  if(!res.ok) throw Error(Object.prototype.hasOwnProperty.call(errors,data.error)?errors[data.error]:
    'Payment request failed (HTTP '+res.status+').');
  return data;
}
function sessions(hash,restore){
  try {
    const key='applyscore-payment:'+hash;
    if(!restore){
      sessionStorage.setItem(key+':probe','1');
      sessionStorage.removeItem(key+':probe');
    }
    const list=JSON.parse(sessionStorage.getItem(key)||'[]');
    const old=JSON.parse(sessionStorage.getItem('applyscore-payment')||'null');
    if(old?.hash===hash && !list.some(s=>s.id===old.id)) list.push(old);
    return {key,list};
  } catch {throw Error('Allow session storage in this tab to use checkout.')}
}
let busy=false;
async function payment(restore){
  if(!report || busy) return;
  const current=report;
  busy=$('premium').disabled=$('restore').disabled=true;
  notice(restore?'Checking payment…':'Opening Stripe test checkout…');
  try {
    if(!globalThis.crypto?.subtle) throw Error('Open the secure HTTPS site.');
    const hash=await digest(current);
    const {key,list}=sessions(hash,restore);
    if(restore){
      if(!list.length) throw Error('No session for this report. Use the original tab and identical input.');
      let missing=0;
      for(const saved of list){
        const result=await api('verify',saved);
        if(current!==report) return;
        if(result.missing===true) missing++;
        if(result.paid===true){
          grant=hash;
          show();
          notice('Payment verified. Premium PDF unlocked.');
          return;
        }
      }
      if(missing===list.length) throw Error('Saved sessions unavailable. Check the original Stripe test account before retrying.');
      throw Error('Payment not confirmed. If you just paid, try Restore again.');
    }
    const secret=[...crypto.getRandomValues(new Uint8Array(32))]
      .map(x=>x.toString(16).padStart(2,'0')).join('');
    const binding=await digest(secret);
    if(current!==report) return;
    const {url,id}=await api('checkout',{hash,binding});
    if(current!==report) return;
    if(typeof url!=='string'||!url.startsWith('https://checkout.stripe.com/')||
        typeof id!=='string'||!/^cs_test_[A-Za-z0-9]+$/.test(id))
      throw Error('Invalid Stripe test session.');
    try {sessionStorage.setItem(key,JSON.stringify([{id,secret,hash},...list]))}
    catch {throw Error('Cannot save payment session. Check tab storage.')}
    location.assign(url);
  } catch(e){if(current===report) notice(e.message)}
  finally {busy=$('premium').disabled=$('restore').disabled=false}
}
$('premium').onclick=()=>payment(false);
$('restore').onclick=()=>payment(true);
const outcome=new URLSearchParams(location.search).get('payment');
if(outcome==='cancel') status('Checkout canceled. You can continue with free analysis.');
if(outcome==='success') status('Re-enter the same text, analyze, then select Restore purchase to verify payment.');

$('pdf').onclick=async()=>{const snapshot=report;try{if(!snapshot||!grant||await digest(snapshot)!==grant)return;const {jsPDF}=await import('https://esm.sh/jspdf@2.5.2');if(snapshot!==report||!grant)return;const doc=new jsPDF();let y=35;function page(title,first=false){if(!first)doc.addPage();doc.setFillColor(23,36,58);doc.rect(0,0,210,23,'F');doc.setTextColor(255);doc.setFontSize(17);doc.text('ApplyScore | Professional report',15,15);doc.setTextColor(23,36,58);y=36;line(title,18);}function line(t,size=11){doc.setFontSize(size);for(const l of doc.splitTextToSize(t,180)){if(y>275){doc.addPage();y=20;}doc.text(l,15,y);y+=size*.5+2;}y+=3;}page('01 / Compatibility summary',true);line('Weighted keyword match: '+report.score+'%',24);line('Matched: '+report.matched.length+' / '+report.terms.length);line('Required terms count twice. This is not an employer ATS score or hiring prediction.');line('Matched terms: '+(report.matched.join(', ')||'None'));line('Potential gaps: '+(report.missing.join(', ')||'None'));page('02 / Requirement review');for(const e of report.entries)line(`${e.matched?'Matched':'Review'} | ${e.kind} | ${e.term}`,10);page('03 / Experience and structure');line('Job mentions years: '+(report.experience.requested.join(', ')||'Not detected'));line('Resume mentions years: '+(report.experience.stated.join(', ')||'Not detected'));line('These are text mentions, not verified tenure or qualification.');line('Recognized headings: '+(report.headings.join(', ')||'None detected'));line('Text extraction cannot assess visual layout reliably.');page('04 / Action plan');report.tips.forEach((t,i)=>line(`${i+1}. ${t}`));line('Check the original job posting and verify all requirements manually.');for(let i=1;i<=doc.getNumberOfPages();i++){doc.setPage(i);doc.setFontSize(9);doc.text(`ApplyScore | ${i} / ${doc.getNumberOfPages()}`,15,288);}doc.save('ApplyScore-professional.pdf');}catch(e){notice('PDF export failed; check internet and retry.');}};
