# Supabase Setup

Follow these steps in order. Time required: about 15 minutes.

## 1. Create a NEW dedicated Supabase project

1. Go to <https://supabase.com/dashboard> → **New project**.
2. Name: `tbc-vtu-production` (or your choice). **Do not reuse any previous project** — the old project referenced in the codebase is deprecated.
3. **Region:** choose the region closest to Nigeria for lowest latency — **EU Central (Frankfurt)** is usually the best Supabase region for West Africa.
4. Set a strong database password and store it in your password manager (you will need it for the connection strings).

## 2. Collect the keys

Project → **Settings → API**:

| Value | Where | Used for |
| --- | --- | --- |
| **Project URL** | `https://<ref>.supabase.co` | `NEXT_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_URL` |
| **Publishable / anon key** | same page | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |
| **Service role key** | same page (keep secret!) | `SUPABASE_SERVICE_ROLE_KEY` (web backend only) |

Project → **Settings → Database → Connection string**:

- **Transaction pooler** (recommended for Vercel): the URI on port **6543** — this is `DATABASE_URL`.
  Append `?sslmode=require` if not present.
- **Direct connection** (port 5432) — useful for migrations/admin scripts: `DIRECT_URL`.

## 3. Apply the database migrations

**Option A — Supabase CLI (recommended):**

```bash
cd web
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push          # applies web/supabase/migrations/*.sql in order
```

**Option B — SQL editor:** open **SQL Editor** in the Supabase dashboard and run each file in
`web/supabase/migrations/` in numeric order (0001 → 0008).

## 4. Verify the tables were created

SQL Editor:

```sql
select table_name from information_schema.tables
 where table_schema = 'public'
 order by table_name;
```

You should see (among others): `profiles`, `wallets`, `wallet_transactions`, `ledger_accounts`,
`ledger_entries`, `vtu_transactions`, `payment_intents`, `payment_webhook_events`,
`withdrawal_requests`, `data_plans`, `products`, `networks`, `agent_levels`, `agent_profiles`,
`commission_rules`, `commission_entries`, `referrals`, `referral_rewards`, `referral_config`,
`pricing_rules`, `admin_roles`, `audit_logs`, `idempotency_records`, `pin_secrets`, `app_settings`.

Also confirm the wallet functions exist:

```sql
select proname from pg_proc where proname in ('wallet_debit', 'wallet_credit', 'post_ledger_entries', 'handle_new_user');
```

## 5. Configure authentication

Project → **Authentication → Providers**:

- **Email** — enabled (default). For production, set up a custom SMTP provider
  (Authentication → Emails) with your own domain so password-reset emails arrive.
- **Phone** — optional. Nigerian SMS requires a provider such as Twilio Verify
  (Authentication → Providers → Phone). The app works fully with email + the
  deterministic alias email scheme for phone-only signups (`<digits>@tbcvtu.com`).

Project → **Authentication → URL Configuration**:

- **Site URL:** your Vercel production URL (add it after step 6).
- **Redirect URLs:** add `https://<your-domain>/reset-password` and, for the mobile app,
  `tbcvtu://reset-password` (the app scheme from `app.json`).

## 6. Configure the environment variables

**Vercel** (web project → Settings → Environment Variables):

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key (server-only) |
| `DATABASE_URL` | Transaction pooler URI (port 6543) |
| `DIRECT_URL` | Direct URI (port 5432, optional) |
| `PAYSTACK_SECRET_KEY` | From your Paystack dashboard |
| `CRON_SECRET` | Any long random string |
| `NEXT_PUBLIC_APP_URL` | Your deployment URL |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | Official support email (optional until launch) |
| `NEXT_PUBLIC_SUPPORT_PHONE` | Official support WhatsApp/phone digits (optional) |

**EAS / mobile** (see docs/MOBILE_BUILD.md):

| Variable | Value |
| --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | Project URL |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key |
| `EXPO_PUBLIC_API_URL` | The Vercel deployment URL |
| `EXPO_PUBLIC_SITE_URL` | Public site used for referral share links |

## 7. Promote the first administrator

Register yourself through the website, then run in the SQL editor:

```sql
insert into admin_roles (user_id, role, is_active)
select id, 'super_admin', true
  from auth.users
 where email = 'you@example.com'
on conflict (user_id) do update set role = 'super_admin', is_active = true;
```

Sign in at `/admin/login` afterwards.

## 8. Security checklist

- RLS is enabled by the migrations on all user-data tables — verify with:
  ```sql
  select relname, relrowsecurity from pg_class
   where relnamespace = 'public'::regnamespace and relrowsecurity;
  ```
- Never expose the service-role key to browser or mobile code.
- Keep `.env` files out of Git (already ignored).

## 9. Connect the apps

- **Web:** nothing else — the Next.js server reads the env vars at runtime.
- **Mobile:** rebuild the app with the `EXPO_PUBLIC_*` values (docs/MOBILE_BUILD.md).
