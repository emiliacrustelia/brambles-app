// The keypad frame is one fixed height in every theme, so Skip above it and ✓ at its bottom never
// move when the theme changes (PLAN §10.2, CLAUDE.md rule 9). Each theme's keys keep their own
// size; a shorter keypad sits at the bottom of the frame. Client decision 2026-12-12.
import { themeOrder, themes, type Theme } from '@/theme/themes';

/** One key row's height as the key variants draw it (the chunky key adds its shadow depth). */
export function keyRowHeight(t: Theme): number {
  const face = Math.max(t.layout.keyHeight, t.layout.minTapTarget);
  return t.variants.keyShape === 'chunkyRounded' ? face + t.shadows.raised.shadowOffset.height : face;
}

/** The theme's own keypad height: four rows and three gaps. */
export function keypadHeight(t: Theme): number {
  return 4 * keyRowHeight(t) + 3 * t.layout.keyGap.row;
}

/** The tallest keypad of all themes; the frame every theme uses. */
export const KEYPAD_FRAME_HEIGHT = Math.max(...themeOrder.map((id) => keypadHeight(themes[id])));
