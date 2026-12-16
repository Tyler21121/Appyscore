// Served independently of the workspace CSP. Never grant allow-same-origin.
export function onRequestGet(){
  const nonce=crypto.randomUUID().replaceAll('-','');
  const policy="sandbox allow-scripts; default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'; script-src 'nonce-"+nonce+"' https://cdn.jsdelivr.net https://esm.sh; connect-src https://esm.sh https://cdn.jsdelivr.net; worker-src blob:";
  return new Response(`<!doctype html><meta charset="utf-8"><title>Document reader</title>
<script nonce="${nonce}" type="module">
addEventListener('message',async event=>{
  if(event.source!==parent || event.origin!==new URL(location.href).origin || !event.ports[0])return;
  const port=event.ports[0], {ext,bytes}=event.data;
  try{
    if(!(bytes instanceof ArrayBuffer)||bytes.byteLength>10485760)throw Error();
    let text='';
    if(ext==='docx'){
      const m=await import('https://esm.sh/mammoth@1.9.0');
      text=(await (m.default||m).extractRawText({arrayBuffer:bytes})).value;
    }else if(ext==='pdf'){
      const pdf=await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.mjs');
      pdf.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.mjs';
      const doc=await pdf.getDocument({data:new Uint8Array(bytes),isEvalSupported:false}).promise;
      if(doc.numPages>50)throw Error();
      for(let n=1;n<=doc.numPages;n++){
        const page=await doc.getPage(n);
        text+=(await page.getTextContent()).items.map(x=>x.str||'').join(' ')+'\\n';
        if(text.length>200000)throw Error();
      }
      await doc.destroy();
    }
    port.postMessage(text.length<=200000?text:null);
  }catch{port.postMessage(null)}
},{once:true});
</script>`,{headers:{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':policy,
    'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'}});
}
