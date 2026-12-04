# Mobile Build Guide (Android & iOS)

The mobile app is the existing Expo Router application at the repository root. It now talks to
the platform REST API (`web/app/api/v1/…`) with the Supabase session token.

## Environment variables

`EXPO_PUBLIC_*` values are compiled into the binary — use only public values:

| Variable | Purpose |
| --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | publishable/anon key |
| `EXPO_PUBLIC_API_URL` | the Vercel deployment of `web/` (e.g. `https://tbc-vtu-platform.vercel.app`) |
| `EXPO_PUBLIC_SITE_URL` | public site used for referral share links (same deployment) |

**Local development** — create `.env.local` in the repository root:

```env
EXPO_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
EXPO_PUBLIC_API_URL=http://localhost:3000
```

Android emulators reach the host machine at `http://10.0.2.2:3000` — set that as
`EXPO_PUBLIC_API_URL` when testing on an emulator against a locally running Next.js server.

**EAS builds** — never hardcode the values in `eas.json` (they were removed). Provide them as
EAS secrets:

```bash
eas secret:create --name EXPO_PUBLIC_SUPABASE_URL --value "https://<ref>.supabase.co"
eas secret:create --name EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY --value "<key>"
eas secret:create --name EXPO_PUBLIC_API_URL --value "https://tbc-vtu-platform.vercel.app"
```

## Verification commands

```bash
npm install                 # install dependencies
npx tsc --noEmit            # TypeScript check
npm run lint                # expo lint
npm start                   # Metro / Expo dev server
npm run android             # run on Android
npm run ios                 # run on iOS (macOS required)
```

## Native builds

Biometric login and SecureStore require a development build (Expo Go does not include all
native modules):

```bash
npx expo prebuild
npx expo run:android          # or: npx expo run:ios
```

Production artefacts:

```bash
eas build -p android --profile production   # app bundle for Google Play
eas build -p ios --profile production       # IPA for App Store / TestFlight
```

## App identity (TBC VTU)

`app.json` now uses the TBC identity: name **TBC VTU**, slug `tbc-vtu`, scheme `tbcvtu`,
Android package / iOS bundle **com.techboycopy.vtu**. The old EAS `projectId` was removed on
purpose — run `eas init` once before the first build so the new identifiers get a fresh EAS
project. Brand binaries (`assets/images/tbc-*.png`, `assets/screens/tbc-logo.png`) ship from
the kit described in docs/BRAND_ASSET_MANIFEST.md.

## Authentication flows

- **Email or phone login** — Supabase Auth. Phone-only accounts use the deterministic alias
  email `<digits>@tbcvtu.com`; the login screen falls back to it automatically.
- **Password reset** — `supabase.auth.resetPasswordForEmail` with the app link
  `tbcvtu://reset-password` (configure it in Supabase → Auth → URL Configuration).
- **Biometrics** — device unlock + transaction authorization via `expo-local-authentication`
  and SecureStore.

## Data layer notes

- Purchases go through `POST /api/v1/services/{airtime|data|electricity|cable|education}` with
  an `Idempotency-Key` header — network retries cannot double-charge.
- Wallet/transaction data comes from `GET /api/v1/wallet/overview`. **Pending transactions are
  displayed as pending** — the previous client-side behaviour that marked old pending data
  purchases successful after one minute has been removed.
- Virtual account funding shows an honest empty state until a provider is configured.
