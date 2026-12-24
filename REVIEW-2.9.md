# ApplyScore 2.9 sandbox candidate
Base preview commit 654323f85e7a892d93710c97a00250568c3d1b3c. No production approval or settings change. The application changes are version labels in the footer, help, contact draft and feedback. The remaining changes are tests and review notes.

## Test on Windows
Extract a clean preview repository at the base commit. Keep your existing copy. Merge the ZIP contents into the clean repository, preserving public and tests. Open Terminal at the repository root with Node 24.24.0 and run these commands separately.

    node --test "tests/*.test.mjs" operations/phase28/verify.test.mjs
    node tests/preview-smoke.mjs

Local results on December 24, 2026 were 198 passes and 27 loopback checks. The new test uses synthetic data, a local signed event, mock mail and alerts and a temporary SQLite database. It checks that foreign checkout notices are ignored, a failed send alerts, retry shares the same key, replay adds no send, and a refund continues to block access after a backup is restored. No external delivery occurred. Browser automation and physical Windows testing remain unverified for this candidate.

## Hosted checks still open
After preview approval check the alias, footer and support drafts. A separate approved test transaction would exercise both existing sandbox webhook destinations. Verify the preview order, one matching notice, PDF, and receipt status. Simulated acceptance cannot demonstrate inbox delivery. Do not switch to live mode. Test an authorized inbox, a monitored alert destination and a protected snapshot in a separate recovery database before sales. Never restore over the active database.

Rollback by reverting the candidate on the preview branch only. No migration or payment configuration is required for this patch.
