# Brand Replacement Inventory — TECHBOYCOPY / TBC VTU

Complete record of the AbbaKano → TECHBOYCOPY/TBC white-label rebrand on
`rebuild/fullstack-platform`. Every occurrence was reviewed in context before
replacement (no blind global replace). Case-insensitive search covered
`abbakano`, `abba kano`, `abba_kano`, `ABBA KANO INVESTMENTS`, plus contact
and URL sweeps.

## 1. References found and replaced

| Area | Files | What was replaced |
| --- | --- | --- |
| Web metadata | `web/app/layout.tsx` | Title `AbbaKano — Instant Data…` → `TECHBOYCOPY \| TBC VTU`, description, favicon/apple-touch icon wiring |
| Landing page | `web/app/page.tsx` | Nav wordmark `AK`/`AbbaKano` → `TBC`/`TECHBOYCOPY`, hero copy, footer `© TECHBOYCOPY` |
| Auth pages | `web/app/(auth)/{login,register,forgot-password,reset-password}/page.tsx` | `AbbaKano` wordmarks → `TBC VTU`; alias emails → `BRAND.aliasEmailDomain` |
| Portal | `web/app/(portal)/agent/page.tsx`, `web/components/layout/portal-shell.tsx` | "AbbaKano agent" → "TBC agent"; shell wordmark → `TBC VTU` |
| Admin | `web/components/layout/admin-shell.tsx` | `AbbaKano Admin` → `TECHBOYCOPY Admin` |
| API/server | `web/app/api/v1/wallet/fund/route.ts`, `web/app/api/v1/auth/register/route.ts`, `web/server/payments/paystack.ts`, `web/server/config/env.ts`, `web/server/database/db.ts` | `customer@abbakano.com` fallback → brand alias domain; `[abbakano]` log prefix → `[tbc-vtu]`; `__abbakanoPool` → `__tbcVtuPool` |
| Migrations | `web/supabase/migrations/0001…0008` | Header comments `AbbaKano VTU Platform` → `TBC VTU Platform (TECHBOYCOPY)` |
| Web config | `web/package.json`, `web/.env.example`, `web/tailwind.config.ts` | Package name `abbakano-platform` → `tbc-vtu-platform`; env header; `brand` palette re-based to the TBC logo teal family (`#2f7484` / `#213e52`) |
| Mobile config | `app.json`, `package.json`, `.env.example`, `assets/screenAssets.ts` | App name `TBC VTU`, slug `tbc-vtu`, scheme `tbcvtu`, package `com.techboycopy.vtu`, iOS bundle `com.techboycopy.vtu`; logo asset → `tbc-logo.png`; new icon/splash/adaptive paths |
| Mobile UI | 19 files under `src/` (views, modals, contexts, lib, services) | Welcome/login/register/PIN/app-lock copy, receipts (`TBC VTU RECEIPT`), exam slips, checkout wallet label, referral share text, support page, profile labels, biometric prompts, storage keys `abbakano.*` → `tbcvtu.*`, Play Store links → `com.techboycopy.vtu` |
| Legal modal | `src/components/modals/LegalDocumentModal.tsx` | NDPR/Terms entity references → `TBC VTU`/`TECHBOYCOPY`; old privacy email + WhatsApp number → launch placeholders |
| Receipts | `src/services/receiptPdfService.ts` | `ABBA KANO INVESTMENTS` header → `TECHBOYCOPY`; wallet labels |
| Support contacts | `src/views/SupportView.tsx`, `AuthLoginView.tsx`, `AppHeader.tsx`, `DashboardView.tsx` | Real phone `+234 813 333 9850`, real email `abbakanocommunicationcenter@gmail.com`, real WhatsApp community invite — all removed; channels now render a neutral "published at launch" notice until configured in `src/constants/brand.ts` |
| Referral share | `src/views/ReferEarnView.tsx` | `https://abbakano.com/r/…` → `${BRAND.websiteUrl}/r/…` |
| Docs | `README.md`, `docs/MOBILE_BUILD.md`, `docs/SUPABASE_SETUP.md`, `docs/VERCEL_DEPLOYMENT.md` | Product naming, alias domain, deep-link scheme `tbcvtu://`, Supabase project name `tbc-vtu-production`, Vercel project `tbc-vtu-platform` |

## 2. References intentionally retained

| Location | Reference | Reason it must remain |
| --- | --- | --- |
| `docs/VERCEL_DEPLOYMENT.md` | GitHub repo `AdamTechboy/AbbaKano-Data-Sub` | The owner keeps deploying from the existing repository; the repo name is outside the product UI |
| `src/context/AppContext.tsx` | Legacy regex stripping `ABBA KANO INVESTMENTS …` prefixes from bank account names | Functional compatibility with legacy virtual-account naming from the previous provider; the TECHBOYCOPY/TBC prefixes are now also stripped. Remove only after no legacy accounts remain |
| Git history | Old commit messages/author emails | History is not rewritten (per project instruction) |

## 3. Removed business/personal data (not replaced with invented data)

- Support phone `+2348133339850`, email `abbakanocommunicationcenter@gmail.com`,
  WhatsApp community invite `chat.whatsapp.com/DEpJ8XD2yWy1lKyLEHj4Di`,
  privacy address `privacy@abbakanodatasub.com.ng`, share domain `abbakano.com`.
- `Kano State, Nigeria` business location line removed (no address provided yet).
- Demo identities: the rebuild seeds contain no fake users; example phone
  `08012345678` remains only as a format hint in placeholders/validation copy.
- Third-party provider names (MTN, Airtel, Glo, 9mobile, DStv, GOtv, Startimes,
  WAEC, NECO, KEDCO, Moniepoint/Sterling/Wema, Paystack) are untouched — they
  identify real external services.

## 4. New identifiers

| Item | Value |
| --- | --- |
| Web title | `TECHBOYCOPY \| TBC VTU` |
| Admin console | `TECHBOYCOPY Admin` |
| Agent portal | `TBC Agent` |
| Customer portal / app | `TBC VTU` |
| Expo slug | `tbc-vtu` |
| URL scheme | `tbcvtu` |
| Android package | `com.techboycopy.vtu` |
| iOS bundle | `com.techboycopy.vtu` |
| Web package | `tbc-vtu-platform` |
| Vercel project | `tbc-vtu-platform` |
| Supabase project (docs) | `tbc-vtu-production` |
| Alias email domain | `tbcvtu.com` (confirm registration before launch) |
| Brand palette (web) | teal `#2f7484`, navy `#213e52` (sampled from the owner's logo) |
