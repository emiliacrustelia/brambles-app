---
name: inc2-02-fact-maps
description: Increment 2, stream 2 (parallel). Fact maps - classifyCell, Q8 familiarity query, the 13x13 heat map with Sunny Squares rounded cells, legend, cell detail sheet and list view for all four operations.
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# i2-02 · Fact maps and heat maps (Increment 2)

Run as **ui-dev** (own worktree; `npm ci`; branch `stream/i2-02-fact-maps`), or in a session `claude --worktree i2-02-fact-maps`.

## Goal

For each operation, a 13 × 13 fact map shows which facts are fast, slow, often wrong or not yet tried, readable without colour and by screen readers.

## Read first (`docs/PLAN-INDEX.md`)

- PLAN §1.2 S10, S19, A14; §3.1 (axes per operation), §3.4 (layout, ÷ row 0 band, cell detail), §7.3 Q8 and the cell-detail note, §7.4 (`classifyCell`, bands), §6.8 "Heat map rendering" and "Chart accessibility", §8.2 Fact maps, §9.5 (cell styles), §12.4 note on idle screens, §14.2 Familiarity row, §14.3 SQL bullets for Q8.
- Contracts: `HeatMapCellProps` in `src/ui/variants/types.ts`; `CellStatus` per §7.4.

## Inputs and dependencies

- v0.1 merged. Write the shared `last10` SQL builder first (i2-01 reuses it for Q9).

## Files to create

- `src/engine/familiarity.ts`: `classifyCell` and `BANDS_MS` exactly as §7.4 (pure; tests in the same commit).
- `src/db/queries/familiarity.ts`: the shared `last10` builder and Q8 (median via window functions), plus the single-cell outcome-strip query.
- `src/ui/charts/HeatMap.tsx` (a View grid of memoised `HeatMapCell` Pressables; axis titles per operation from §3.1; ÷ row 0 as one muted band "÷ 0 is not used" with no cells or screen-reader stops), `Hatch` (shared SVG pattern), `Legend` (five levels slower → faster, "Often wrong", "Not tried yet", "÷ 0 not used" on the ÷ tab).
- Sunny Squares `rounded` `HeatMapCell` with all statuses: `heatStop(theme, level)` fills, unreliable white with hatch and outline, unseen dashed outline, selected ring (§9.5).
- `app/child/[profileId]/progress/facts.tsx` (`?op=add|sub|mul|div` tabs), the cell detail sheet ("7 × 8 = 56", status in words, "Right 6 of the last 9 tries", "usually 2.4 s" when shaded, last-10 outcome icons ✓ ✕ ↷ ⏱), and the **Show as list** toggle ("Often wrong" first, then slowest, then not tried). Add the Fact maps button to the child home and the Fact map action to results.

## Contracts to honour

C7 `HeatMapCellProps`, C5 query rows (add a row type through the integration owner if Q8's is missing).

## Tests to write

- `classifyCell` table from §14.2 (n = 0, 2, 3 with 1 miss, 5 with 1 miss, 10 with 2 and 3 misses, band edges 1999/2000/2999/3000/4999/5000/7999/8000 ms, ÷ row 0).
- SQL: Q8 median with odd and even counts; last-10 ignores older attempts; abandoned-game attempts included; profiles isolated.
- Components: legend and cell labels; ÷ band has no touch targets or screen-reader stops; every status renders; list view ordering; the screen holds no live animation or interval when idle.

## Acceptance criteria

- `npm run ci` green; fact maps open on a phone for all four operations with fixture or real data; every cell status visible on fixture data.
- The map opens in under 300 ms on the low-end Android (measure when available; record the number).

## Do not

- Apply the adaptive typing or pace corrections to the map (S19 keeps raw medians).
- Rely on colour alone for any status.

## Report back and update progress

Branch and SHA, files, tests, timing if measured, change requests. Update PROGRESS.md i2-02 (or include the row text in your report).

Notes from the user: $ARGUMENTS
