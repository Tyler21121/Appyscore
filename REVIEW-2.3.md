# ApplyScore 2.3 • Sandbox review
17 December 2026 | Tyler21121/Appyscore | phase19-launch-preview | 5cd251906a0b4f191fda8ecc437ee97fe2ea5aad

**Local review only. Hold production.** No service was connected or changed. No email was sent. The optional Resend simulation is a proposed choice. Real customer delivery remains disabled.

## Try it on Windows
1. Extract the ZIP to a new folder. Keep the previous version. Open the app folder with package.json. Install Node.js 24 if needed. No credentials or npm install needed.
2. Double-click Test-Windows.bat. Expect 160 passes. Double-click Start-Windows.bat and visit http://127.0.0.1:8000/ if needed. Choose Try example and Analyze resume. Expect 57%. Local checkout is paused by design.
3. Open the sample HTML at the top of the package to review the email offline. The .eml is a local preview. It cannot restore access.
4. Git users can instead follow README.md on a clean preview branch at the exact revision above. Apply the patch only once. Do not push, as hosting may automatically deploy. To undo local changes use a fresh copy or reverse the patch on the unchanged patched tree.

## Priorities and evidence
- **High launch blocker • lib/mail.js, lib/resend.js, migrations/004-optional-receipts.sql.** The private mail binding had no configured provider. The new opt-in simulator only accepts fictional example.com checkout addresses after signed paid events and order checks. It posts fixed content to delivered@resend.dev, never to the buyer. The message contains no report, receipt, access link or passphrase. A derived retry identifier is sent. A missing provider acknowledgement returns a retryable webhook error. Payment verification remains separate. Database acceptance is not proof of inbox delivery.
- **Medium • public/app.mjs, encrypted import.** The import compared only the current analysis hash while ordinary Restore also checked the earlier engine. Both paths now recognize the earlier result and require server payment verification. A regression test uses MS 365, which produces different analyses. Wrong passphrases and unmatched reports remain locked. Losing both a backup and browser access can still prevent recovery.
- **Medium • lib/access.js and public/app.mjs.** Unpaid completed sessions previously gave generic feedback. Bound test sessions now distinguish canceled or failed intents from unconfirmed payments. Neither unlocks a report or starts a second checkout. Customer guidance directs unresolved failures to Help. No automatic refund or charge retry.
- **Low • public/launch.mjs and public/privacy.html.** Replaced the plain receipt with branded text and HTML alternatives, added recovery instructions and described optional provider processing.

## Optional isolated preview after approval
Keep RECEIPT_DELIVERY unset for normal use. If approved, first confirm a dedicated preview D1 database with migrations 001–003 and apply 004 there only. Use CHECKOUT_MODE=sandbox. Store a sending-only Resend key as the preview server secret RESEND_API_KEY. Set RECEIPT_DELIVERY=resend-test last. The older sandbox flag selects a separate private service binding. Never put keys in Git, frontend code or chat. Verify sender eligibility before enabling. Remove the flag to disable external calls.

Use fictional data and an example.com checkout address only. Verify one accepted test event, duplicate suppression, and a locked report on failure. Confirm the PDF opens. Export a receipt with a unique passphrase of at least 14 characters. In a separate profile analyze the same text and import the file. Check a wrong passphrase first. Never send the backup to support.

Before real delivery, approve a provider and sender domain, verify sender authentication, review retention, bounce handling and privacy disclosures, and test outages and retries on an isolated preview. Delivery is synchronous with the webhook and depends on retries. A lost acknowledgement can cause duplicates beyond provider deduplication windows. Confirm live-mode safeguards separately. No real-address delivery path is included.

## Checks
155 baseline tests. 160 candidate tests on Node 24, including mocked Stripe and email, plus 27 loopback route checks. Qt WebEngine tested 17 states at 10 widths from 320 to 1280 pixels with no horizontal overflow. Paid controls were simulated. Playwright could not start because the Chromium binary was missing. Windows, physical phones, hosted D1, provider acceptance, and real inbox rendering need separate checks. Previous version review files are historical.

Provider references
- https://resend.com/docs/dashboard/emails/send-test-emails
- https://resend.com/docs/api-reference/emails/send-email
