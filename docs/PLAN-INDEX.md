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
| 410 | 4.4 Anti-frustration guardrails |
| 420 | 4.5 Practice focus (parent control) |
| 432 | 4.6 Modes and records |
| 438 | 4.7 Cold start |
| 457 | 4.8 Data model and engine |
| 479 | 4.9 Testing |
| 496 | 5. NPC model |
| 498 | 5.1 Parameters |
| 507 | 5.2 Per-problem process |
| 521 | 5.3 Distribution and calibration |
| 549 | 5.4 Scheduling inside the engine |
| 557 | 5.5 Monte Carlo acceptance test |
| 594 | 6. Architecture |
| 596 | 6.1 Layers |
| 628 | 6.2 Versions |
| 649 | 6.3 Project structure |
| 720 | 6.4 Engine: injected clock and seeded RNG |
| 738 | 6.5 State management: Zustand |
| 774 | 6.6 Navigation: expo-router |
| 782 | 6.7 Persistence: expo-sqlite + Drizzle |
| 792 | 6.8 Charts and heat maps: react-native-svg |
| 805 | 6.9 Animation: Reanimated 4 |
| 814 | 6.10 Haptics and sound |
| 821 | 6.11 AppState and timers |
| 840 | 6.12 Build, release and CI |
| 860 | 6.13 Error diagnostics (no network) |
| 939 | 7. Data model |
| 941 | 7.1 Tables |
| 1031 | 7.2 Keys and indexes |
| 1044 | 7.3 Key queries |
| 1147 | 7.4 Familiarity classification |
| 1171 | 7.5 Backup and export formats |
| 1207 | 8. Screens and navigation |
| 1209 | 8.1 Navigation map |
| 1248 | 8.2 Screen inventory |
| 1371 | 9. Theming system |
| 1373 | 9.1 Source of truth |
| 1393 | 9.2 The four themes at a glance |
| 1413 | 9.3 Variant components |
| 1453 | 9.4 Applying and persisting themes |
| 1464 | 9.5 Heat-map cell styles |
| 1474 | 9.6 Dark-theme considerations (Lantern Hour) |
| 1483 | 9.7 Contrast and accessibility checks |
| 1514 | 10. Accessibility and child-UX guidelines |
| 1516 | 10.1 Accessibility requirements |
| 1531 | 10.2 Child-UX guidelines |
| 1543 | 11. Privacy and store compliance |
| 1545 | 11.1 COPPA and why local-only keeps it simple |
| 1564 | 11.2 Apple Kids Category |
| 1578 | 11.3 Google Play Families |
| 1591 | 11.4 Privacy policy contents (hosted page plus in-app copy) |
| 1602 | 11.5 Engineering guards |
| 1611 | 11.6 Account and credential security |
| 1624 | 12. Power and battery |
| 1628 | 12.1 Estimated battery use |
| 1640 | 12.2 Where the power goes |
| 1656 | 12.3 Light vs dark theme |
| 1670 | 12.4 Recommendations |
| 1690 | 12.5 Measurement plan and targets |
| 1724 | 12.6 Assumptions and unverified items |
| 1734 | 12.7 Sources |
| 1745 | 13. Security and threat model |
| 1749 | 13.1 Risk rating and summary |
| 1753 | 13.2 Assets and trust boundaries |
| 1773 | 13.3 Threat table |
| 1792 | 13.4 Dependency findings |
| 1808 | 13.5 The 2025–2026 npm supply-chain context |
| 1814 | 13.6 Prioritised security actions |
| 1831 | 13.7 Plan gaps found, and how each is closed |
| 1846 | 13.8 Verification plan (once code exists) |
| 1858 | 13.9 Sources |
| 1878 | 14. Testing strategy |
| 1880 | 14.1 Layers |
| 1892 | 14.2 Engine unit tests |
| 1910 | 14.3 SQL, component and end-to-end tests |
| 1963 | 14.4 Playtesting with children |
| 1974 | 15. Milestones |
| 2033 | 16. Risks and open questions |
| 2035 | 16.1 Risks and mitigations |
| 2054 | 16.2 Open questions for the client |
| 2082 | Sources |
