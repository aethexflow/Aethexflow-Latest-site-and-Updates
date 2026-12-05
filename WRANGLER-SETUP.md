# AethexFlow 1.0.0 — existing Cloudflare Pages project

This is a safe Wrangler bootstrap, not a new Worker or a new database. The production project name and D1 UUID must come from your existing Cloudflare account. The script downloads the actual project configuration and keeps existing bindings and preview settings. Generated root wrangler.json is deliberately gitignored because downloaded plaintext variables can be private. Cloudflare's Wrangler configuration becomes the source of truth once used for deployment.

## Windows (PowerShell or CMD)
Install Node.js 22+ and Python 3.11+, open a clean main checkout, then:
```
npx --yes wrangler@4 login
npx --yes wrangler@4 pages project list
python scripts/configure-cloudflare.py --project YOUR_EXISTING_PAGES_PROJECT
```
Replace the project argument with the actual name shown by Wrangler. If AUDIT_DB is missing, rerun after moving aside any generated file, adding --database-id with the existing database UUID and optionally --database-name. Do not create a replacement database. Add --model with your selected available Workers AI identifier to configure that provider; otherwise retain existing provider settings.

Review generated wrangler.json locally. Do not paste or commit its contents if it contains private values. Preserve existing encrypted secrets. If AUDIT_RATE_SECRET is missing, generate a random secret of at least 32 characters and enter it using:
```
npx --yes wrangler@4 pages secret put AUDIT_RATE_SECRET --project-name YOUR_EXISTING_PAGES_PROJECT
```
Use the same command for AETHI_OPENROUTER_KEY only if using OpenRouter. Set AETHI_OPENROUTER_MODEL as a non-secret variable in the production config. Set AF_MONTHLY_PRICE_USD_CENTS and AF_MONTHLY_CHECKOUT_URL only after identifying the existing Lemon product. Enable AF_MONTHLY_CHECKOUT_ENABLED only after confirming checkout and fulfillment. Never commit actual secrets.

## Apply the additive SQL and deploy
Either use the bootstrap with --deploy on a clean main checkout before a local config exists (it downloads configuration, builds, applies the three additive SQL files and deploys), or use the already-reviewed local config and the following commands:
```
npm ci
npm run build
npx --yes wrangler@4 d1 execute AUDIT_DB --remote --file=d1/free-audit.sql
npx --yes wrangler@4 d1 execute AUDIT_DB --remote --file=d1/device-gateway.sql
npx --yes wrangler@4 d1 execute AUDIT_DB --remote --file=d1/membership.sql
npx --yes wrangler@4 pages deploy dist --project-name YOUR_EXISTING_PAGES_PROJECT --branch main
```
If generated config has env.production.d1_databases, add --env production to each D1 command. For the manual path set AETHEXFLOW_COMMIT_SHA to the current Git SHA before npm run build so version.json is stamped. If Git-integrated Pages should deploy automatically, preserve the existing dashboard connection and ensure the production branch is main, build command npm run build, output dist. A local generated config is not automatically uploaded by Git.

This script does not provision payments, create subscriptions, change DNS, create new cloud resources, or replace existing secrets. It has not been run against your account. Check /version.json and /api/membership after deployment. Keep standalone aethi-cloud/wrangler.example.toml separate.
