# ApplyScore 2.1 | Sandbox release review

December 17, 2026 · Base b2a4352 on phase19-launch-preview · Local candidate only

## What Stripe confirmed

A read-only sandbox check found a paid USD 9.99 ApplyScore session created December 17 at 03:25:38 Central with a preview return URL and an ApplyScore product name. Its completion event had zero pending webhooks and appeared in the successful-delivery filter. The preview endpoint was enabled and subscribed to checkout, refund and dispute events. This confirms Stripe delivery status. It does not prove a specific D1 write or uniquely identify the uploaded PDF. The session has no build identifier. No customer details, transaction IDs or keys are included.

## Changes and limits

| Priority | Area | Change |
| --- | --- | --- |
| High | functions/api/webhook.js, lib/store.js, migrations/003-dispute-review.sql | Earlier versions retained event types without dispute outcomes. New signed events store a hashed case ID and limited outcome. Lost, unknown, conflicting, missing and unreviewed outcomes stay locked. Earlier blocks and refunds still take precedence. |
| High | functions/api/checkout.js | A D1 preview missing the new view would fail payment verification. A readiness check now stops new sessions before calling Stripe when that view is unavailable. REQUIRE_DB=true remains essential. |
| Medium | public/app.mjs | A wrong passphrase or unreadable first entry formerly hid later valid receipts. The app tries up to eight matching encrypted entries. If none work and any remain locked, it stops before a new payment. Use an exported backup for older entries. |
| Low | functions/api/checkout.js | Set the hosted checkout display name to ApplyScore on newly created sessions. Existing sessions, account branding, product records and bank statements remain unchanged. This parameter still needs a hosted sandbox check. |

## Windows preview and rollout checklist

1. Extract ApplyScore-2.1.zip into a fresh folder. Install Node 24 if needed. Double-click Test-Windows.bat. Expect 145 passes. Run node tests/preview-smoke.mjs from that folder with port 8000 free for 27 additional checks. Use Start-Windows.bat for the free example. Local payment buttons are paused.
2. Before any hosted update, back up the dedicated sandbox D1, verify a restore in isolation and confirm the database name. A fresh test database needs migrations 001, 002 and 003 in order. The existing Phase 2.0 preview needs only 003 after confirming 001 and 002. Never paste these into production. Run operations/dispute-counts.sql to verify the view. An empty result is valid.
3. Check the preview binding DB, REQUIRE_DB=true, CHECKOUT_MODE=sandbox, SITE_ORIGIN, test key, one-time USD 9.99 price and webhook signing secret privately. Confirm old checkout attempts have finished. A changed checkout payload changes the retry key. Keep live payments and outbound mail disabled.
4. After approval, update only the preview branch. Check the name and amount in a new sandbox checkout. Test cancellation, receipt recovery, PDF access and webhook processing on the hosted version before release. Reconcile the sandbox record with the Stripe event privately. Restore the prior preview code on failure and preserve the additive tables.
5. Hold production. Still needed are hosted verification, physical mobile checks, a reviewed backup restore, support and refund ownership, privacy and terms review, and a separately reviewed live-payment implementation. This build only accepts test credentials.

## Dispute review for the operator

Run operations/dispute-counts.sql for counts. For a reviewable win, independently confirm the same payment, case and closing event in Stripe. Query dispute_queue joined to dispute_events by case_digest for the matching won event. Compare its event_digest against SHA-256 of the UTF-8 JSON string encoding of the Stripe event ID, including the quotation marks. Keep all identifiers private. Never use an untrusted receipt as approval.

Only after specific authorization, an operator with database access can bind that digest to ?1 in operations/review-win.sql. Never execute the whole operations folder. No public approval endpoint exists. Exactly one inserted row records the approval. Zero means stop and investigate. An approval only clears that case's history check. It cannot create a paid grant. Fresh verification still checks the original purchase, current charge, secret and report. Prior blocked_at entries, including blocks recorded during an active dispute, require separate reconciliation. Do not clear them manually. Legacy events lack reliable outcome data. If needed, record a hold through a separately reviewed operator procedure.

## Evidence

145 automated tests with mocked payments and 27 local route checks. SQLite fixtures covered reordered and duplicate events, multiple cases, missing schema, prior blocks, conflicting outcomes and refunds. No remote mutation or test purchase was performed. Browser and provider behavior for 2.1 remain unverified.

Stripe references include https://docs.stripe.com/api/events/list and https://docs.stripe.com/api/disputes/object. The session display override follows the connected Stripe API schema.
