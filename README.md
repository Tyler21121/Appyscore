# ApplyScore 1.2 • Sandbox only

## Start on Windows

1. Extract the ZIP into a new folder. Keep your previous version as a backup. You should see public, functions, tests and package.json together. There is no corrected subfolder.
2. Install Node.js 24 if necessary. In the extracted folder, click the File Explorer address bar, type cmd and press Enter. Run npm test. Expect 43 passes. No npm install, Stripe key or card needed.
3. For a visual preview, install Python 3 with the Windows py launcher and run Start-Windows.bat. Open http://127.0.0.1:8000/ and choose Try example then Analyze resume. Look for Phase 1.2 in the footer. The Python server serves static files only. Unlock will show a Pages Functions error locally. This is expected.
4. Optional offline browser checks use Python Playwright with Chromium installed. Run python tests/browser.py. Set CHROME to a compatible browser executable if needed. The browser test intercepts network requests.

## What changed

The GitHub snapshot e19f903 includes the previous repair under corrected/ while the older root functions/api/checkout.js still emits a generic 503. A Pages project rooted at the repository will use those older functions. This is a confirmed layout conflict. The exact reason for the earlier 503 remains unknown. The successful $10 dashboard request was unrelated.

Phase 1.2 puts the repaired app at the project root. The server uses a Stripe catalog price instead of creating inline product data. It requests a single card checkout in USD and checks the returned test session, expanded line item, amount, currency, quantity and price before redirect. Restore checks the original session metadata and saved report binding. Older Phase 1.1 sessions use the previous verification rules. Only standard Stripe test secrets and checkout.stripe.com hosted sessions are supported.

## Cloudflare setup after approval

Pushing to main can trigger automatic production deployment. Keep this copy local until ready. Use a separate test project or preview with its own exact hostname and sandbox settings. A Git-backed Pages project should have the following settings.

| Setting | Value |
|---|---|
| Project root | Repository root, usually blank. No corrected or public subfolder here. |
| Framework | None |
| Build command | Leave empty |
| Build output directory | public |
| Functions directory | functions at the project root, alongside public |

In the Stripe sandbox, open Product catalog, select Apply, then open the $9.99 USD one-time price. Copy its Price ID. It starts with price_. The product ID starts with prod_ and will be rejected. Confirm the selected price is active. The application trusts the operator to select the correct product. Another supported price with the same amount could belong to a different product.

In Cloudflare Workers & Pages, select the project, Settings, Variables and Secrets. Choose the environment that will serve the test. Set these values before the approved deployment.

| Name | Type | Value |
|---|---|---|
| SITE_ORIGIN | Text | https://appyscore.pages.dev for the existing production hostname only. For previews use the actual HTTPS preview origin without a path or trailing slash. |
| STRIPE_SECRET_KEY | Secret | Standard secret beginning sk_test_ from the same Stripe sandbox. Keep it encrypted. Never put keys in source, screenshots or messages. |
| STRIPE_PRICE_ID | Text | The exact price_ value copied from the sandbox price. No quotes or spaces. |

Production and preview have separate settings. A new deployment is needed to pick up changed bindings. Do not deploy a static-only upload of public. If using the complete ZIP, use its extracted contents as the entire source tree. Avoid adding a second nested app to GitHub.

## Optional Git patch route

The separately supplied patch replaces the old root app and removes the nested duplicate, stale patch and old reports. Keep a backup. Use either the full source or the patch once. Put ApplyScore-1.2.patch one directory above the local Git checkout. In Command Prompt run these individually.

    git status --short
    git rev-parse HEAD
    git apply --check ../ApplyScore-1.2.patch
    git apply ../ApplyScore-1.2.patch
    npm test
    git status --short

Stop if the initial status lists changes, if HEAD differs from e19f903f525242c891223b6a1f4833417d7494d6 or if the check fails. Review the patch before applying. There is no commit or push step. To undo the patch on an otherwise unchanged working tree run git apply -R --check ../ApplyScore-1.2.patch and, only if successful, git apply -R ../ApplyScore-1.2.patch.

## Verification after separate approval for a sandbox test

Confirm the footer shows Phase 1.2. Use sample data and analyze once. In F12 → Network watch POST /api/checkout. An approved sandbox click creates a test Checkout Session. Expect HTTP 200 and the Stripe-hosted $9.99 USD checkout. Stop there and cancel without entering card details. Do not share the session URL, cookies, headers or response body. The automated tests cover paid restoration without payment. A return URL alone never unlocks a report.

| Result | Next check |
|---|---|
| Old Checkout unavailable error | Check deployed revision, project root and frontend footer. |
| HTML or 404/405 | Confirm Pages Functions are deployed with the root project. |
| ORIGIN or SITE_ORIGIN | Compare exact browser hostname with the active environment. |
| TEST_KEY or AUTH | Missing or malformed test key, or Stripe rejected authentication. Check the encrypted binding privately. |
| PRICE_CONFIG | Check spelling and use price_ rather than prod_. |
| PRICE or PRICE_MISMATCH | Check sandbox, active price, $9.99 USD, one-time billing and quantity. |
| PARAMETERS or PERMISSION | Review the matching Stripe Workbench request error and sandbox permissions. |
| RATE_LIMIT or PROVIDER | Wait before retrying. Check provider logs and connectivity. |
| SESSION | Confirm standard Stripe-hosted test Checkout with no custom domain. |

## Limits

No live keys. No durable entitlement, cross-device recovery, refund handling or server-enforced PDF generation. Keep the original tab and identical input for restoration. Browser storage loss can prevent recovery. No server rate controls included. Do not use for live sales. Review privacy, terms and contact placeholders first. Scoring is heuristic, extracts up to 60 terms and can omit short terms. Third-party PDF.js, Mammoth and jsPDF CDN imports remain subject to availability and dependency risk. Browser tests cover TXT and simulated payment flows. PDF, DOCX, actual export, Windows execution, real Stripe credentials and deployed Pages behavior remain unverified.

[Stripe Checkout](https://docs.stripe.com/api/checkout/sessions/create) · [Cloudflare bindings](https://developers.cloudflare.com/pages/functions/bindings/) · [Stripe logs](https://docs.stripe.com/workbench/overview)
