# ApplyScore 2.0 | Local review

Base commit 646ffb64af890c5ac476e5cbd35bcee6d5ba5b30 on phase19-launch-preview. Use START-HERE.md for a clean installation. The current candidate is sandbox only. No account, configuration, webhook destination or production changes are included.

## Findings and changes

| Priority | Location | Finding and repair |
| --- | --- | --- |
| High | lib/access.js, lib/store.js | A fresh paid response could override a recorded block or contradictory webhook history. Verification and report delivery now require a payment intent ID and, with D1, a matching order without a block or adverse notice. A failed lookup pauses access. |
| Medium | lib/mail.js, functions/api/webhook.js | The optional sandbox receipt adapter checked only the order block. It now consults the same history before delivery. Keep the adapter disabled. |
| Medium | lib/report.js, validReport | An internally inconsistent score could be accepted with a matching report digest. Recompute weighted points and reject duplicate terms or a mismatched percentage. This checks consistency only. The server cannot independently validate a resume it never sees. |
| Low | lib/report.js, render | The old footer showed 1.4 and the sample suggested checking required gaps when none were detected. The footer and guidance now follow the candidate and analysis. |
| Enhancement | lib/report.js, public/index.html | A new worksheet asks about up to three missing terms in required, preferred and other order. Full matches get evidence checks. A matched skill can shape a draft. Brackets indicate facts the applicant supplies. No additional personal information is requested. |

## Evidence and limits

The 126 original tests passed before changes. The candidate has 136 passing tests with simulated payments and 27 local route checks. See TEST-RESULTS.txt. Tests cover signed fictional events arriving before order verification, missing or conflicting intent IDs, stale paid responses, unrelated notices, database errors, report scoring and writing prompts. The sample scored 57% across four of seven terms. Review of the rendered three pages confirmed the table, checklist and worksheet. This update was tested locally on Node 24. Windows, phones, actual webhook delivery and deployed checkout still need candidate testing.

## Before any promotion

1. Use an isolated preview with both existing D1 migrations, DB bound, REQUIRE_DB=true and CHECKOUT_MODE=sandbox. No new migration is needed. Without D1, historical holds cannot be checked. Missing webhooks and concurrent changes can also leave gaps. Keep testing with fictional examples.
2. A refund, past block, changed payment intent or dispute notice, including a closed dispute, requires reconciliation. The database stores no dispute outcome. There is no automatic release, even for a won dispute. Before real sales, implement an audited outcome and release process. Do not erase history or ask customers to pay twice.
3. Check successful return, cancellation, recovery, PDF download, mobile imports and the review message on an approved preview. Verify webhook delivery separately. Never put credentials in Git. Keep live keys disabled.
4. Keep the prior preview ZIP. To undo local changes use the untouched copy. If testing in Git, use README.md only on the matching base. Production release and real billing require a separate decision.
