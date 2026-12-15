CREATE TABLE IF NOT EXISTS orders (
 session_digest TEXT PRIMARY KEY, created INTEGER NOT NULL,
 amount INTEGER NOT NULL CHECK(amount=999), currency TEXT NOT NULL CHECK(currency='usd'),
 intent_digest TEXT, verified_at INTEGER, blocked_at INTEGER
);
CREATE INDEX IF NOT EXISTS by_intent ON orders(intent_digest);
CREATE TABLE IF NOT EXISTS notices (
 event_digest TEXT PRIMARY KEY, kind TEXT NOT NULL, occurred INTEGER NOT NULL,
 session_digest TEXT, intent_digest TEXT
);
CREATE INDEX IF NOT EXISTS notices_by_intent ON notices(intent_digest);
CREATE TABLE IF NOT EXISTS limits (
 client TEXT NOT NULL, route TEXT NOT NULL, minute INTEGER NOT NULL, hits INTEGER NOT NULL,
 PRIMARY KEY(client,route,minute)
);
CREATE INDEX IF NOT EXISTS limits_age ON limits(minute);
CREATE VIEW IF NOT EXISTS payment_history AS
 SELECT o.session_digest,o.amount,o.currency,o.verified_at,o.blocked_at,n.kind,n.occurred
 FROM orders o LEFT JOIN notices n ON n.session_digest=o.session_digest OR n.intent_digest=o.intent_digest;
