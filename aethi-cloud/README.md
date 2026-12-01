# Aethi cloud runner and monetization

The frontend offers an explicit authenticated cloud option alongside the existing account-free local workflow. The Worker must be deployed and routed before cloud billing or execution is available.

A user submits one supported command and only its input. In the static preview, CSV and JSON jobs run in a Web Worker on the user's tab. A video command opens Clip Launch Kit with format, length, and title prefilled. A photo command opens the existing Background Remover. These last two actions hand off work for review and use browser-local files.

## Shared backend on Cloudflare

One same-origin AethexFlow Worker routes /api/aethi/tasks, /api/aethi/billing and their subpaths to this Worker through an AETHI_TASKS service binding. Keep its existing authentication and route ownership. Do not place this Worker directly on the custom domain. The task Worker checks the forwarded session cookie through its AETHI_AUTH service binding at /api/account/session and reads the verified account ID from the response.

POST /api/aethi/tasks accepts { command, input }. This stores the row in a separate D1 database and queues only its random task ID. The shared Queue consumer claims rows atomically, runs the operation, and stores its result or error. GET /api/aethi/tasks/{id} always checks the caller's account in D1. The same worker pool can process jobs from many accounts. No per-account server is created. There is no remote desktop, arbitrary shell, or general local-file access.

The service requires a configured Workers deployment, D1 migration, and a queue named in wrangler.example.toml. Add the AETHI_TASKS binding to the existing edge Worker and forward the original request unchanged for these paths. Configure the account-session binding to a trusted identity backend that verifies a user's existing provider identity. The backend returns { user: { uid } } using a stable ID derived from the verified issuer and subject. Set AETHI_CONNECTED_SIGN_IN_PATH to the same-origin route that starts the existing provider flow and returns to /aethi/. Leave it unset when the connection is unavailable. A GET of /api/aethi/tasks exposes the account's own cloud task status list after authentication and enables the browser's explicit cloud option. No account is needed for local features. The preview does not provision these bindings. Cloud input is cleared when the job completes, fails, or expires. Results are readable for 24 hours. This implementation accepts up to 1 MB per cloud task, sized for D1 rows. Larger inputs can use browser processing. Actual throughput depends on Workers and Queue plan quotas and per-task work, so validate with a load test before promising concurrency.

## Diagnostics and public origins

The Worker logs structured failure categories and missing binding names, without logging user commands, input, account IDs or cookies. Unexpected request failures return a reference ID that matches the log. Enable Workers observability in the deployment configuration. Forward the original request unchanged whenever possible. If a trusted proxy changes the request URL origin, configure `AETHI_ALLOWED_ORIGINS` as a comma-separated list of exact HTTPS public origins. Do not use wildcard origins or trust arbitrary forwarded host headers. Authentication, D1 and queue bindings remain required for cloud tasks; none are required for the static frontend.

## Monetization deployment

Use the existing account-session service and same-origin edge routing. Forward both
`/api/aethi/tasks*` and `/api/aethi/billing*` unchanged, including the raw body and
X-Signature header for the public POST webhook. Do not require user authentication
at the edge for the webhook; the Worker validates HMAC itself.

1. Copy wrangler.example.toml to your real Worker config. Set D1 ID and auth service,
   and the existing sign-in path. Run `wrangler d1 migrations apply AETHI_DB --remote`.
2. Create both queues (`wrangler queues create aethexflow-aethi-tasks` and
   `wrangler queues create aethexflow-aethi-priority`); use existing queues if present.
   Deploy the Worker and route both API families through the same-origin service binding.
3. Configure monthly credit grants; defaults are Free 150, Pro 1500, Enterprise 10000.
   Tasks/day: 5, 50, no daily cap; authenticated task API calls/day: 100, 1000, no daily cap.
   All credits and usage windows use UTC calendar months/days. Purchased credits carry
   forward. Monthly credits are consumed first. A failed queue submission is refunded;
   execution failures count because cloud resources were used. 80% usage triggers a prompt.
   Enterprise uses a separate queue with dedicated concurrency, not a strict global ordering.
4. Billing starts disabled. Lemon Squeezy closed new signups November 16, 2026 and
   stops payments March 31, 2027. Only existing eligible stores should set
   BILLING_PROVIDER=lemon, before migration to another provider.
   Set LEMON_STORE_ID, LEMON_PRO_VARIANT_ID ($9/month), LEMON_ENTERPRISE_VARIANT_ID
   ($29/month), optionally LEMON_PACK_VARIANT_ID and LEMON_PACK_CREDITS. Use distinct
   variant IDs and single-quantity products. Set BILLING_PUBLIC_ORIGIN to your HTTPS origin.
   Store LEMON_API_KEY and LEMON_WEBHOOK_SECRET with `wrangler secret put`, never frontend.
   Set LEMON_TEST_MODE explicitly to match the store/credentials. Keep test and production
   databases separate.
5. Register `https://aethexflow.online/api/aethi/billing/webhook` for
   subscription_created, subscription_updated, subscription_cancelled,
   subscription_resumed, subscription_expired, subscription_paused,
   subscription_unpaused, subscription_plan_changed, order_created, order_refunded.
   Paid access comes from verified server-side webhook state, never the browser redirect.
   Existing subscriptions must be imported/linked before enabling billing; unlinked
   provider orders are ignored. Configure portal variant switching for the intended plans.
   Pack refunds revoke the entire pack, including partial refunds; previously consumed
   pack credits are offset against future packs. Keep pack variant/credit mappings stable.
6. Deploy the static site using the existing build process. /pricing/ shows checkout,
   account usage and portal. /aethi/ exposes authenticated cloud data tasks.

Only cloud simple data tasks are implemented. APK and complex automation cost policies
are defined but require trusted server executors before exposing them; custom models,
enterprise custom deployments and white-label sales are not implemented. Browser-local
features are not metered. Do not market these unimplemented features as available.
D1 is the authoritative quota/ledger store; no eventually-consistent KV counter is used.
Provider-specific integration is separated from entitlements to support migration.
No automated verification or live payment/deployment was performed for this change.
