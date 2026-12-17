# ApplyScore 2.2 • local sandbox preview

**Preview upgrade**  Read REVIEW-2.2.md before deployment. Existing 2.1 previews already have 003. Keep optional mail off unless the separate 004 migration and private sandbox adapter are ready. Never run operations/review-win.sql as a migration.
This sandbox candidate builds on Phase 2.1. Read REVIEW-2.2.md for the changes and limits. Production remains unchanged. No keys are needed.

## Open it on Windows
1. Extract the full ZIP to a new folder. Keep your existing version in place. If needed, install Node.js 24 from https://nodejs.org/.
2. Open the extracted folder containing package.json. Double-click Test-Windows.bat. Expect 155 passes. A SQLite warning can appear.
3. Double-click Start-Windows.bat. Keep the server window open. If needed open http://127.0.0.1:8000/ in your browser. Choose Try example and Analyze resume. Expect 57%. Close the server window to stop it.
4. Open Help to review the feedback options. Open a draft only if desired. You decide whether to send it. Use fictional data throughout.
5. Local checkout is intentionally paused. The payment tests use mocks. Never enter real payment details. The separate patch is for Git users who prefer to apply changes to 5c67be5. Do not apply the patch on top of the ZIP.

To see the new sample, open a command prompt in this folder and run `node tests/sample.mjs sample.pdf`. Open sample.pdf and review page 3.

## Ten areas to review
1. Document import. PDF and DOCX processing runs in a temporary frame restricted to scripts, using a dedicated message channel. It has no same-origin permission. Limits include 10 MB, 50 PDF pages, 200,000 extracted characters and a 25 second timeout. The frame is removed on reset. Limits do not guarantee bounded parser memory. PDF.js 5.6.205 is bundled with its license. DOCX uses native raw deflate and reads the main Word text only. An older browser may need pasted text. The frame blocks network connections.
2. Recovery. Export an encrypted receipt before Lock. Lock removes the selected receipt from current tab and browser storage. Other tabs, exports and prior PDFs remain. Remember now requires a unique browser passphrase of 14+ characters before checkout. Re-enter it after analysis to restore. Old entries stay unencrypted until verified with Remember selected. Tab receipts are readable to scripts on the site. Lock does not revoke server access.
3. Database. Apply migrations 001, 002 and 003 on a disposable preview D1. The first checkout in a client minute triggers cleanup of up to 100 old orders and 100 old notices. Only expired unpaid records older than 30 days without evidence of payment qualify. Avoid shared data. Back up before using existing databases. No hosted cleanup has run.
4. Email. After payment, download a test email after fresh verification. No mail is sent. The optional sandbox adapter needs RECEIPT_DELIVERY=sandbox, CHECKOUT_MODE=sandbox and a RECEIPT_MAIL service binding implementing POST /preview and deduplication by Idempotency-Key. Only fictional example.com recipients qualify. Leave it disabled. No real delivery provider is included.
5. Refunds. Help offers refund review and cancellation drafts. Stripe verification continues to block new downloads on refunds or disputes. No automatic refunds. Validate cancel, retry and full and partial refund simulations before release.
6. Mobile. Check narrow screens, keyboard focus, long text, navigation and file controls at 320, 375 and 768 pixels.
7. Homepage. New heading, step card, color treatment, responsive controls and sandbox copy.
8. Search. Page descriptions and homepage social metadata are included. Noindex remains intentional. Review canonical domain and sitemap before public indexing.
9. Feedback. Fixed topics and ratings open an optional email draft. No free text or receipt data is attached by the app.
10. Testing. TEST-RESULTS.txt includes Node tests and local HTTP checks. The browser test could not launch on the build host because Chromium was missing. Windows startup, rendering, real document extraction, sandbox delivery and mobile behavior still need browser verification.

## Before any hosted release
Use a new branch, isolated sandbox database and an approved preview origin. Keep the production and existing preview settings unchanged. Confirm /reader returns its sandbox policy, verify PDF and DOCX extraction, try a scanned file, reselect a file, clear during reading and check receipt lock and recovery. Test new privacy and payment paths in a browser. Do not promote until the checks pass. README.md and LAUNCH.md contain setup details.
