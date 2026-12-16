// Only clean temporary records owned by this app. Paid tab receipts are separate.
export const pendingKey='applyscore:pending';
export const retryPrefix='applyscore:retry:';
export const hour=3600000;
export const day=24*hour;
export function fresh(created,limit,now=Date.now()){
  return Number.isSafeInteger(created)&&created<=now&&now-created<limit;
}
export function pruneTemporary(store,now=Date.now()){
  for(let i=store.length-1;i>=0;i--){
    const key=store.key(i);
    if(key!==pendingKey&&!key?.startsWith(retryPrefix))continue;
    let value;
    try{value=JSON.parse(store.getItem(key))}catch{}
    if(!fresh(value?.created,key===pendingKey?day:hour,now))store.removeItem(key);
  }
}
