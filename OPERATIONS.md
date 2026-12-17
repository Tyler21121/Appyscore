# ApplyScore 2.2 | Sandbox operations

**Preview upgrade**  Read REVIEW-2.2.md before deployment. Existing 2.1 previews already have 003. Keep optional mail off unless the separate 004 migration and private sandbox adapter are ready. Never run operations/review-win.sql as a migration.

## Before a preview

- Confirm the Git base is 5c67be5ebf8bdde92158608a8950295bb4089cb1. Keep it as the rollback point. Do not put this ZIP in a nested folder. Use a dedicated preview origin and sandbox variables as documented in README.md.
- Run npm test. The new tests cover weighted points, template drafting, missing facts, protected report content and clearing writing inputs. The browser smoke test requires a trusted, installed browser. Verify 320, 375, 768 and 1280 pixel widths, keyboard navigation, focus visibility, screen reader feedback, file import, text download, cancel, automatic restore and PDF export before public rollout.
- Verify downloaded text opens as UTF-8. Try a fictional example. Confirm edits reset stale analysis and do not enter checkout or receipt data. Never use customer resumes in a bug report.

## Support and refund procedure

1. Start with the local summary of time, version and action. Do not request resume files, card data, session URLs, keys or full logs. Confirm the support inbox can receive and respond before launch.
2. For a missing PDF, check the active version and site origin. Ask whether the original tab remains open or the browser receipt was saved. Restore the identical analysis. Do not suggest another payment while verification is pending.
3. Authorized staff can use Stripe sandbox logs to confirm the matching request and payment status. Check for duplicate sessions and differentiate successful session creation from a paid charge. Do not disclose receipt data or grant access on a screenshot alone.
4. Test transactions move no money. For any report of a real charge, escalate privately to the verified account owner for investigation before any action. Never issue a refund without separate authorization and independent transaction verification. This app does not issue refunds.
5. Stripe-reported partial refunds, full refunds and disputes block subsequent PDF generation. Preserve prior downloads. Verify with mocked cases. Record a minimal outcome and delete unneeded support data.

## Release limits

Keep live payments off. Before a commercial launch assign a support owner, verify the listed contact and reviewed terms, define refund eligibility and data retention, add account-based recovery and rate limits, and review the origin and encrypted bindings. Review access controls and monitoring before changing Stripe mode. The static headers restrict embedding, objects, base URLs and form submissions. They do not isolate external PDF and DOCX scripts. Vendor and audit those scripts before handling sensitive documents. Browser receipts remain accessible to scripts on the same origin. Neither the writing prompts nor the keyword score have been validated against hiring outcomes.

## Rollback

If the preview fails, leave production at 1.8. If an approved deployment later fails, restore the known-good 1.8 Pages build and reconcile Git main before another automatic deployment. Check that the footer, sandbox badge, verification and PDF download agree with the active release. Do not delete purchase data or rotate keys as a routine rollback step.

## Phase 2.2 payment safeguards

- A repeated Unlock checks available receipts before opening Stripe. A paid receipt unlocks the report. A single matching open checkout may be resumed. Verified expired attempts allow a fresh checkout. A missing session, refund, dispute, ambiguous result or provider outage requires recovery or review. Keep the original tab and do not advise a second purchase.
- When a creation response is lost, an identical retry in this tab reuses a random binding for up to one hour. The Stripe POST uses a deterministic key derived from its parameters. A distinct browser or tab without the original state may create a separate session. Clearing storage, waiting too long or changing the report or checkout configuration can also bypass retry protection. D1 records payment observations when configured. They do not deduplicate separate purchases.
- Initial limits per hashed client IP per 60-second window are 6 checkout requests, 36 verifications and 12 PDF requests. A 429 includes Retry-After. These are conservative starting values, not measured capacity. A shared network may hit them collectively. Without D1 each worker holds up to 4,096 client and route pairs. Entries can be evicted and counters do not cross workers or restarts. Missing IPs share one bucket. Configure shared D1 counters and add edge enforcement and monitor false positives before accepting real sales.

## Support triage

Use the verified support channel once mailbox ownership and delivery have been checked. Ask for the version, UTC time and failed step only. For a possible duplicate, pause retries, review authorized provider records privately and distinguish separate sessions from separate successful charges. Do not issue or promise refunds from screenshots. Escalate potential real charges to the owner. Require an approved policy and explicit authorization before any financial action. Confirm the result privately, record a minimal resolution and remove unneeded copies.

Suggested reply for a missing sandbox PDF

> Please keep the original tab open. Choose Restore purchase. If you see a request limit, wait one minute before trying again. If the problem continues, send the summary from Help. Please leave out documents, payment information and checkout links.

## Monthly sandbox review

Run operations/retention-review.sql in the isolated sandbox console only. It returns counts. Record the review date and counts. Investigate unresolved orders and unmatched notices after 90 days without activity. Review verified history for ongoing recovery and support needs at that point. Retain blocked, disputed and refunded records for reconciliation. Require a separate decision before any deletion beyond the existing expired-unpaid cleanup. Test restoring a protected database backup in isolation before any approved change. The regression suite checks synthetic row restoration only. No scheduled job is installed.

## Parser updates

Use the matching PDF.js main and worker builds together. Review the upstream release, license and checksums, update both SHA-256 pins in public/read.mjs and rerun tests and browser imports before release. Update the DOCX pin whenever public/docx.mjs changes. Keep the reader sandbox and network restrictions in place.
