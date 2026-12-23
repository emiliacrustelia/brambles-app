# Dependency policy (A36, PLAN §6.12, §13.5–§13.6; threat assessment §4.5, §6.1)

## Standing rules

- `.npmrc` (created on day 1, before the first install) stays exactly:

  ```ini
  ignore-scripts=true
  min-release-age=7
  allow-git=none
  save-exact=true
  engine-strict=true
  ```

  `min-release-age` needs npm 11.10 or later. Check with `npm --version` and `npm config get min-release-age` (expect `7`).
- `npm ci` everywhere (dev machines, CI, EAS). Restoring dependencies never uses `npm install`.
- Native packages are added with `npx expo install`, so versions match SDK 58. Everything is pinned exactly; the lockfile is committed.
- Only named packages are rebuilt: `npm rebuild better-sqlite3`, in the CI test job only. Never run a bare `npm rebuild`.
- A new direct dependency needs the human's approval and an entry in the direct-dependency allowlist (`scripts/allowlists/`). A new native module also needs an entry in the native-module allowlist and human review.
- Before approving a package: `npm view <pkg> time maintainers repository scripts`, check it has no install scripts (or justify a named rebuild), look at its size and dependency count, and confirm it sends no data.
- Renovate or Dependabot keeps the same 7-day cooldown (`minimumReleaseAge` or `cooldown`), groups Expo SDK packages, also updates `github-actions`, and upgrades only between increments.
- If a compromised version was ever installed on a machine, treat that machine as compromised and rotate every credential from a clean one (§11.6).

## Transitive overrides (`overrides` in `package.json`)

These force a version of a package we don't depend on directly. The 7-day cooldown still applies. Remove an entry once the parent package asks for a fixed version itself.

| Override | Reached through | Added | Why | Remove when |
| --- | --- | --- | --- | --- |
| `css-select` 7.0.0 | `react-native-svg` (asks for `^5.1.0`) | 2026-12-23 | Brings in `domutils` 4.1.2 and `css-what` 8.1.0, which fix GHSA-42h4-gpjh-8xhf and GHSA-67qx-9g9r-35qr (high) and several moderate advisories. A major version ahead of what the parent asks for, but only `react-native-svg/css` uses it and the app never imports that entry. If that changes, test it first | `react-native-svg` accepts `css-select` 7 or a patched `domutils` 3.x |

## Urgent-patch override (the only exception to the 7-day cooldown)

Use it only when a package from the Expo, React Native or Software Mansion organisations (or another already-approved dependency) published a patch younger than 7 days that fixes either a published security advisory that affects this app, or a crash or build failure the project is actually hitting. Never for features or convenience.

1. **Approval.** The client (or their named delegate) approves in writing in the pull request. Claude asks before every install command.
2. **Branch.** `deps/urgent-<package>-<version>`; PR labels `urgent-dependency` and `human-reviewed`.
3. **Record** a row in the table below: package, exact version, publish time (`npm view <pkg>@<version> time --json`), reason with a link (advisory, changelog or issue), approver.
4. **Check the release** before installing:
   - the publisher is the expected organisation (`npm view <pkg>@<version> _npmUser maintainers`);
   - no install scripts (`npm view <pkg>@<version> scripts`), or the package is already on the named-rebuild list;
   - read the diff against the version you have (`npm diff --diff=<pkg>@<current> --diff=<pkg>@<version>`) for new network, shell, `eval` or obfuscated code;
   - Socket shows no new alert for that version.
5. **Install that one package with the cooldown lifted for that single command**, never by editing `.npmrc`:

   ```bash
   npm install --min-release-age=0 <pkg>@<exact-version>
   # Expo-managed native module:
   npm_config_min_release_age=0 npx expo install <pkg>@<exact-version>
   ```

   npm accepts any config key as a `--key=value` flag or an `npm_config_<key>` environment variable; confirm the key name on your npm version with `npm help config`. Afterwards `npm config get min-release-age` must still print `7`.
6. **Verify scope.** `git diff package-lock.json` changes only that package and the transitive bumps it requires. Run `npm audit signatures`, the full CI, and the permission allowlist on a fresh build.
7. **Follow up after 7 days.** Re-check advisories for the version and close the row.

| Date | Package | Version | Published | Reason (link) | Approved by | Closed |
| --- | --- | --- | --- | --- | --- | --- |
