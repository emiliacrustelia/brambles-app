---
paths:
  - "app.config.ts"
  - "eas.json"
  - "package.json"
  - ".npmrc"
  - "modules/**"
  - "plugins/**"
  - "scripts/**"
  - ".github/**"
---

# Native, build and supply-chain rules (PLAN §6.12, §11.5, §11.6, §13.6; A36–A38, A44)

- The permission allowlist is the contract with the stores: Android `VIBRATE` + `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` only (`INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE` only when `EAS_BUILD_PROFILE === 'development'`), `AD_ID` always blocked; iOS without `NS*UsageDescription`, `UIBackgroundModes`, `CADisableMinimumFrameDuration`, `NSAllowsArbitraryLoads` or file-sharing keys. `npm run check:permissions` must pass after every native change.
- No `updates` or `runtimeVersion` key, no `expo-updates` (A17). `addGeneratedScheme` only in development.
- New dependencies: human approval, `npx expo install` for native packages, exact pin, allowlist entry in `scripts/allowlists/`. Never edit `.npmrc` to weaken it; the urgent-patch override is in `docs/DEPENDENCY-POLICY.md`.
- GitHub Actions: pinned to commit SHAs, `permissions: contents: read`, no `pull_request_target`, EAS builds only from protected tags or manual dispatch.
- No secrets in the repo, `eas.json` or `app.config.ts`; EAS secret variables and a GitHub environment secret for the Expo robot token (A37).
- Native modules and config plugins need human review (PR label `human-reviewed`).
