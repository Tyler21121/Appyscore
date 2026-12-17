-- Operator only. Bind the specific closing event digest as ?1 after independent review.
-- No change if the order has an earlier block, refund, or incomplete case history.
INSERT INTO dispute_reviews(event_digest,reviewed_at,decision)
 SELECT d.event_digest,unixepoch(),'approve'
 FROM dispute_events d JOIN notices n ON n.event_digest=d.event_digest
 JOIN dispute_queue q ON q.case_digest=d.case_digest AND q.intent_digest=n.intent_digest
 WHERE d.event_digest=?1 AND d.outcome='won' AND q.state='review win'
 AND EXISTS(SELECT 1 FROM orders o WHERE o.intent_digest=n.intent_digest AND o.blocked_at IS NULL)
 AND NOT EXISTS(SELECT 1 FROM notices x WHERE x.intent_digest=n.intent_digest AND x.kind='charge.refunded')
 AND NOT EXISTS(SELECT 1 FROM orders o WHERE o.intent_digest=n.intent_digest AND o.blocked_at IS NOT NULL)
 ON CONFLICT(event_digest) DO NOTHING;
