export async function sharedLimit(db,client,route,now=Date.now()){
  const minute=Math.floor(now/60000);
  const max={checkout:6,verify:36,report:12}[route];
  const row=await db.prepare(`INSERT INTO limits VALUES (?,?,?,1)
    ON CONFLICT(client,route,minute) DO UPDATE SET hits=hits+1 RETURNING hits`)
    .bind(client,route,minute).first();
  if(!Number.isInteger(row?.hits))throw Error('counter unavailable');
  if(row.hits===1)await db.prepare('DELETE FROM limits WHERE minute < ?').bind(minute-1).run();
  if(route==="checkout"&&row.hits===1)await pruneExpired(db,Math.floor(now/1000));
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

// Sandbox only. Preserve paid, disputed and ambiguous orders for reconciliation.
export async function pruneExpired(db,now=Math.floor(Date.now()/1000)){
  const cutoff=now-30*86400;
  await db.batch([
    db.prepare(`DELETE FROM orders WHERE session_digest IN (
      SELECT o.session_digest FROM orders o JOIN notices n ON o.session_digest=n.session_digest
      WHERE o.created<? AND n.occurred<? AND n.kind='checkout.session.expired' AND n.intent_digest IS NULL
      AND o.verified_at IS NULL AND o.blocked_at IS NULL AND o.intent_digest IS NULL
      AND NOT EXISTS(SELECT 1 FROM notices x WHERE x.session_digest=o.session_digest
        AND (x.kind!='checkout.session.expired' OR x.intent_digest IS NOT NULL)) LIMIT 100)`).bind(cutoff,cutoff),
    db.prepare(`DELETE FROM notices WHERE event_digest IN (
      SELECT event_digest FROM notices n WHERE kind='checkout.session.expired' AND intent_digest IS NULL AND occurred<?
      AND NOT EXISTS(SELECT 1 FROM orders o WHERE o.session_digest=n.session_digest) LIMIT 100)`).bind(cutoff)
  ]);
}

// An inconsistent history needs review. A notice can veto access, never grant it.
export async function paymentHold(db,sid,pi){
  const row=await db.prepare(`SELECT blocked_at,intent_digest,
    (EXISTS(SELECT 1 FROM notices n WHERE n.intent_digest=orders.intent_digest
      AND n.kind='charge.refunded') OR EXISTS(SELECT 1 FROM dispute_queue q
      WHERE q.intent_digest=orders.intent_digest AND q.state<>'approved')) AS adverse
    FROM orders WHERE session_digest=?`).bind(sid).first();
  return !row || row.blocked_at!==null || row.adverse!==0 || !pi || row.intent_digest!==pi;
}

// Never turn stale unpaid data into a second payment opportunity.
// A session digest is indexed by orders and a notice may arrive before its order.
export async function checkoutConflict(db,sid,pi,open){
  const row=await db.prepare(`SELECT (
    EXISTS(SELECT 1 FROM orders WHERE session_digest=? AND
      (verified_at IS NOT NULL OR blocked_at IS NOT NULL OR
       (intent_digest IS NOT NULL AND intent_digest IS NOT ?)))
    OR EXISTS(SELECT 1 FROM notices WHERE session_digest=? AND
      (kind<>'checkout.session.expired' OR ?=1))
    OR EXISTS(SELECT 1 FROM notices WHERE intent_digest=? AND
      kind IN ('charge.refunded','charge.dispute.created','charge.dispute.closed',
               'checkout.session.completed','checkout.session.async_payment_succeeded'))
  ) AS conflict`).bind(sid,pi,sid,open?1:0,pi).first();
  return row?.conflict!==0;
}
