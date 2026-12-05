# AethexFlow integrated subscription workspace
The existing public site and Aethi gateway are preserved. /membership/ adds a browser chat, local media previews and optional 24-hour D1 script sync. AethexFlow is the Brain; Aethi is the executor. No separate account, payment processor, AI key or model download is required from customers for hosted features, subject to provider setup.

1. Apply d1/membership.sql to the existing AUDIT_DB, then set AF_MEMBERSHIP_ENABLED=true in Pages. Keep existing AI and device gateway configuration.
2. Issue subscriptions manually after payment is independently confirmed. Use a cryptographically random 32-byte base64url code (43 characters). Store only its SHA-256 hex digest in af_memberships. Set tier, daily_ai_limit and expires_at (Unix milliseconds). Example provisioning helper: run node scripts/issue-membership.mjs creator 50 30 locally; it prints a private code and SQL. The values are operator inputs, not advertised prices or fixed plan limits. Do not commit output.
3. Apply the generated SQL in the D1 console; give the code privately to the customer. The access cookie is HttpOnly, Secure, SameSite=Strict. Revocation: UPDATE af_memberships SET revoked=1 WHERE id='<membership id>'; renewal: update expires_at and configured allowance.
4. The existing global AI quota remains in force; increase it only after reviewing provider capacity and cost. Paid tier access is not unlimited and does not bypass provider quotas. Existing free users retain their IP-based quota.
5. Run the retention DELETE in d1/membership.sql periodically using a scheduled Worker or the D1 console. The endpoint excludes scripts older than 24 hours even if physical cleanup has not run. Customers can delete saved scripts immediately.
6. Checkout, payment webhooks, automatic renewals, Aethi portable browser execution and automated full video rendering are NOT included in this change. No pricing is invented. Existing local editor and device gateway remain linked.

Rollback: revert this commit, disable AF_MEMBERSHIP_ENABLED, keep additive tables until operator chooses to remove them. No existing D1 tables are modified.
