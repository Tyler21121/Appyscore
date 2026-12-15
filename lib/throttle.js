// Per-worker backstop only. Never log or persist client addresses.
export function makeLimiter(capacity=4096){
  const buckets=new Map();
  return (ip,route,now=Date.now())=>{
    const key=(ip||'unknown')+'|'+route;
    let bucket=buckets.get(key);
    if(!bucket || now>=bucket.reset){
      if(!bucket && buckets.size>=capacity) buckets.delete(buckets.keys().next().value);
      bucket={count:0,reset:now+60000};
      buckets.set(key,bucket);
    }
    const limit=route==='checkout'?6:route==='verify'?36:12;
    return ++bucket.count>limit ? Math.ceil((bucket.reset-now)/1000) : 0;
  };
}
export const throttle=makeLimiter();
