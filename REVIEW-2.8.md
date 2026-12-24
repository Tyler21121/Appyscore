# ApplyScore 2.8 | Preview patch for review
December 24, 2026 • Local only • Hold real sales

This ZIP contains changed files and test evidence. Keep the original project as a backup. Extract a fresh copy of Tyler21121/Appyscore branch phase19-launch-preview at b607aeddbf7ff67c7919975176d8b95da68d2d88. Copy the contents of this ZIP into that folder, merging folders and replacing only functions/api/webhook.js. Keep all operations and evidence files outside public. No database migration or settings change is included.

## Windows verification
Use Node 24.24.0. Double-click Test-Phase28.bat from the merged project. Expect 196 Node checks and 27 local HTTP checks. With Python Playwright and a trusted Chromium installation, set CHROME to the browser executable and run python tests/browser.py and python tests/two-tabs.py from the project root. Both launches were blocked here because the Chromium wrapper points to an absent binary. The batch file itself has not run on Windows.

## What changed
The webhook verifies the signature first. It checks the signed Checkout Session success URL against the expected site and exact return path. A different URL gets an ignored response before notice storage or mail. If the URL is absent the session must already have a local order, otherwise the handler requests a retry. Verify SITE_ORIGIN matches the preview webhook host before deployment. A missing setting falls back to the request origin for webhooks. The checkout route itself still requires SITE_ORIGIN. Test the exact return URL again if checkout paths change. Review retries for older snapshots without an order.

This change is one-way. Both Stripe destinations remain active, and the unchanged main site can still receive events. Refunds and disputes lack a Checkout return URL. They remain recorded to avoid losing holds that arrive early. A dedicated preview Stripe sandbox is still needed for complete separation. Keep the historical unmatched record for reconciliation.

## Local evidence
181 existing application tests plus eight new webhook tests and seven monitoring and recovery tests passed. The 27 HTTP checks include reader isolation, missing routes and paused local checkout. The prior hosted $9.99 simulation ran on 2.6. It did not exercise this patch. No new checkout was started.

## Remaining acceptance checks
1. Review the patch and test on the preview only after approval. Verify a new preview checkout, signed notice, repeat delivery, one verified order, PDF and simulated receipt. Use the local signed fixtures for foreign events. Do not trigger the main site to test isolation.
2. In a separate authorized test database restore a protected synthetic snapshot. Compare two independent offline SQLite copies from the same recovery point with node operations/phase28/compare.mjs source.sqlite restored.sqlite. Verify a blocked order and dispute review in the restored application. No hosted restore has run.
3. The monitor is a separate scheduled Worker candidate. Bind only the preview DB and an authorized internal ALERTS service. Set MODE to applyscore-preview and MAIL_CHECK to enabled only with migration 004, otherwise disabled. DRILL=yes triggers a drill. Remove it afterward. Assign an operator, group repeated categories, verify actual receipt, and monitor missed runs separately. The existing unmatched completion will trigger review. No schedule or destination has been installed.
4. The sandbox sends simulated receipts. Use an approved controlled inbox and test adapter before claiming delivery. Verify no duplicate on retry. Never send resumes or recovery secrets by email.
5. Roll back the preview by restoring only the original webhook file from the base commit. Keep all payment records. Reconcile notices received during the test.

## Privacy and customer policy review
The current terms describe sandbox use. They explain that partial refunds and disputes can block subsequent downloads. Before sales define refund eligibility, request period, duplicate-charge handling, delivery failures, response times and an accountable support contact. Verify the mailbox and test the escalation process. Review tax and consumer obligations before publishing commercial terms.

The privacy page describes browser processing, extracted report data, simulated email and device receipts. Confirm actual provider retention, set retention and deletion rules for order history, backups and logs, and verify a deletion request end to end. Local clearing cannot delete provider records. Avoid collecting resume text or checkout identifiers in monitoring. This is a technical and editorial review only.
