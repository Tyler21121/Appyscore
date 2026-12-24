// Separate scheduled worker. No public HTTP route or write statements.
export const checks = {
  webhook: `SELECT count(*) AS n FROM orders o WHERE verified_at <= unixepoch()-600
    AND NOT EXISTS (SELECT 1 FROM notices n WHERE n.session_digest=o.session_digest
    AND n.kind IN ('checkout.session.completed','checkout.session.async_payment_succeeded'))`,
  unlinked_completion: `SELECT count(*) AS n FROM notices n
    WHERE n.kind IN ('checkout.session.completed','checkout.session.async_payment_succeeded')
    AND n.occurred <= unixepoch()-600
    AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.session_digest=n.session_digest)`,
  review: "SELECT count(*) AS n FROM dispute_queue WHERE state IN ('review win','unknown')",
  unmatched: `SELECT count(*) AS n FROM notices n WHERE n.kind IN
    ('charge.refunded','charge.dispute.created','charge.dispute.closed')
    AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.intent_digest=n.intent_digest)`,
  mail: `SELECT count(*) AS n FROM receipt_delivery WHERE state='retry'
    OR (state='sending' AND changed<unixepoch()-90)`
};
export async function run(env) {
  if(env.MODE !== 'applyscore-preview' || !['enabled','disabled'].includes(env.MAIL_CHECK))
    throw Error('Preview configuration required');
  const alerts=[];
  for(const [name,query] of Object.entries(checks)){
    if(name==='mail' && env.MAIL_CHECK==='disabled') continue;
    try {
      const {n}=await env.DB.prepare(query).first();
      if(!Number.isSafeInteger(n)||n<0) throw Error();
      if(n) alerts.push(name);
    } catch {alerts.push(name+'_unavailable')}
  }
  if(env.DRILL==='yes') alerts.push('drill');
  if(!alerts.length) return [];
  try {
    const result=await env.ALERTS.fetch('https://alerts.internal/applyscore',{
      method:'POST',headers:{'Content-Type':'application/json'},
      redirect:'manual',signal:AbortSignal.timeout(5000),
      body:JSON.stringify({scope:'applyscore-preview',alerts})
    });
    if(!result.ok) throw Error();
  } catch {throw Error('Alert delivery failed')}
  return alerts;
}
export default {async scheduled(event,env){await run(env)}};
