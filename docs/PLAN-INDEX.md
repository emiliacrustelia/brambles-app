# PLAN.md section index

Line numbers for `docs/PLAN.md` (doc revision 335, exported 2026-12-06; regenerated 2026-12-13 after the RULES_VERSION 2 edits to §2.6, §4.3, §4.4 and §4.7). Read a section with the Read tool using the line as the offset. If PLAN.md is ever replaced, regenerate this file with `grep -n '^#' docs/PLAN.md`.

| Line | Section |
| ---: | --- |
| 1 | Math Facts Game — Product & Technical Plan |
| 7 | 1. Summary and decisions log |
| 9 | 1.1 Summary |
| 26 | 1.2 Decisions log |
| 99 | 2. Game rules |
| 101 | 2.1 Rules common to all modes |
| 120 | 2.2 Mode 1 — Sprint |
| 128 | 2.3 Mode 2 — Countdown |
| 135 | 2.4 Mode 3 — Versus |
| 144 | 2.5 Pause, resume and interruptions |
| 153 | 2.6 End of game, records and config keys |
| 184 | 2.7 Play-loop state machine |
| 243 | 3. Problem generator and heat-map axes |
| 245 | 3.1 Facts and their axes |
| 275 | 3.2 Shuffle bag |
| 287 | 3.3 Display and speech |
| 293 | 3.4 Heat-map layout per operation |
| 300 | 4. Adaptive practice |
| 304 | 4.1 Evidence behind the design |
| 314 | 4.2 Struggle score per fact |
| 355 | 4.3 Selection algorithm |
| 411 | 4.4 Anti-frustration guardrails |
| 421 | 4.5 Practice focus (parent control) |
| 433 | 4.6 Modes and records |
| 439 | 4.7 Cold start |
| 458 | 4.8 Data model and engine |
| 480 | 4.9 Testing |
| 497 | 5. NPC model |
| 499 | 5.1 Parameters |
| 508 | 5.2 Per-problem process |
| 522 | 5.3 Distribution and calibration |
| 550 | 5.4 Scheduling inside the engine |
| 558 | 5.5 Monte Carlo acceptance test |
| 595 | 6. Architecture |
| 597 | 6.1 Layers |
| 629 | 6.2 Versions |
| 650 | 6.3 Project structure |
| 721 | 6.4 Engine: injected clock and seeded RNG |
| 739 | 6.5 State management: Zustand |
| 775 | 6.6 Navigation: expo-router |
| 783 | 6.7 Persistence: expo-sqlite + Drizzle |
| 793 | 6.8 Charts and heat maps: react-native-svg |
| 806 | 6.9 Animation: Reanimated 4 |
| 815 | 6.10 Haptics and sound |
| 822 | 6.11 AppState and timers |
| 841 | 6.12 Build, release and CI |
| 861 | 6.13 Error diagnostics (no network) |
| 940 | 7. Data model |
| 942 | 7.1 Tables |
| 1032 | 7.2 Keys and indexes |
| 1045 | 7.3 Key queries |
| 1148 | 7.4 Familiarity classification |
| 1172 | 7.5 Backup and export formats |
| 1208 | 8. Screens and navigation |
| 1210 | 8.1 Navigation map |
| 1249 | 8.2 Screen inventory |
| 1372 | 9. Theming system |
| 1374 | 9.1 Source of truth |
| 1394 | 9.2 The four themes at a glance |
| 1414 | 9.3 Variant components |
| 1454 | 9.4 Applying and persisting themes |
| 1465 | 9.5 Heat-map cell styles |
| 1475 | 9.6 Dark-theme considerations (Lantern Hour) |
| 1484 | 9.7 Contrast and accessibility checks |
| 1515 | 10. Accessibility and child-UX guidelines |
| 1517 | 10.1 Accessibility requirements |
| 1532 | 10.2 Child-UX guidelines |
| 1544 | 11. Privacy and store compliance |
| 1546 | 11.1 COPPA and why local-only keeps it simple |
| 1565 | 11.2 Apple Kids Category |
| 1579 | 11.3 Google Play Families |
| 1592 | 11.4 Privacy policy contents (hosted page plus in-app copy) |
| 1603 | 11.5 Engineering guards |
| 1612 | 11.6 Account and credential security |
| 1625 | 12. Power and battery |
| 1629 | 12.1 Estimated battery use |
| 1641 | 12.2 Where the power goes |
| 1657 | 12.3 Light vs dark theme |
| 1671 | 12.4 Recommendations |
| 1691 | 12.5 Measurement plan and targets |
| 1725 | 12.6 Assumptions and unverified items |
| 1735 | 12.7 Sources |
| 1746 | 13. Security and threat model |
| 1750 | 13.1 Risk rating and summary |
| 1754 | 13.2 Assets and trust boundaries |
| 1774 | 13.3 Threat table |
| 1793 | 13.4 Dependency findings |
| 1809 | 13.5 The 2025–2026 npm supply-chain context |
| 1815 | 13.6 Prioritised security actions |
| 1832 | 13.7 Plan gaps found, and how each is closed |
| 1847 | 13.8 Verification plan (once code exists) |
| 1859 | 13.9 Sources |
| 1879 | 14. Testing strategy |
| 1881 | 14.1 Layers |
| 1893 | 14.2 Engine unit tests |
| 1911 | 14.3 SQL, component and end-to-end tests |
| 1964 | 14.4 Playtesting with children |
| 1975 | 15. Milestones |
| 2034 | 16. Risks and open questions |
| 2036 | 16.1 Risks and mitigations |
| 2055 | 16.2 Open questions for the client |
| 2083 | Sources |
