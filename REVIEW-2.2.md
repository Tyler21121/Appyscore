# ApplyScore 2.2 | Preview review

December 17, 2026 · Base 5c67be5 on phase19-launch-preview

**Decision**  Ready for isolated preview testing with email delivery disabled. Hold production and real payments. No hosted changes are part of this local package.

## Try the update on Windows

1. Extract ApplyScore-2.2.zip into a new folder. Keep your old copy. Install Node 24 if needed. Double-click Test-Windows.bat. Expect 155 passes.
2. Double-click Start-Windows.bat. Try example loads fictional data. Analyze resume should show four matches out of seven, or 57%. The desktop example card is illustrative and hides on small screens.
3. Open Help, find Payment help and choose a scenario. Review the next step and draft. Close your email app without sending. The page makes no refund or support submission.
4. Local checkout is paused. The automated suite simulates payment and receipt delivery. After a separately approved preview update, check cancellation, verified return, PDF download, encrypted backup and restoration using fictional data. Check a narrow phone with its keyboard open.
5. Git users can apply ApplyScore-2.2.patch once to the exact base following README.md. Use the source archive or the patch, never both.

## Findings and changes

| Priority | Files | Cause and action |
| --- | --- | --- |
| High if email is enabled | lib/mail.js, migrations/004-optional-receipts.sql | Duplicate webhooks previously relied entirely on the delivery service. A session-specific database claim now limits concurrent dispatch. The adapter must still honor the same idempotency key if it accepts a message before a crash or timeout. |
| Medium | lib/mail.js | Only immediate completion was handled. A successful delayed payment now uses the same paid-status, amount, identity and dispute checks. Refund history is rechecked before dispatch. |
| Medium | public/app.mjs, public/index.html | A return could leave the payment message below the viewport and a canceled redirect without saved input claimed a report was present. Return focus now moves to payment controls when the snapshot exists. Only a verified grant shows confirmation. |
| Medium | public/support.html, public/contact.mjs | A generic draft gave little guidance for possible duplicate payments. Five fixed choices now explain recovery, duplicate concerns, cancellation, disputes and refund review. Drafts contain only the product version and fixed issue wording. |
| Usability | public/index.html, public/style.css | Long mobile instructions pushed the inputs down the page. The compact mobile introduction now provides direct form access, wider passphrase input and a sample shortcut. Desktop includes a sample scorecard. |

## Automatic receipt boundaries

Default behavior keeps the existing local .eml download. No outgoing provider is configured. The optional webhook integration accepts only fictional example.com addresses, signed sandbox sessions, one-time USD 9.99 paid events and matching D1 order history. It cannot email real customers. A response marked accepted means the adapter acknowledged the request, not inbox delivery.

The current Phase 2.1 sandbox can run this build without migration 004 while RECEIPT_DELIVERY stays unset. To test automatic handling separately, back up an isolated test D1, apply 004 after 001 through 003 and verify receipt_delivery exists. Bind RECEIPT_MAIL to an approved private test sink accepting POST /preview with JSON fields to and message and an Idempotency-Key header. Require duplicate suppression by session, no forwarding and no body logging. Set CHECKOUT_MODE=sandbox and RECEIPT_DELIVERY=sandbox only for that isolated test. The binding itself is not included. Keep real addresses and credentials out of the project.

A failed dispatch returns a retryable webhook failure. There is no background retry worker. A duplicate during a processing lease can retry after 90 seconds. The database records state, timestamp, attempt count, temporary lease and hashed session reference. Audit aggregate state with SELECT state, count(*) FROM receipt_delivery GROUP BY state. Keep delivery disabled if routing, deduplication or retention is uncertain. Roll back with the prior code and delivery disabled. Preserve existing records.

## Production security review

- Keep live keys disabled. Checkout and downloads remain sandbox-only. Enforce the exact SITE_ORIGIN, REQUIRE_DB=true and separate secret bindings. Verify webhook signatures and database writes on a hosted preview after approval.
- Prior dispute blocks can require separate operator review. Do not clear history or issue an automatic refund based on a browser report. Refund actions and real customer communication require a separately approved process.
- Tab receipts remain readable to code on the same origin. Keep shared devices out of recovery tests. Review older plaintext entries, parser updates, access revocation, privacy disclosures and provider retention before launch.
- No live provider, inbox delivery test, production penetration test or legal sign-off is included. Assign an owner for failed notifications, disputes and support before launch.

## Test evidence

155 Node tests with mocked payments and mail, 27 local route checks and 170 width checks in Qt WebEngine using Chromium 83. The layout fixture covers 17 page states at 320, 360, 375, 390, 414, 740, 760, 768, 1024 and 1280 CSS pixels. Payment and cancellation layout states are simulated. See TEST-RESULTS.txt and LAYOUT-2.2.json. The separate Playwright script could not launch because the standalone Chromium binary was missing. No physical-device or deployed 2.2 test was performed.
