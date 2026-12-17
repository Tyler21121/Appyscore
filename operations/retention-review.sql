-- Sandbox review only. Count records without listing payment identifiers.
WITH history AS (
 SELECT o.session_digest, o.verified_at, o.blocked_at,
 max(o.created,coalesce(o.verified_at,0),coalesce(o.blocked_at,0),coalesce(max(n.occurred),0)) AS activity,
 max(CASE WHEN n.kind LIKE '%dispute%' OR n.kind LIKE '%refund%' THEN 1 ELSE 0 END) AS hold
 FROM orders o LEFT JOIN notices n ON n.session_digest=o.session_digest OR n.intent_digest=o.intent_digest
 GROUP BY o.session_digest
)
SELECT CASE WHEN blocked_at IS NOT NULL OR hold THEN 'hold'
 WHEN activity>=unixepoch()-90*86400 THEN 'recent'
 WHEN verified_at IS NOT NULL THEN 'review verified'
 ELSE 'review unresolved' END AS category, count(*) AS records
FROM history GROUP BY category
UNION ALL
SELECT 'unmatched notices over 90 days',count(*) FROM notices n
WHERE occurred<unixepoch()-90*86400 AND NOT EXISTS
 (SELECT 1 FROM orders o WHERE n.session_digest=o.session_digest OR n.intent_digest=o.intent_digest);
