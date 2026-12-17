# ApplyScore Phase 1.1 audit • 12 December 2026

[Tyler21121/Appyscore, main at 7d66cf1](https://github.com/Tyler21121/Appyscore/tree/7d66cf1ca5ebbecc70cba4169274832a69561d49) • All 31 tracked files in this snapshot. Locations below refer to the original. Many files have one long line, so symbols identify the relevant code.

## Checkout diagnosis

First check the deployed footer. **Phase 1** identifies the old frontend. **Phase 1.1** identifies the intended frontend. In the latter case check the POST response in the browser Network panel. A missing function, a different hostname and a rejected test key require different fixes. No deployed URL, production response, dashboard settings or logs were available. The exact incident cause remains unknown.

I reproduced two failure paths locally. Serving the root hid payment after analysis. Serving public at 375 × 810 with a mocked 404 put the failure message above the viewport. All original public navigation targets exist. I did not find a typo in the two API paths. Opening checkout uses same-tab navigation after a server call. It does not require a publishable key, a payment link or a popup.

## Prioritized findings

|Severity|File and cause|Repair or action|
|---|---|---|
|High|Root index.html, app.mjs last line and config.mjs vs public/index.html and public/app.mjs. Two incompatible sites. Empty paymentLink leaves the old button hidden. Two copies of _shared.js make editing the wrong one easy.|Removed obsolete root frontend, its assets and unused helper in corrected copy. Keep public as output. Original stays in GitHub.|
|High|public/app.mjs api and premium.onclick, public/index.html #status. No progress, generic non-2xx error, HTML parsed as JSON and feedback far from button.|Added nearby live status, timeouts, error categories and retry controls.|
|High|public/app.mjs premium.onclick and restore.onclick. One storage slot overwrites previous purchases. Parallel clicks create competing sessions. A later edit can race verification or export.|Lock pending payment actions, preserve sessions per report, read original saved entry, check current report after waits and check storage before redirect. This does not prevent separate later purchases.|
|High before live use|public/app.mjs grant and PDF generation. Paid features run entirely on the client. Same-tab secrets are lost when the tab closes. No recovery, refunds or persistent entitlements.|Open. Test mode only. Before live use design server-enforced delivery, durable recovery, refund handling and privacy controls. Keep raw documents local unless a new privacy design is approved.|
|Medium|functions/api/_shared.js allowed, checkout.js and verify.js line 2. SITE_ORIGIN was normalized for comparison but concatenated raw into return links. A trailing slash produced //, a path could misdirect returns. Missing configuration, provider errors and malformed JSON were ambiguous.|Use one HTTPS origin, reject paths, classify errors, require JSON, bound provider time and validate the returned test ID and hosted URL. Preserve exact Origin check. Standard Stripe hosted domain only.|
|Medium|functions/api/_shared.js stripe and verify.js accepted live configuration as well as test. No environment guard against accidental live use.|Explicit test-only policy in this package. Requires standard test secret, test ID and livemode false. No evidence of a live charge.|
|Medium|public/app.mjs file.onchange and reset. Late document read can refill a cleared form. Failed replacement can leave old resume ready for analysis.|Invalidate old reads and clear previous resume on selection. Tested clear during pending read.|
|Medium|public/app.mjs dynamic imports. Mammoth 1.9.0, PDF.js 4.10.38 plus worker and jsPDF 2.5.2 run from external CDNs. npm has no inventory of them. Third-party code can access page data and outages break features.|Open. Review, vendor and pin audited builds including transitive files. Test before changing versions and add a compatible content security policy. [jsPDF advisory](https://github.com/advisories/GHSA-8mvj-3j78-4qmw) concerns addImage, which this text-only exporter does not call. No reachable exploit established.|
|Medium|functions/api/checkout.js and verify.js have no application rate limits. Origin checking alone does not control automated request volume.|Open. Review existing edge controls and configure limits for both POST routes before launch. No Cloudflare settings changed.|
|Low|public/ lacks 404.html. Pages can serve the home page for unknown paths. No broken internal href found.|Added a real missing-page template. Confirm deployed status separately.|
|Low|public/engine.mjs analyze limits terms to 60 and excludes short tokens such as C# and Go. public/style.css lacks wrapping for long keywords.|Added wrapping. Scoring unchanged to preserve existing report hashes. Disclose extraction limits and version future scoring changes.|
|Low|Test-Windows.bat calls npm without call. On Windows a nested batch command can skip the following pause. TEST-RESULTS.txt is historical.|Use call npm test. Current test evidence is separate. Windows batch execution unverified.|
|Launch blocker|public/privacy.html and terms.html contain operator placeholders.|Supply real support, retention and refund information before public sales. No details invented.|

## Coverage and boundaries

Reviewed both HTML/CSS/JS sets, guides, pricing and policies, robots.txt, _headers, package.json, tests and recorded output, Windows starters and upgrade wrapper, README and all Functions. No tracked Wrangler configuration, CI workflow, dependency lockfile or build step. No npm runtime dependencies declared. No obvious Stripe secret key detected in tracked source. This is a snapshot review, not a history or account audit. The public GitHub visibility differs from README's private-repo suggestion. Never commit local secret files. Added ignore rules.

The server already fixes USD 9.99 and checks paid, complete, mode, product, amount, currency, report and binding. The repair retains these checks. A success query string alone never unlocks a report. The hash identifies computed report output, not an exact source document.

Original 18/18 Node tests passed. Repaired 33/33 passed on Node 24.24.0. Added handler tests, local target checks and a simulated DOM calling both actual handlers with Stripe mocked. Separate offline Playwright Chromium run mocked the API and Stripe page. It covered mobile feedback, double click, same-tab navigation, cancel, restore, input changes, TXT and clear. No real Stripe request. No live Pages routing, Windows runtime, CDN availability, PDF/DOCX parsing, actual PDF output or current cross-browser compatibility verified. No active security probing.

[Cloudflare Functions setup](https://developers.cloudflare.com/pages/functions/get-started/) · [Pages 404 behavior](https://developers.cloudflare.com/pages/configuration/serving-pages/) · [Stripe hosted checkout](https://docs.stripe.com/payments/existing-customers?platform=web&ui=stripe-hosted)

## Revision 2 • Recovery retest

Both regression cases failed against the first repair and passed after the following changes.

|Severity|Location and cause|Resolution|
|---|---|---|
|High|functions/api/_shared.js stripe and functions/api/verify.js treated a provider session lookup 404 as a general outage. This stopped the search before older paid sessions.|Report the missing session as unverified and continue checking earlier receipts. A provider outage still stops the process. A missing Pages route still shows a routing error.|
|Medium|public/app.mjs sessions performed a storage write before reading saved receipts. At quota, the receipt could still be readable.|Only check write access when starting checkout. Tested read-only recovery from the original storage format after a newer session went missing.|

The mobile test simulated storage write failure and a missing newer receipt in the same browser tab. No support for recovery after tab closure has been added.
