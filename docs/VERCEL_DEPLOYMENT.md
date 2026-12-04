# Vercel Deployment

The Next.js platform (website + REST API) deploys to **Vercel** from the `web/` directory.

> Note: this rebuild must use a **NEW project** (`tbc-vtu-platform`). Do **not** reuse the
> existing `tbc-data-sub` project, its URL or its configuration.

## 1. Create the project

1. Go to <https://vercel.com/dashboard> → **Add New… → Project**.
2. Import the GitHub repository **AdamTechboy/AbbaKano-Data-Sub**.
3. Under **Git**, set the production branch to `rebuild/fullstack-platform` (or leave `main`
   and merge the rebuild branch after verification — do NOT merge before the preview passes).
4. Configure the build:
   - **Framework Preset:** Next.js (auto-detected)
   - **Root Directory:** `web`
   - **Build Command:** `next build` (default)
   - **Install Command:** `npm install` (default)
5. Click **Deploy** — the first deployment will build even without secrets (the app reports
   `SETUP_REQUIRED` from `/api/v1/health` instead of crashing). Add the environment variables
   below before real use.

## 2. Environment variables

Project → Settings → Environment Variables (add to **Production**, **Preview** and
**Development** as appropriate):

| Variable | Scope | Value |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | all | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | all | publishable/anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | server | service-role key (SECRET) |
| `DATABASE_URL` | server | Supabase **transaction pooler** URI, port 6543, `?sslmode=require` |
| `DIRECT_URL` | server | direct URI, port 5432 (optional) |
| `PAYSTACK_SECRET_KEY` | server | `sk_…` (SECRET) |
| `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` | all | `pk_…` (optional, for inline checkout later) |
| `VTU_PROVIDER` | server | `sandbox` (default) until a real adapter is configured |
| `CRON_SECRET` | server | long random string |
| `NEXT_PUBLIC_APP_URL` | all | e.g. `https://tbc-vtu-platform.vercel.app` |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | all | official support email (optional until launch) |
| `NEXT_PUBLIC_SUPPORT_PHONE` | all | official support WhatsApp/phone digits (optional) |
| `ALLOWED_ORIGINS` | server | optional comma-separated origins |

Then **redeploy** so the new variables take effect.

## 3. Verify the preview

1. Open the deployment URL and check `/api/v1/health`:
   ```json
   { "success": true, "data": { "database": "connected", "configured": { "paystack": true, … } } }
   ```
2. Register a test account, fund with Paystack **test mode**, and run sandbox purchases.
3. Promote to production (custom domain) **only after** database + secrets + security checks pass.

## 4. Cron reconciliation

`web/vercel.json` registers a cron job calling `/api/v1/cron/reconcile` every 10 minutes with
the `CRON_SECRET` bearer token. Vercel Pro or above is required for crons on a fixed schedule;
on Hobby, call the endpoint externally (e.g. GitHub Actions or cron-job.org):

```
curl -H "Authorization: Bearer $CRON_SECRET" https://<your-domain>/api/v1/cron/reconcile
```

## 5. Paystack webhook

Paystack Dashboard → Settings → API Keys & Webhooks:

- **Webhook URL:** `https://<your-domain>/api/v1/webhooks/paystack`
- Signature verification is enforced (HMAC SHA-512 of the raw body).

## 6. Deployment checklist

- [ ] Root Directory is `web` (NOT the repo root — the root is the Expo app)
- [ ] Framework detected as Next.js
- [ ] All environment variables added and redeployed
- [ ] `/api/v1/health` shows `database: connected`
- [ ] Paystack webhook URL saved
- [ ] Cron configured (Vercel cron or external scheduler)
- [ ] Preview deployment tested end-to-end before promoting to production
