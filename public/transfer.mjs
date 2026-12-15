const utf8=new TextEncoder();
const encode=bytes=>btoa(String.fromCharCode(...bytes));
const decode=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
async function key(password,salt){
  if(password.trim().length<14||password.length>256)throw Error('Passphrase length');
  const material=await crypto.subtle.importKey('raw',utf8.encode(password),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},
    material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function seal({id,hash,secret},password){
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(password,salt),
    utf8.encode(JSON.stringify({id,hash,secret})));
  return JSON.stringify({version:1,salt:encode(salt),iv:encode(iv),data:encode(new Uint8Array(data))});
}
export async function unseal(text,password){
  if(text.length>4096)throw Error();
  const box=JSON.parse(text);
  const salt=decode(box.salt),iv=decode(box.iv);
  if(box.version!==1||salt.length!==16||iv.length!==12)throw Error();
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv},await key(password,salt),decode(box.data));
  const {id,hash,secret}=JSON.parse(new TextDecoder().decode(plain));
  if(![id,hash,secret].every(x=>typeof x==='string'))throw Error();
  return {id,hash,secret};
}
