# ApplyScore 1.1 • start here
 
Revision 2 replaces the first ZIP. Apply this patch to the original Git revision only. If you already extracted the first repair, use a fresh folder for this corrected copy.

## Try the repaired copy locally

1. Extract this ZIP into a **new folder**. Keep your original folder. Open corrected. Do not merge folders because the old root site would remain.
2. Install Node.js 24 if needed. Click the File Explorer address bar, type cmd and press Enter. Run `npm test`. Expect 33 passes, zero failures. No npm install, card, key or network is required for these tests.
3. With Python 3 and the Windows py launcher installed, double-click Start-Windows.bat. Visit http://127.0.0.1:8000/ and choose Try example, then Analyze resume. Confirm the footer says Phase 1.1. Python serves files only. Unlock should explain that Pages Functions are missing. This is expected locally. Close the server window when done.
4. Optional browser test with Python Playwright and Chromium installed: run `python tests/browser.py`. All browser requests are intercepted. The test uses a simulated return and does not enter payment information.

## Apply to an existing Git copy instead

Use this option only if you want the changes in a local checkout. Back up first. Place repair.patch one folder above the repository. Open Command Prompt inside the repository. Run each line separately.

    git status --short
    git rev-parse HEAD
    git apply --check ../repair.patch
    git apply ../repair.patch
    npm test
    git status --short

Stop if the first command lists changes, HEAD differs from 7d66cf1ca5ebbecc70cba4169274832a69561d49 or the check fails. Review the patch before applying. It deletes the old Phase 1 root files and historical test log. It leaves the Phase 1.1 site under public. To reverse on an otherwise unchanged local copy, use `git apply -R --check ../repair.patch` then `git apply -R ../repair.patch`. No push or deploy is needed to run tests. A push to a connected branch may trigger deployment.

## Check existing Pages settings without changing anything

Open Workers & Pages and select your Pages project. Compare its deployed revision and footer with the audit. The project root should contain public and functions side by side. The output directory should be public, with no framework or build required. A static upload of public alone omits the API.

Check the active environment separately for preview and production. SITE_ORIGIN should equal the exact address bar origin, for example https://your-project.pages.dev with no path. A custom domain, www alias and preview hostname are different origins. STRIPE_SECRET_KEY should be an encrypted Stripe test secret. Never paste it into chat, GitHub, public files or screenshots. No client Stripe key is needed. This package deliberately blocks live keys and custom Stripe checkout domains.

## After separate approval for a test deployment

Use a dedicated test environment. Verify test mode first. Open Developer Tools with F12, select Network, filter for checkout and use sample text. Select Unlock once. Inspect the POST status only. Never share raw headers, session links, response bodies or storage. Stop at the hosted test page and cancel without entering payment data. Use npm test for simulated paid verification.

|Observation|What to check|
|---|---|
|No POST|Check footer, analysis results, app.mjs and engine.mjs loads, HTTPS and browser storage.|
|404, 405, 501 or HTML|Check Pages Functions deployment and root directory. Opening the API in the address bar sends GET and cannot test POST.|
|403|Compare the browser hostname with SITE_ORIGIN. Also check any edge access policy.|
|503|Check active environment origin and encrypted test secret. The original also used 503 for Stripe failures.|
|502|Check the displayed category and sanitized provider logs. Confirm standard hosted test Checkout is enabled.|
|200 JSON without navigation|Check nearby storage/URL errors and browser console. Confirm the response came from the intended function.|
|Return|Keep the same tab. Re-enter identical text, analyze and select Restore purchase. Cancellation and unpaid results should stay locked.|

Check Pricing, Privacy, Terms and both guides. A made-up static path should return 404. Before any live sales address every open launch item in ApplyScore-Audit.md. No credentials are bundled.
