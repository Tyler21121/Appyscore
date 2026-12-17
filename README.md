# ApplyScore 2.2 | Sandbox candidate

**Preview upgrade**  Read REVIEW-2.2.md before deployment. Existing 2.1 previews already have 003. Keep optional mail off unless the separate 004 migration and private sandbox adapter are ready. Never run operations/review-win.sql as a migration.
Read START-HERE.md for the current preview limits and review steps.
Read LAUNCH.md first. Keep checkout in sandbox mode.

Built against 5c67be5. No credentials, production checkout or external database required for the automated tests. Extract the application into a new folder. Preserve the deployed 1.8 revision for rollback.

## Try it on Windows

1. Install Node.js 24. Open the extracted folder, type cmd in the File Explorer address bar and press Enter.
2. Run npm test or double-click Test-Windows.bat. The suite uses mocked Stripe calls and a simulated browser environment. No npm install is required.
3. Run node tests/sample.mjs sample.pdf in this folder to generate a fictional example for offline design review. This development command is outside public and is never served by Pages.
4. With Node.js 24 installed, double-click Start-Windows.bat. Visit http://127.0.0.1:8000/ and select Try example then Analyze resume. Expect 57% and four matches. This static preview has no payment functions. The server warning on Unlock is expected locally.
5. For optional browser tests use Python Playwright and a trusted Chromium installation. Set CHROME to the executable path if necessary and run python tests/browser.py. This smoke test intercepts requests. It does not run real payments. The 2.2 browser test needs a working Chromium binary. The build host lacked one.

## Cloudflare preview after approval

Use the ZIP contents directly at the repository root or apply the separate patch once to a clean copy at 5c67be5. Preserve lib, functions, tests and public as siblings. Avoid GitHub uploads into a nested folder. When applying the patch from the project root, place it one level above the repository and run each command separately.

    git status --short
    git rev-parse HEAD
    git apply --check ../ApplyScore-2.2.patch
    git apply ../ApplyScore-2.2.patch
    npm test

Stop on unexpected local changes, a different base or a failed check. Reverse on an otherwise unchanged copy with git apply -R ../ApplyScore-2.2.patch. Pushing main can auto-deploy. Use an isolated preview for testing before any production rollout.

Pages uses the repository root, build output public, no framework or build command. Set SITE_ORIGIN to the exact preview HTTPS origin. Use an encrypted STRIPE_SECRET_KEY with a standard sandbox test secret and STRIPE_PRICE_ID set to the same sandbox's active one-time USD 9.99 price. See LAUNCH.md for the DB binding, REQUIRE_DB and the separate webhook secret. Do not copy production secrets to an untrusted preview. No live keys are accepted.

## What to verify before rollout

1. Use the built-in example. Check that the PDF button is hidden. Open Checkout. Confirm the sandbox label and $9.99 before using any official Stripe test data.
2. Cancel once. The report should remain free and locked. A success URL by itself must never grant a download.
3. Complete a separately authorized test payment in the same tab. The derived report should reappear automatically. Verify the PDF unlocks only after the server checks the payment. The original textareas are intentionally empty on return.
4. Choose Generate and download PDF. Expect two pages for the sample. Confirm the four matches, three gaps and personalized editing plan. Longer requirement lists paginate.
5. On a private device, opt into Remember and enter a 14+ character passphrase before Checkout. Close the tab and reopen the same origin in the same browser profile. Choose Try example, Analyze resume, re-enter the browser passphrase, then choose Restore purchase. A different analysis must remain locked. Forget saved receipts removes current-tab and remembered entries. Close other open tabs too.
6. Refund and dispute behavior is tested with fixtures. No refunds are issued by the application. Do not modify Stripe records without separate approval. A full or partial refund or disputed charge blocks subsequent downloads, including downloads from an already unlocked screen. If Stripe cannot supply charge details, retry Restore later before making another purchase.

## Design and limits

- The paid PDF is built in lib/report.js via POST /api/report. Both verify and report independently retrieve the sandbox session with line_items and payment_intent.latest_charge expanded. The backend checks the secret binding, report hash, status, amount, price and charge. It never trusts a browser flag. The original v11 and v12 purchase tags remain compatible. The public legacy scorer supports recovery when extracted terms have changed. The v12 tag remains the payment contract for 2.2.
- Returning in the original tab uses a pending analysis snapshot for up to 24 hours. A receipt alone cannot reconstruct lost input. New 30-day receipts encrypt the session ID and secret. The report hash, lookup tag and expiry remain readable. This is device-local recovery, not authenticated cross-device access. A charge change is detected on the next check. No automatic refund issuance or revocation of files already saved.
- The free analysis runs locally. PDF generation sends derived terms and analysis to the server. Sandbox D1 stores payment metadata and counters. The request cap is 64 KiB. The PDF uses English text and standard fonts. The score is a heuristic, not an accuracy claim. Short technical terms, section changes, MS 365 and preferred tags have additional test coverage. Synonyms, ambiguous terms, mixed requirements and non-English text can still be misclassified.
- Treat this as a prototype. Open source cannot prevent local recreation. Maintain and review the pinned reader dependencies, verify shared rate limits, define operator support and retention, review legal policies and test Windows, browsers and deployed Pages before real sales. Keep live payments disabled.

[Stripe expandable fields](https://docs.stripe.com/api/expanding_objects) | [Charge details](https://docs.stripe.com/api/charges/object) | [Stripe test data](https://docs.stripe.com/testing)

## Phase 1.4 writing and analysis

Analyze the sample, scroll to Writing workshop, and edit the sample line. For example, try “Responsible for resolving 25 Windows tickets” and choose Suggest a rewrite. Review the action verb and supply an outcome only if true. Open Draft a cover letter and enter the organization, role, reason and a real example. Create draft, review it, remove any bracketed prompts and download the text file before changing inputs or opening Checkout. Cover letters are separate from the premium report. No AI service or additional credentials are needed.

The new breakdown explains required, preferred and other terms. For example, matching one of two required terms and one preferred term yields 3 of 5 weighted points, or 60%. A category without terms is marked None detected. The underlying 1.3 calculation and report fingerprints are unchanged. See OPERATIONS.md before any deployment. Live sales are disabled. Support links open a manual email draft.
