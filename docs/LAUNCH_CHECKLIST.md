# TBC VTU Launch Checklist — information required from the owner

The rebrand uses no invented business data. The items below are the exact
inputs still needed before a public launch, and where each one plugs in.

## 1. Business identity (blockers for payments/legal surfaces)

- [ ] **Registered business / account-holder name** for bank-facing surfaces
  (virtual-account naming, receipts). Placeholder in use:
  `TECHBOYCOPY- ` — `src/context/AppContext.tsx` (`PREFIX`) and the
  platform receipt templates. Final value must match the Paystack business.
- [ ] **Support email** — `src/constants/brand.ts` → `BRAND.supportEmail`
  and/or env `NEXT_PUBLIC_SUPPORT_EMAIL` (web). Legal modal currently shows
  "to be published at launch".
- [ ] **Support phone / WhatsApp number** — `BRAND.supportPhoneDigits`
  (international digits, no `+`). Unlocks WhatsApp/call/email support
  channels, login-page support link and dashboard support shortcut.
- [ ] **WhatsApp reseller community invite URL** — `BRAND.whatsappCommunityUrl`.
- [ ] **Official business address** (if it should appear on receipts/legal copy).
- [ ] **NDPR-compliant privacy contact** — replaces the launch placeholder in
  `src/components/modals/LegalDocumentModal.tsx`; legal text review recommended.

## 2. Domains & identifiers

- [ ] **`tbcvtu.com`** — confirm/claim the domain used for deterministic
  alias emails (`<digits>@tbcvtu.com`, see `BRAND.aliasEmailDomain` in
  `web/lib/brand.ts` and `src/constants/brand.ts`; values must stay equal).
- [ ] **Public site URL** — deploy `web/` and set `EXPO_PUBLIC_SITE_URL`
  (referral share links) + `NEXT_PUBLIC_APP_URL` (Paystack callbacks) to the
  final domain.
- [ ] **Vercel project `tbc-vtu-platform`** — create in the Vercel dashboard
  (Root Directory `web/`, branch `rebuild/fullstack-platform` for previews).
  Do not touch the existing `tbc-data-sub` project. See
  `docs/VERCEL_DEPLOYMENT.md`.
- [ ] **Supabase project `tbc-vtu-production`** — new dedicated project; run
  migrations 0001–0008 (see `docs/SUPABASE_SETUP.md`).

## 3. Store & build identity

- [ ] **EAS project link** — `eas init` (the old `projectId` was removed from
  `app.json` on purpose so the new identifiers get a fresh EAS project).
- [ ] **Play Console app** — new package `com.techboycopy.vtu` (availability
  of the identifier must be checked when creating the app; not pre-verified).
- [ ] **Apple Developer** — bundle `com.techboycopy.vtu`.
- [ ] **App icons** — upload the generated kit (`docs/BRAND_ASSET_MANIFEST.md`)
  before building; builds will fail until the `tbc-*.png` binaries exist.

## 4. Providers & keys (already documented, no code change needed)

- [ ] Paystack live keys + business name review (`docs/PAYSTACK_SETUP.md`).
- [ ] VTU aggregator contract → implement adapter under `web/server/providers/`
  (`docs/VTU_PROVIDER_SETUP.md`; sandbox simulator is the default).
- [ ] Cron secrets, allowed origins, CRON_SECRET rotation on Vercel.

## 5. Pre-launch QA

- [ ] Run `npm run typecheck && npm run lint && npm test && npm run build` in `web/`.
- [ ] `npx tsc --noEmit` + `npm run lint` at repo root (mobile).
- [ ] Register/login a phone-only user end-to-end (alias email path).
- [ ] Verify sandbox VTU purchase → pending → success/refund flows and the
  once-only refund rule.
- [ ] Confirm receipts, referral share text and legal pages show only
  TECHBOYCOPY/TBC branding.
