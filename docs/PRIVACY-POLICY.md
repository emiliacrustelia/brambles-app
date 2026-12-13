<!--
DRAFT v1, not yet published (PLAN §11.4; Google Play User Data and Families policies).
- Fill every [bracketed] placeholder: app name, publisher, effective date, contact email. The
  publisher name must match the developer name on the Play store listing, and the app name must
  match the listing. Never commit a real email address or personal name here; the hosted page is
  filled in at publication.
- The in-app copy is the `privacy` block in src/i18n/en.ts (screen: /parent/privacy). Keep the two
  in step; the in-app copy is shorter but says the same things.
- This text describes the app at Increment 4: CSV export, restore, reset, delete a child, delete
  everything, the 24-hour undo, the parent-sent diagnostics report, and Android backup with
  client-side encryption (A44). Not yet covered: iCloud backup and the App Store privacy label
  (first iOS build).
- Items marked "to confirm with counsel" must be checked by someone qualified before publishing
  (A46). This draft makes no claim of legal compliance.
- Data safety form (Google Play): the parent-sent diagnostics report is data the developer
  receives when a parent chooses to send it. Declare it (App info and performance: crash logs and
  diagnostics; optional; not collected automatically; not shared; encrypted in transit depends on
  the parent's mail app, so answer with counsel).
- Play also requires the policy to be reachable inside the app: /parent/privacy does this.
-->

# Privacy policy for [App name]

**Effective date:** [YYYY-MM-DD]

[App name] (the "app") is a math-facts practice game for children, published by **[Publisher name as shown on Google Play]** ("we"). This policy explains what the app stores, where it is stored, what we receive, and how a parent controls it.

**In short:** the app has no accounts, no ads, no analytics and no network access. Everything it records stays on your device. We receive nothing automatically. The only way anything reaches us is if a parent chooses to send us something, such as a diagnostics report or a support email (see "What we receive").

## What the app stores on your device

The app keeps the following in its private storage on the phone or tablet it is installed on.

- **Child profiles:** a nickname that a parent types (1 to 16 characters; it does not need to be a real name), a colour and symbol, theme choice, sound and vibration settings, and when the profile was created.
- **Game settings:** saved game setups, such as mode, time limit, chosen operations, practice focus and computer-opponent settings.
- **Game history:** for each game, the date and time, its settings, the score, the best score at that time, the computer opponent's result, how long it lasted and was paused, whether it was finished or stopped early, and technical details (the app version, the theme and a random number used to pick problems).
- **Answers:** for each problem, the problem shown, the answer typed, whether it was right, wrong, skipped or ran out of time, and timings (how long it took, when the first key was pressed, how many keys were pressed), and how the app chose that problem. The app uses these to show progress charts and fact maps and to choose practice problems.
- **App settings:** whether setup has been completed, the last child selected, and the state of the parental gate (for example a short lock after wrong answers).
- **A short-lived undo copy:** before a restore, a reset or a delete, the app keeps a copy of the data in its private storage for up to 24 hours so a parent can undo the change. The copy is deleted after 24 hours or when the next one replaces it, and it is never included in device backups. On iPhone and iPad the system may remove it sooner to free space; Undo is then no longer offered.
- **A diagnostics list:** a short list of the app's own technical problems (error codes with counts and times (to the minute), the app version and build identifiers, the platform and system version, a rough device class (phone or tablet and a memory range, no model name), the name of the screen (without any details) and up to 20 code locations from the app itself). It contains no nicknames, answers, scores or settings, and it stays on the device unless a parent sends a report (see below).

The app does not ask for or store real names, photos, audio, video, location, contacts, email addresses, phone numbers, advertising IDs or device identifiers.

## What we receive

**Nothing automatically.** The app cannot connect to the internet. It does not have Android's internet permission, which any app needs to send data, and our own code never tries to send data. It contains no analytics, advertising, crash-reporting, tracking or social-media software. We have no servers and no access to any data in the app.

We receive information only when a parent chooses to send it:

- **A diagnostics report.** In the parent area, **Diagnostics** can prepare a report of the app's technical problems and open the device's share sheet. The parent picks the mail app and the recipient; nothing is sent until the parent does it. The report contains the same technical list that the parent can view first in the app: the same fields as the list above. It contains no nicknames, answers, scores or settings. If a parent sends it to us, we use it only to find and fix problems. [Retention period: to be set with counsel.]
- **A support email.** If a parent emails us, including by attaching an export, we use what they send only to answer that request and then delete it. [Wording to confirm with counsel.]

The only device permission the app uses on Android is **vibration**, for gentle feedback, which a parent can turn off per child.

## Sharing

We do not share, sell or transfer any data. A parent can choose to export a copy of the app's data (see below). An export goes only where the parent sends it, using the device's own share sheet. We do not receive it unless the parent sends it to us.

## How a parent controls the data

The parent area is behind a parental gate: the adult types a number that is shown in words, and wrong tries cause a short wait. Exports, restore, reset and delete need a second, longer number check. The gate is designed to keep young children out; it is not a password.

- **View:** a child's progress, history and fact maps are shown in the app.
- **Export a backup (JSON):** **Data → Export backup (JSON)** creates a backup file of the child profiles, saved setups, games and answers, plus two app settings (whether setup was completed and the last child selected). It does not contain the parental-gate state.
- **Export results (CSV):** **Data → Export results (CSV)** creates a spreadsheet file with one row per answer, including the child's nickname. Nicknames that a spreadsheet could read as a formula are marked so they open as plain text.
- **Share sheet and temporary files:** the app writes an export to its temporary folder, opens the share sheet, and deletes the file when the sheet closes or if the export fails. The copy you save or send is outside the app: keep it somewhere you trust, because it is not encrypted.
- **Restore:** **Data → Restore from backup** replaces all data in the app with the contents of a backup file, after the app checks the file. A file you choose is read by the app on the device only.
- **Reset a child's progress:** removes that child's games and answers and keeps the profile and saved setups.
- **Delete a child:** removes the profile and everything stored for it.
- **Delete all data:** removes everything the app stored, including the diagnostics list, and returns the app to its first screen.
- **Undo:** after a restore, reset or delete, **Undo last change** is offered for up to 24 hours. After that the undo copy is deleted and the change cannot be reversed.
- **Uninstall:** uninstalling the app, or clearing its storage in the device settings, permanently deletes everything it stored on the device.

## Backups

**Android.** The app allows Android's backup and device-to-device transfer for its database only. Its backup rules include only the app database folder and require the backup to be encrypted on the device (client-side encryption) before it is uploaded; if the device cannot do that, Android does not make a cloud backup of the app. Undo copies, export files, the diagnostics list and caches are never included. The backup is held in the parent's own Google account; we cannot access it. Removing the app's backup is done in the device's Android backup settings.

**iOS.** [To be written at the first iOS build: the device's own iCloud or computer backup may include the app's data, under the parent's account; we cannot access it.] The undo copy is kept in a cache area that iOS does not back up.

## Security

The app's data is kept in its private storage, which other apps cannot read. It is protected by your device's own security, such as its screen lock and storage encryption. The parental gate keeps settings, exports, restore and deletion behind an adult step. Export files are removed from the app's temporary folder after sharing and again the next time the app starts.

## Children's privacy

The app is designed for children. It does not collect personal information from children, so it does not need verifiable parental consent under the US Children's Online Privacy Protection Act (COPPA). For the same reason we do not process children's personal data under the EU and UK GDPR, other than what a parent chooses to send us as described above. All data stays on the family's device, under the parent's control. [To confirm with counsel.]

## Retention

We retain nothing that the app does not send us. Data on the device stays until a parent deletes it, the undo copy expires, or the app is uninstalled. Anything a parent sends us (a diagnostics report or support email) is kept only as long as needed to answer or fix the problem. [Period to confirm with counsel.]

## Changes to this policy

If we change this policy, we will update the effective date above. If a change would let any data leave the device without a parent's choice, we will explain it in the app and in this policy before releasing that version.

## Contact

Questions about privacy: **[contact email]**.
