# TBC Brand Asset Manifest — TECHBOYCOPY / TBC VTU

Primary source: the owner's uploaded TBC lettermark (`Capture.PNG`, 341×251,
teal→navy gradient on light gray `#E5E9E8`). Every derivative below preserves
the artwork — scaling and letterboxing only, no cropping, recoloring or
redrawing. Transparent variants only remove the uniform light-gray background.

All PNG files were generated into the repo already **and** exported to
`download/tbc-brand-assets/` with identical relative paths. Because PNGs are
binary, they could not be pushed through the API tooling: upload the kit to
the repository at the exact paths below (drag-and-drop on github.com or a
local `git add` + commit on `rebuild/fullstack-platform`). Until then the
code references resolve locally but the binaries are pending on the remote.

## A. Files replaced / added (upload kit = ready-made, exact paths)

| Repo path | Purpose | Spec | Source |
| --- | --- | --- | --- |
| `assets/screens/tbc-logo.png` | In-app brand logo (replaces `AbbaKano Logo.png`, which is deleted) | 341×251 PNG | Original, verbatim pixels |
| `assets/images/tbc-app-icon.png` | Expo `icon` (Android/iOS/web) — replaces `icon.png` | 1024×1024 PNG, light-gray bg, letterboxed | Derived |
| `assets/images/tbc-splash.png` | Splash screen mark — replaces `splash-icon.png` | 800×~589 transparent PNG | Derived |
| `assets/images/tbc-favicon.png` | Expo web favicon — replaces `favicon.png` | 48×48 PNG | Derived |
| `assets/images/tbc-android-foreground.png` | Adaptive icon foreground — replaces `android-icon-foreground.png` | 1024×1024 transparent, logo inside 66% safe zone | Derived |
| `assets/images/tbc-android-background.png` | Adaptive icon background — replaces `android-icon-background.png` | 1024×1024 solid `#E5E9E8` | Derived |
| `assets/images/tbc-playstore-icon.png` | Play Console listing icon — replaces `playstore-icon-512.png` | 512×512 PNG | Derived |
| `assets/images/tbc-feature-graphic.png` | Play Store feature graphic — replaces `feature-graphic-1024x500.png` | 1024×500 PNG | Derived (logo + brand text) |
| `web/public/brand/techboycopy-logo.svg` | Web logo (landing/login cards) | SVG embedding the original PNG (lossless) | Pushed to GitHub already |
| `web/public/brand/favicon.svg` | Web favicon (metadata icons) | 64×64 SVG mark | Pushed to GitHub already |
| `web/public/brand/apple-touch-icon.png` | iOS Safari / PWA touch icon | 180×180 PNG | Derived |
| `web/app/opengraph-image.png` | Next.js file-convention OG image (auto-used by `/`) | 1200×630 PNG | Derived |
| `web/app/twitter-image.png` | Next.js file-convention Twitter card image | 1200×630 PNG | Derived |

Deleted legacy binaries: `assets/screens/AbbaKano Logo.png`,
`assets/images/{icon,splash-icon,favicon,android-icon-foreground,
android-icon-background,android-icon-monochrome,playstore-icon-512,
feature-graphic-1024x500}.png`.

## B. Images that can be derived from the primary logo (done)

Everything in table A is derived from the uploaded lettermark. No third-party
or stock substitute was used anywhere.

## C. Images that require separate artwork (owner to supply)

| Purpose | Recommended filename | Dimensions | Notes |
| --- | --- | --- | --- |
| Higher-resolution master logo | `techboycopy-logo@2x.png` | ≥682×502 (2×) | Current master is 341×251; a vector (SVG/AI/PDF) export is ideal |
| White/light logo variant for dark surfaces | `techboycopy-logo-white.svg` | — | Needed only if dark-brand headers are added |
| Horizontal lockup with wordmark | `techboycopy-lockup.svg` | — | Optional; current lettermark + text is used instead |
| Play Store promo video / screenshots | Play Console assets | per Play Console spec | Capture from the rebranded build |

## D. Third-party images intentionally kept (do NOT rebrand)

`assets/screens/{mtn,airtel,glo,9mobile,dstv-logo-vector,gotv,startimes,waec,neco,jamb}` and
`assets/images/{waec,neco,jamb}` logos identify external providers (telcos,
exam bodies). Expo template assets (`react-logo*`, `expo-badge*`, `tabIcons/`,
`logo-glow.png`, `assets/expo.icon/`) are not AbbaKano-branded and remain.

## E. Placement commands

```bash
# from the kit folder
cp -r download/tbc-brand-assets/* path/to/AbbaKano-Data-Sub/
git add assets web && git commit -m "feat(brand): add TBC VTU brand image assets"
git push origin rebuild/fullstack-platform
```
