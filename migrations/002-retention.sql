CREATE INDEX IF NOT EXISTS notices_session ON notices(session_digest,kind);
CREATE INDEX IF NOT EXISTS notices_retention ON notices(kind,occurred);
