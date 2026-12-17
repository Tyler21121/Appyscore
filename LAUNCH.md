# ApplyScore 2.2 | Sandbox launch checklist

**Preview upgrade**  Read REVIEW-2.2.md before deployment. Existing 2.1 previews already have 003. Keep optional mail off unless the separate 004 migration and private sandbox adapter are ready. Never run operations/review-win.sql as a migration.

**Decision — local candidate only.** Keep 1.8 publicly deployed while testing. No live keys, live sales, outbound email or automatic refunds. The webhook receives Stripe event notifications. Support staff must review the history manually.

## Start on Windows

1. Extract ApplyScore-2.2.zip to a new folder. Keep the old version. Install Node.js 24 if needed. Double-click Test-Windows.bat. Expect 155 tests to pass. SQLite may print an experimental warning. No npm installation, credentials or hosted database are needed.
2. Start-Windows.bat with Node.js 24 opens a local preview. Try example and Analyze resume should show 57%. Expand Recover on another device. Payment functions require a separate Pages preview. Use only fictional data.
3. For Git users, README.md explains the alternative patch. Use the ZIP or the patch once. Do not push main to test. It automatically publishes changes.

## Isolated preview setup after separate approval

1. Use a dedicated test site and Stripe sandbox for ApplyScore. Confirm the test origin, price and encrypted test secret in README.md. Never copy secrets into chat, the repository, screenshots, logs or support requests.
2. Create a new empty Cloudflare D1 database for the preview. Open its SQL console and run the statements in migrations/001-sandbox.sql, migrations/002-retention.sql and migrations/003-dispute-review.sql in that order. Check that orders, limits, notices and the payment_history view exist. Avoid running against any existing customer database.
3. Bind that database to the preview Pages Functions using the exact name DB. Set REQUIRE_DB to true. With no binding and no flag the previous worker-only limits remain, payment history is disabled and the webhook returns 503. With the flag set, missing storage blocks payment routes. A configured database failure stops the affected operation. A Stripe session may already exist if a later write fails. Retry in the same tab.
4. After Stripe configuration approval, create a sandbox Webhook destination for the dedicated preview HTTPS origin followed by /api/webhook. Use snapshot events for checkout.session.completed, checkout.session.expired, checkout.session.async_payment_succeeded, checkout.session.async_payment_failed, charge.refunded, charge.dispute.created and charge.dispute.closed. Keep the sandbox dedicated because charge notices may include hashed identifiers from unrelated activity on a shared account.
5. Save the signing secret only as encrypted STRIPE_WEBHOOK_SECRET in that preview. Keep CHECKOUT_MODE paused during setup. Publish only the approved preview. Confirm the endpoint is reachable by Stripe. Switch to sandbox only for approved testing. This flag controls new Checkout Sessions. Existing open sessions can finish.
6. Check the latest deliveries in Stripe and inspect the database using the read-only queries below. Missing signatures or stale timestamps must be rejected. A delivery status alone never unlocks a PDF. Retry legitimate failed deliveries through Stripe only after diagnosing the error and obtaining approval.

## Acceptance checks

- On an approved preview, run the cancel, resume and purchase checks in README.md. Verify one session, a verified PDF and a matching payment_history entry. Repeated delivery of the same event should not add a second notice.
- On the first private device, choose Recover on another device after unlocking. Enter a unique passphrase of at least 14 characters and export the receipt. Store file and passphrase separately. Use a second clean browser profile and paste the same fictional inputs. Analyze, enter the passphrase, then select the receipt file. Download the PDF. Do not start another checkout. Check an incorrect passphrase and different report remain locked. Lost files and passwords cannot be recovered by email.
- Verify throttling with local tests. Shared limits per network address per calendar minute are 6 checkout, 36 verify and 12 report calls. Several users may share an address. This does not replace edge traffic filtering. Keep refund and dispute testing mocked. Do not modify Stripe records.
- Run python tests/browser.py with Python Playwright and Chromium. The local build host lacks Chromium. Windows, actual mobile browsers, remote D1 and hosted webhook delivery have not been tested for 2.2.

## Read-only reconciliation

    SELECT kind, COUNT(*) FROM notices GROUP BY kind;
    SELECT kind, occurred, verified_at, blocked_at FROM payment_history ORDER BY occurred DESC LIMIT 25;
    SELECT COUNT(*) FROM orders WHERE verified_at IS NULL;

A created order is a sandbox checkout attempt. It may be canceled or unpaid. Amounts are in cents. Verification and block times represent first observations, not current entitlement. Events are deduplicated by hashed event ID. Out-of-order events remain available for later joins by payment intent. Unmatched events require review. The application checks Stripe directly for every verification and download. Never grant access from a database row, a screenshot or a redirect.

## Stop before real sales

- Assign a support owner and verify mailbox delivery. Approve pricing, tax treatment, refund policy, escalation, data retention and deletion. Other payment records persist until operator removal. Establish backups and test restoration. Never request exported receipts, passphrases, card information or resume contents.
- Isolate third-party parsers from receipt handling. Review passphrase recovery limitations, abuse monitoring, rate limits, alert delivery and purchase reconciliation. No account lookup, guaranteed deduplication across unrelated browsers or email notifications are included.
- Require a separate live integration review and explicit activation approval. The current application rejects live keys and sessions. For rollback leave main at 1.8, pause preview checkout and preserve records. Coordinate removal of any approved test destination before retiring the preview. Do not drop tables or delete purchases during rollback.
