# ApplyScore 1.4 | Sandbox operations

## Before a preview

- Confirm the Git base is a650c3b913a63c232ec7b2acf3acb8595be26c11. Keep it as the rollback point. Do not put this ZIP in a nested folder. Use a dedicated preview origin and sandbox variables as documented in README.md.
- Run npm test. The new tests cover weighted points, template drafting, missing facts, protected report content and clearing writing inputs. The browser smoke test requires a trusted, installed browser. Verify 320, 375, 768 and 1280 pixel widths, keyboard navigation, focus visibility, screen reader feedback, file import, text download, cancel, automatic restore and PDF export before public rollout.
- Verify downloaded text opens as UTF-8. Try a fictional example. Confirm edits reset stale analysis and do not enter checkout or receipt data. Never use customer resumes in a bug report.

## Support and refund procedure

1. Collect only the time zone, timestamp, action and short error. Do not request resume files, card data, session URLs, keys or full logs. This sandbox has no staffed customer channel. No contact address has been invented.
2. For a missing PDF, check the active version and site origin. Ask whether the original tab remains open or the browser receipt was saved. Restore the identical analysis. Do not suggest another payment while verification is pending.
3. Authorized staff can use Stripe sandbox logs to confirm the matching request and payment status. Check for duplicate sessions and differentiate successful session creation from a paid charge. Do not disclose receipt data or grant access on a screenshot alone.
4. Test transactions move no money. For any report of a real charge, escalate privately to the verified account owner for investigation before any action. Never issue a refund without separate authorization and independent transaction verification. This app does not issue refunds.
5. Stripe-reported partial refunds, full refunds and disputes block subsequent PDF generation. Preserve prior downloads. Verify with mocked cases. Record a minimal outcome and delete unneeded support data.

## Release limits

Keep live payments off. Before a commercial launch assign a support owner, publish a real contact and reviewed terms, define refund eligibility and data retention, add account-based recovery and rate limits, and review the origin and encrypted bindings. Review access controls and monitoring before changing Stripe mode. The static headers restrict embedding, objects, base URLs and form submissions. They do not isolate external PDF and DOCX scripts. Vendor and audit those scripts before handling sensitive documents. Browser receipts remain accessible to scripts on the same origin. Neither the writing prompts nor the keyword score have been validated against hiring outcomes.

## Rollback

If the preview fails, leave production at 1.3. If an approved deployment later fails, restore the known-good 1.3 Pages build and reconcile Git main before another automatic deployment. Check that the footer, sandbox badge, verification and PDF download agree with the active release. Do not delete purchase data or rotate keys as a routine rollback step.
