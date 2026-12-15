# ApplyScore 1.6 | Release review

**Decision — sandbox preview only.** This package cannot take live payments. No configuration change enables real sales. The existing public deployment stays on 1.5 until a separate release decision.

## Try it safely on Windows

1. Extract the complete ZIP to a new folder. Keep your old copy. Double-click Test-Windows.bat with Node 24 installed. Expect 99 passes and zero failures.
2. With Python installed, run Start-Windows.bat. Open the address in README.md. Select Help, pick Downloading the PDF and prepare the summary. Change the selection. The old result should disappear. Nothing is sent. Return to the checker and try the example. Expect 57%.
3. The local static server cannot open Stripe. For a repository copy follow README.md instead. Use either the ZIP or the patch. Pushing main automatically publishes changes. Stop before pushing.

## Preview checklist after approval

- Use the separate preview origin and test credentials described in README.md. Never paste keys into code, screenshots, reports or chat. Keep the price at USD 9.99 once. Confirm invalid credentials fail closed.
- In preview only, set the Pages text variable CHECKOUT_MODE to paused and refresh the deployment. New checkout should show the pause message. Test a previously saved, verified sandbox receipt with Restore purchase and download its PDF. Existing Stripe sessions can still finish. This switch only stops new sessions. Set sandbox to resume. An absent variable preserves sandbox behavior. All other values block new checkout. The test key checks still apply.
- Run python tests/browser.py with Playwright and Chromium. Test the deployed headers separately. Confirm PDF and DOCX sample imports, worker loading, TXT, keyboard navigation and narrow screens. Check for browser policy errors. The new policy restricts scripts and connections but still trusts external parsing services. The noindex header discourages indexing and does not control access.
- With separate approval for sandbox transactions, verify cancel, successful return, receipt recovery and PDF content. Use only fictional data. Confirm missing or unpaid sessions remain locked. Follow OPERATIONS.md to roll back.

## Stop before real sales

| Priority | Owner | Evidence required |
|---|---|---|
| Blocker | Operator | Verified support mailbox, named responder, response target, tested escalation and refund process. Confirm the address on Help, Terms and Privacy before publication. |
| Blocker | Operator and reviewer | Approve seller identity, regions, tax handling, pricing, refund rights, customer data inventory, retention periods, deletion process and vendor notices. Replace demo terms and review all sandbox labels. |
| Blocker | Engineering | Isolate and audit document parsers, implement shared rate limits and redacted monitoring. Confirm sensitive content is absent from logs. |
| Blocker | Engineering | Implement durable purchase recovery, duplicate prevention, verified payment event handling and reconciliation for failures, refunds and disputes. Test replay and out-of-order events with mocks. |
| Blocker | Engineering and owner | Design a separate reviewed live configuration with isolated keys, price and origin. Verify amount, currency, product and mode throughout checkout, verification and PDF. Keep a tested off switch. Obtain explicit release approval. |

The contact address is supplied by the owner. Mail delivery and staffing remain unverified. Never request card data or receipt secrets for troubleshooting. Use the smallest summary possible and delete unneeded copies.

## Phase 1.6 decision

Ready for isolated sandbox review only. Local Node tests use mocked payments. The Chromium executable was missing on the build host, so the browser test and a deployed Stripe flow remain unverified for this release.

1. Review OPERATIONS.md. Test the unchanged free example and Help with fictional data. Confirm you see version 1.6.
2. After separate deployment and sandbox approval, start one checkout. Cancel, restore, then reopen the same checkout. Use sandbox logs to confirm only one session was created. Never share its URL. Complete one simulated payment and verify the return, PDF and subsequent Unlock or Restore without a second checkout.
3. Test an interrupted request and a temporary verification failure with mocks. Check that retries preserve the same binding and an uncertain result never opens another checkout. Test throttling locally. Do not generate a burst against the public site.
4. Before any commercial release, require a durable purchase ledger, signed payment event processing, cross-device recovery, shared limits, approved support and retention procedures, and an independent review of live-mode isolation. No live switch is included.
