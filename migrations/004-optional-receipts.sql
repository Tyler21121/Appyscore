-- Needed only when enabling the sandbox receipt adapter.
CREATE TABLE IF NOT EXISTS receipt_delivery (
 session_digest TEXT PRIMARY KEY REFERENCES orders(session_digest) ON DELETE CASCADE,
 state TEXT NOT NULL CHECK(state IN ('sending','retry','accepted')),
 changed INTEGER NOT NULL, attempts INTEGER NOT NULL,
 lease TEXT
);
