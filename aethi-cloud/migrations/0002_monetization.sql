
-- Provider-independent entitlements and append-only usage reservations.
CREATE TABLE IF NOT EXISTS billing_subscriptions (
  provider TEXT NOT NULL, external_id TEXT NOT NULL, account_id TEXT NOT NULL,
  tier TEXT NOT NULL CHECK(tier IN ('pro','enterprise','free')),
  status TEXT NOT NULL, ends_at INTEGER, updated_at INTEGER NOT NULL,
  PRIMARY KEY(provider, external_id)
);
CREATE INDEX IF NOT EXISTS billing_sub_account ON billing_subscriptions(account_id);
CREATE TABLE IF NOT EXISTS billing_checkout_intents (
  id TEXT PRIMARY KEY, account_id TEXT NOT NULL, variant_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('pro','enterprise','pack')), created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS billing_credit_orders (
  provider TEXT NOT NULL, external_id TEXT NOT NULL, account_id TEXT NOT NULL,
  credits INTEGER NOT NULL CHECK(credits >= 0), updated_at INTEGER NOT NULL,
  PRIMARY KEY(provider, external_id)
);
CREATE INDEX IF NOT EXISTS billing_orders_account ON billing_credit_orders(account_id);
CREATE TABLE IF NOT EXISTS billing_usage (
  id TEXT PRIMARY KEY, account_id TEXT NOT NULL, tier TEXT NOT NULL,
  kind TEXT NOT NULL, cost INTEGER NOT NULL, monthly_cost INTEGER NOT NULL,
  pack_cost INTEGER NOT NULL, day TEXT NOT NULL, month TEXT NOT NULL,
  created_at INTEGER NOT NULL, refunded INTEGER NOT NULL DEFAULT 0,
  CHECK(cost = monthly_cost + pack_cost)
);
CREATE INDEX IF NOT EXISTS billing_usage_day ON billing_usage(account_id,day,refunded);
CREATE INDEX IF NOT EXISTS billing_usage_month ON billing_usage(account_id,month,refunded);
CREATE TABLE IF NOT EXISTS billing_api_daily (
  account_id TEXT NOT NULL, day TEXT NOT NULL, calls INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(account_id,day)
);
-- Highest active entitlement wins. Cancelled subscriptions retain paid access
-- through the provider's ends_at. Unpaid/expired/paused access is removed.
CREATE VIEW IF NOT EXISTS billing_active_tiers AS
SELECT account_id, CASE MAX(CASE tier WHEN 'enterprise' THEN 2 WHEN 'pro' THEN 1 ELSE 0 END)
  WHEN 2 THEN 'enterprise' WHEN 1 THEN 'pro' ELSE 'free' END AS tier
FROM billing_subscriptions
WHERE (status IN ('active','on_trial','past_due') OR
  (status = 'cancelled' AND ends_at > CAST(strftime('%s','now') AS INTEGER)*1000))
GROUP BY account_id;
