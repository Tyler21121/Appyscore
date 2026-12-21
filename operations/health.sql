-- Read-only summary. No customer records or identifiers returned.
SELECT
 (SELECT COUNT(*) FROM orders WHERE blocked_at IS NOT NULL) AS blocked_orders,
 (SELECT COUNT(*) FROM dispute_queue WHERE state IN ('review win','unknown')) AS manual_review,
 (SELECT COUNT(*) FROM notices n WHERE n.kind IN ('charge.refunded','charge.dispute.created','charge.dispute.closed')
    AND NOT EXISTS(SELECT 1 FROM orders o WHERE o.intent_digest=n.intent_digest)) AS unmatched_events,
 (SELECT COUNT(*) FROM limits WHERE minute>=CAST(unixepoch()/60 AS INTEGER)-1 AND hits>
    CASE route WHEN 'checkout' THEN 6 WHEN 'report' THEN 12 ELSE 36 END) AS recent_over_limit_buckets;
