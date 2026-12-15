export async function sharedLimit(db,client,route,now=Date.now()){
  const minute=Math.floor(now/60000);
  const max={checkout:6,verify:36,report:12}[route];
  const row=await db.prepare(`INSERT INTO limits VALUES (?,?,?,1)
    ON CONFLICT(client,route,minute) DO UPDATE SET hits=hits+1 RETURNING hits`)
    .bind(client,route,minute).first();
  if(!Number.isInteger(row?.hits))throw Error('counter unavailable');
  if(row.hits===1)await db.prepare('DELETE FROM limits WHERE minute < ?').bind(minute-1).run();
  return row.hits>max?60-Math.floor(now/1000)%60:0;
}
export async function record(db,id,intent=null,state='created'){
  if(!db)return;
  const now=Math.floor(Date.now()/1000);
  await db.prepare(`INSERT INTO orders VALUES (?,?,999,'usd',?,?,?)
    ON CONFLICT(session_digest) DO UPDATE SET
    intent_digest=COALESCE(orders.intent_digest,excluded.intent_digest),
    verified_at=COALESCE(orders.verified_at,excluded.verified_at),
    blocked_at=COALESCE(orders.blocked_at,excluded.blocked_at)`)
    .bind(id,now,intent,state==='paid'?now:null,state==='blocked'?now:null).run();
}
