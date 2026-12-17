-- Additive. No credentials, customer data or raw dispute IDs.
CREATE TABLE IF NOT EXISTS dispute_events (
 event_digest TEXT PRIMARY KEY REFERENCES notices(event_digest),
 case_digest TEXT NOT NULL,
 outcome TEXT NOT NULL CHECK(outcome IN ('open','won','lost','unknown'))
);
CREATE INDEX IF NOT EXISTS dispute_cases ON dispute_events(case_digest);
CREATE TABLE IF NOT EXISTS dispute_reviews (
 event_digest TEXT PRIMARY KEY REFERENCES dispute_events(event_digest),
 reviewed_at INTEGER NOT NULL,
 decision TEXT NOT NULL CHECK(decision IN ('hold','approve'))
);
-- Incomplete history and legacy notices stay on hold. Each case needs a reviewed win.
CREATE VIEW IF NOT EXISTS dispute_queue AS
 SELECT n.intent_digest,d.case_digest,
 CASE
 WHEN d.case_digest IS NULL OR n.intent_digest IS NULL THEN 'unknown'
 WHEN max(d.outcome='lost')=1 THEN 'lost'
 WHEN max(d.outcome='unknown')=1 THEN 'unknown'
 WHEN sum(d.outcome='won')=0 THEN 'open'
 WHEN sum(d.outcome='won')<>1 OR sum(d.outcome='open')<>1
   OR max(CASE WHEN d.outcome='open' THEN n.occurred END)>
      max(CASE WHEN d.outcome='won' THEN n.occurred END) THEN 'unknown'
 WHEN max(r.decision='hold')=1 THEN 'hold'
 WHEN max(CASE WHEN d.outcome='won' AND r.decision='approve'
   AND r.reviewed_at>=n.occurred THEN 1 ELSE 0 END)=1 THEN 'approved'
 ELSE 'review win' END AS state
 FROM notices n LEFT JOIN dispute_events d ON d.event_digest=n.event_digest
 LEFT JOIN dispute_reviews r ON r.event_digest=n.event_digest
 WHERE n.kind IN ('charge.dispute.created','charge.dispute.closed')
 GROUP BY n.intent_digest,d.case_digest;
