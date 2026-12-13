<!--
DRAFT, not yet published (PLAN §11.4; Google Play User Data and Families policies).
- Fill every [bracketed] placeholder. The publisher name must match the developer name on the Play
  store listing, and the app name must match the listing.
- This text describes v0.2. Update it, and the effective date, before releasing any version that
  changes what it says:
  - Increment 3 (i3-04): the parent-sent diagnostics report, which is data the developer receives.
    Add it to "What the developer receives", and declare it on the Play Data safety form.
  - Increment 4 (i4-01, i4-02): CSV export, restore, reset a child, delete a child, delete
    everything, the 24-hour undo, and Android backup with client-side encryption (A44).
  - First iOS build: iCloud backup and the App Store privacy label.
- Play also requires the policy to be reachable inside the app: the in-app copy at /parent/privacy
  (planned for i4-02) must exist before the closed test, or the parent area must link to the URL.
- Have the COPPA and GDPR wording checked by someone qualified before publishing.
-->

# Privacy policy for [App name]

**Effective date:** [YYYY-MM-DD]

[App name] (the "app") is a math-facts practice game for children, published by **[Publisher name as shown on Google Play]** ("we"). This policy explains what the app stores, where it is stored, and how a parent controls it.

**In short:** the app has no accounts, no ads, no analytics and no network access. Everything it records stays on your device. We do not collect, receive, sell or share any information about you or your child.

## What the app stores on your device

The app keeps the following in its private storage on the phone or tablet it is installed on.

- **Child profiles:** a nickname that a parent types (1 to 16 characters; it does not need to be a real name), a colour and symbol, theme choice, sound and vibration settings, and when the profile was created.
- **Game settings:** saved game setups, such as mode, time limit, chosen operations, practice focus and computer-opponent settings.
- **Game history:** for each game, the date and time, its settings, the score, the best score at that time, the computer opponent's result, how long it lasted and was paused, whether it was finished or stopped early, and technical details (the app version, the theme and a random number used to pick problems).
- **Answers:** for each problem, the problem shown, the answer typed, whether it was right, wrong, skipped or ran out of time, and timings (how long it took, when the first key was pressed, how many keys were pressed), and how the app chose that problem. The app uses these to show progress charts and fact maps and to choose practice problems.
- **App settings:** whether setup has been completed, the last child selected, and the state of the parental gate (for example a short lock after wrong answers).

The app does not ask for or store real names, photos, audio, video, location, contacts, email addresses, phone numbers, advertising IDs or device identifiers.

## What we collect

**Nothing.** The app cannot connect to the internet. It does not have Android's internet permission, which any app needs to send data, and our own code never tries to send data. It contains no analytics, advertising, crash-reporting, tracking or social-media software. We have no servers and no access to any data in the app.

The only device permission the app uses on Android is **vibration**, for gentle feedback, which a parent can turn off per child.

## Sharing

We do not share, sell or transfer any data, because we never receive any.

A parent can choose to export a copy of the app's data (see below). The export goes only where the parent sends it, using the device's own share sheet. We do not receive it.

## How a parent controls the data

The parent area is behind a parental gate: the adult types a number that is shown in words, and wrong tries cause a short wait. It is designed to keep young children out; it is not a password.

- **View:** a child's progress, history and fact maps are shown in the app.
- **Export:** in the parent area, **Data → Export backup (JSON)** creates a backup file and opens the device's share sheet, after a second, longer number check. The file contains the child profiles, saved setups, games and answers described above, plus two app settings (whether setup was completed and the last child selected). It does not contain the parental-gate state. The app writes the file to its temporary folder and deletes it when the share sheet closes, or if the export fails. The copy you save or send is outside the app: keep it somewhere you trust, because it is not encrypted.
- **Delete:** uninstalling the app, or clearing its storage in the device settings, permanently deletes everything it stored.

## Backups

On Android, the app asks the system **not** to include its data in Google's cloud backups. If you move to a new phone using Android's own phone-to-phone transfer, Android may still copy the app's data to the new phone.

## Security

The app's data is kept in its private storage, which other apps cannot read. It is protected by your device's own security, such as its screen lock and storage encryption. The parental gate keeps settings and data export behind an adult step. Export files are removed from the app's temporary folder after sharing and again the next time the app starts.

## Children's privacy

The app is designed for children. It does not collect personal information from children, so it does not need verifiable parental consent under the US Children's Online Privacy Protection Act (COPPA). For the same reason we do not process children's personal data under the EU and UK GDPR. All data stays on the family's device, under the parent's control.

## Retention

We retain nothing. Data on the device stays until a parent deletes it or uninstalls the app.

## Changes to this policy

If we change this policy, we will update the effective date above. If a change would let any data leave the device, we will explain it in the app and in this policy before releasing that version.

## Contact

Questions about privacy: **[contact email]**.
