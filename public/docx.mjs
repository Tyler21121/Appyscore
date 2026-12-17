// Read only the main Word XML part. Reject encrypted, multipart and ZIP64 archives.
export async function mainPart(bytes){
  const view=new DataView(bytes),size=view.byteLength;
  const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
  const limit=4194304;
  let end=size-22;
  while(end>=Math.max(0,size-65557)&&(u32(end)!==0x06054b50||end+22+u16(end+20)!==size))end--;
  if(end<Math.max(0,size-65557)||u32(end+4)||u16(end+8)!==u16(end+10)||u16(end+10)>4096)throw Error();
  let pos=u32(end+16);
  if(pos+u32(end+12)!==end)throw Error();
  for(let n=0;n<u16(end+10);n++){
    if(pos+46>end||u32(pos)!==0x02014b50)throw Error();
    const len=u16(pos+28),next=pos+46+len+u16(pos+30)+u16(pos+32);
    if(next>end)throw Error();
    if(new TextDecoder().decode(new Uint8Array(bytes,pos+46,len))==='word/document.xml'){
      const at=u32(pos+42),method=u16(pos+10),expected=u32(pos+24);
      if(expected>limit||u16(pos+8)&1||u32(at)!==0x04034b50||u16(at+8)!==method)throw Error();
      const start=at+30+u16(at+26)+u16(at+28),stop=start+u32(pos+20);
      if(stop>u32(end+16)||![0,8].includes(method))throw Error();
      let stream=new Blob([bytes.slice(start,stop)]).stream();
      if(method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'));
      const out=new Uint8Array(expected),reader=stream.getReader();
      let used=0;
      for(;;){
        const {done,value}=await reader.read();
        if(done)break;
        if(used+value.length>expected){await reader.cancel();throw Error()}
        out.set(value,used);used+=value.length;
      }
      if(used!==expected)throw Error();
      const xml=new TextDecoder('utf-8',{fatal:true}).decode(out);
      if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error();
      return xml;
    }
    pos=next;
  }
  throw Error();
}
export async function readWord(bytes){
  const xml=new DOMParser().parseFromString(await mainPart(bytes),'application/xml');
  if(xml.querySelector('parsererror')||xml.documentElement.localName!=='document')throw Error();
  const ns=xml.documentElement.namespaceURI;
  let text='';
  for(const node of xml.getElementsByTagNameNS(ns,'*')){
    if(node.localName==='t')text+=node.textContent;
    if(['p','tab','br'].includes(node.localName))text+='\n';
    if(text.length>200000)throw Error();
  }
  return text.trim();
}
