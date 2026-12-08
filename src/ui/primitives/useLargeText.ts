// Large system text (PLAN §10.1). Parent text may grow to 2× (play numerals stop at 1.3×). Above
// this font scale, layouts that put several labels side by side rearrange (stack or wrap) instead
// of shrinking the text or breaking words. Updates when the user changes the setting.
import { useWindowDimensions } from 'react-native';

/** The font scale above which side-by-side labels rearrange. Matches the play numerals' cap. */
export const LARGE_TEXT_FONT_SCALE = 1.3;

export function useLargeText(): boolean {
  return useWindowDimensions().fontScale > LARGE_TEXT_FONT_SCALE;
}
