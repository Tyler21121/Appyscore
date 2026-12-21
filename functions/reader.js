// Served independently of the workspace CSP. Never grant allow-same-origin.
export function onRequestGet(){
  const nonce=crypto.randomUUID().replaceAll('-','');
  const policy="sandbox allow-scripts; default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'; script-src 'nonce-"+nonce+"' blob:; connect-src 'none'; worker-src 'none'";
  return new Response(`<!doctype html><meta charset="utf-8"><title>Document reader</title>
<script nonce="${nonce}" type="module">
async function load(source){
  const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
  try{return await import(url)}finally{URL.revokeObjectURL(url)}
}
addEventListener('message',async event=>{
  if(event.source!==parent || event.origin!==new URL(location.href).origin || !event.ports[0])return;
  const port=event.ports[0], {ext,bytes,modules}=event.data;
  try{
    if(!(bytes instanceof ArrayBuffer)||bytes.byteLength>10485760)throw Error();
    let text='';
    if(ext==='docx'){
      text=await (await load(modules[0])).readWord(bytes);
    }else if(ext==='pdf'){
      // Fallbacks scoped to this temporary, opaque frame only.
      if(!Uint8Array.prototype.toHex)Object.defineProperty(Uint8Array.prototype,'toHex',{
        value(){return Array.from(this,n=>n.toString(16).padStart(2,'0')).join('')}
      });
      for(const type of [Map,WeakMap]){
        if(!type.prototype.getOrInsertComputed)Object.defineProperty(type.prototype,'getOrInsertComputed',{
          value(k,make){if(!this.has(k))this.set(k,make(k));return this.get(k)}
        });
        if(!type.prototype.getOrInsert)Object.defineProperty(type.prototype,'getOrInsert',{
          value(k,v){if(!this.has(k))this.set(k,v);return this.get(k)}
        });
      }
      globalThis.pdfjsWorker=await load(modules[1]);
      const pdf=await load(modules[0]);
      if(pdf.version!=='6.2.108')throw Error();
      // Text extraction only. Never instantiate a viewer or a scripting manager.
      const task=pdf.getDocument({data:new Uint8Array(bytes),isEvalSupported:false,useWorkerFetch:false,
        useWasm:false,isOffscreenCanvasSupported:false,disableFontFace:true,
        useSystemFonts:false,enableXfa:false});
      try{
        const doc=await task.promise;
        if(doc.numPages>50)throw Error();
        for(let n=1;n<=doc.numPages;n++){
          const page=await doc.getPage(n);
          try{
            const {items}=await page.getTextContent();
            let first=true;
            for(const item of items){
              const part=item.str||'';
              if(text.length+part.length+1>200000)throw Error();
              text+=(first?'':' ')+part;first=false;
            }
            text+='\\n';
          }finally{page.cleanup()}
        }
      }finally{await task.destroy()}
    }
    port.postMessage(text.length<=200000?text:null);
  }catch{port.postMessage(null)}
},{once:true});
</script>`,{headers:{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':policy,
    'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex','Cross-Origin-Resource-Policy':'same-origin'}});
}
