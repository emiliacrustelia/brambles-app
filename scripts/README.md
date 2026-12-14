# scripts

CI checks, each tested with Node's test runner (`npm run test:scripts`):

| Script | Checks |
| --- | --- |
| `check-permissions.mjs` | Android permissions, exported components, cleartext; iOS Info.plist keys and entitlements (A38). Run after `npx expo prebuild --clean --no-install` with `--profile`, or on a built APK with `--profile <p> --apk <file>` (reads the merged manifest with the Android SDK's `aapt2`; catches permissions that library manifests add at Gradle merge time). |
| `check-deps.mjs` | Direct-dependency and native-module allowlists (`allowlists/`), banned SDKs, known-bad transitive packages (A36). |
| `check-lockfile.mjs` | Registry URLs and sha512 integrity for every lockfile entry. |
| `check-contracts.mjs` | Contract files change only with a `docs/CONTRACTS.md` changelog row. |
| `check-engine-tests.mjs` | Every engine module with runtime code has a sibling test. |
| `check-human-review.mjs` | PRs touching timers, state, platform or native code carry the `human-reviewed` label. |
| `osv-gate.mjs` | Fails on High or Critical osv-scanner findings in runtime dependencies. |
| `gen-migrations.mjs` | Bundles drizzle-kit SQL into `src/db/migrations/migrations.ts` (`--check` in CI). |
| `eslint-rules.test.mjs` | The ESLint bans fire where they apply, and only there. |
| `verify-release.mjs` | Release gate on built artifacts (i4-05, A44): `npm run verify:release -- --artifact <apk\|ipa\|.app> --profile production` checks permissions, manifest, plist and entitlements (via check-permissions), Hermes bundle without dev markers, no dev-client, `expo-updates` or analytics, ads and crash SDK strings (`allowlists/sdk-denylist.json`), and provenance. `npm run check:autolinking` compares the autolinking list with `allowlists/native-modules.json`. Fixture tests in `verify-release.test.mjs` run in `test:scripts`. |
| `check-e2e-flag.mjs` | `EXPO_PUBLIC_E2E` is set only by the `e2e` EAS profile and read only by allowlisted files, never the engine (i4-03). |
