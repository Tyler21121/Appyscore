// Only fixed, integrity-checked assets are passed into the opaque reader.
const assets=[
  ['/docx.mjs','sha256-rMnQSPwVYIaRiW5anq2viQZqiqY+IcfQ74IMJewZKZk='],
  ['/vendor/pdf.min.mjs','sha256-4L44Y8I8ivIwWxZUj+vVjn+IdKRgJTMX13cc3bwcD20='],
  ['/vendor/pdf.worker.min.mjs','sha256-BhP0FJDdaqzu16k/u9OMhebWqmBHS2WIxudwnPvhjLM='],
];
async function source(index){
  const [path,integrity]=assets[index];
  const r=await fetch(path,{integrity,credentials:'omit',redirect:'error'});
  if(!r.ok)throw Error();
  return r.text();
}
let cancel;
export function stopReader(){cancel?.()}
export function readDocument(file,ext){
  if(!file || file.size>10485760 || !['pdf','docx'].includes(ext))return Promise.reject(Error());
  stopReader();
  return new Promise((resolve,reject)=>{
    const iframe=document.createElement('iframe');
    const {port1,port2}=new MessageChannel();
    let done=false;
    function finish(value){
      if(done)return;
      done=true;
      cancel=null;
      clearTimeout(timer);
      port1.close();
      iframe.remove();
      if(typeof value==='string'&&value.length<=200000&&value.trim())resolve(value);
      else reject(Error('Reader unavailable'));
    }
    cancel=()=>finish(null);
    const timer=setTimeout(cancel,25000);
    iframe.hidden=true;
    iframe.setAttribute('sandbox','allow-scripts');
    iframe.referrerPolicy='no-referrer';
    iframe.src='/reader';
    port1.onmessage=e=>finish(e.data);
    iframe.onerror=cancel;
    iframe.onload=async()=>{
      try{
        const modules=await Promise.all((ext==='pdf'?[1,2]:[0]).map(source));
        if(done)return;
        const bytes=await file.arrayBuffer();
        if(!done)iframe.contentWindow.postMessage({ext,bytes,modules},'*',[port2,bytes]);
      }catch{finish(null)}
    };
    document.body.append(iframe);
  });
}
