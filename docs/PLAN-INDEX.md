# PLAN.md section index

Line numbers for `docs/PLAN.md` as delivered (doc revision 335, exported 2026-12-06). Read a section with the Read tool using the line as the offset. If PLAN.md is ever replaced, regenerate this file with `grep -n '^#' docs/PLAN.md`.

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
| 409 | 4.4 Anti-frustration guardrails |
| 419 | 4.5 Practice focus (parent control) |
| 431 | 4.6 Modes and records |
| 437 | 4.7 Cold start |
| 456 | 4.8 Data model and engine |
| 478 | 4.9 Testing |
| 495 | 5. NPC model |
| 497 | 5.1 Parameters |
| 506 | 5.2 Per-problem process |
| 520 | 5.3 Distribution and calibration |
| 548 | 5.4 Scheduling inside the engine |
| 556 | 5.5 Monte Carlo acceptance test |
| 593 | 6. Architecture |
| 595 | 6.1 Layers |
| 627 | 6.2 Versions |
| 648 | 6.3 Project structure |
| 719 | 6.4 Engine: injected clock and seeded RNG |
| 737 | 6.5 State management: Zustand |
| 773 | 6.6 Navigation: expo-router |
| 781 | 6.7 Persistence: expo-sqlite + Drizzle |
| 791 | 6.8 Charts and heat maps: react-native-svg |
| 804 | 6.9 Animation: Reanimated 4 |
| 813 | 6.10 Haptics and sound |
| 820 | 6.11 AppState and timers |
| 839 | 6.12 Build, release and CI |
| 859 | 6.13 Error diagnostics (no network) |
| 938 | 7. Data model |
| 940 | 7.1 Tables |
| 1030 | 7.2 Keys and indexes |
| 1043 | 7.3 Key queries |
| 1146 | 7.4 Familiarity classification |
| 1170 | 7.5 Backup and export formats |
| 1206 | 8. Screens and navigation |
| 1208 | 8.1 Navigation map |
| 1247 | 8.2 Screen inventory |
| 1370 | 9. Theming system |
| 1372 | 9.1 Source of truth |
| 1392 | 9.2 The four themes at a glance |
| 1412 | 9.3 Variant components |
| 1452 | 9.4 Applying and persisting themes |
| 1463 | 9.5 Heat-map cell styles |
| 1473 | 9.6 Dark-theme considerations (Lantern Hour) |
| 1482 | 9.7 Contrast and accessibility checks |
| 1513 | 10. Accessibility and child-UX guidelines |
| 1515 | 10.1 Accessibility requirements |
| 1530 | 10.2 Child-UX guidelines |
| 1542 | 11. Privacy and store compliance |
| 1544 | 11.1 COPPA and why local-only keeps it simple |
| 1563 | 11.2 Apple Kids Category |
| 1577 | 11.3 Google Play Families |
| 1590 | 11.4 Privacy policy contents (hosted page plus in-app copy) |
| 1601 | 11.5 Engineering guards |
| 1610 | 11.6 Account and credential security |
| 1623 | 12. Power and battery |
| 1627 | 12.1 Estimated battery use |
| 1639 | 12.2 Where the power goes |
| 1655 | 12.3 Light vs dark theme |
| 1669 | 12.4 Recommendations |
| 1689 | 12.5 Measurement plan and targets |
| 1723 | 12.6 Assumptions and unverified items |
| 1733 | 12.7 Sources |
| 1744 | 13. Security and threat model |
| 1748 | 13.1 Risk rating and summary |
| 1752 | 13.2 Assets and trust boundaries |
| 1772 | 13.3 Threat table |
| 1791 | 13.4 Dependency findings |
| 1807 | 13.5 The 2025–2026 npm supply-chain context |
| 1813 | 13.6 Prioritised security actions |
| 1830 | 13.7 Plan gaps found, and how each is closed |
| 1845 | 13.8 Verification plan (once code exists) |
| 1857 | 13.9 Sources |
| 1877 | 14. Testing strategy |
| 1879 | 14.1 Layers |
| 1891 | 14.2 Engine unit tests |
| 1909 | 14.3 SQL, component and end-to-end tests |
| 1962 | 14.4 Playtesting with children |
| 1973 | 15. Milestones |
| 2032 | 16. Risks and open questions |
| 2034 | 16.1 Risks and mitigations |
| 2053 | 16.2 Open questions for the client |
| 2081 | Sources |
