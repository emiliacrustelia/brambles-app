// Every font family themes.ts names, from the bundled @expo-google-fonts packages (no URLs; A36).
// Only the weights themes.ts uses are loaded (§9.4).
import { AtkinsonHyperlegible_400Regular, AtkinsonHyperlegible_700Bold } from '@expo-google-fonts/atkinson-hyperlegible';
import { Fredoka_500Medium, Fredoka_600SemiBold } from '@expo-google-fonts/fredoka';
import { Lexend_400Regular, Lexend_500Medium } from '@expo-google-fonts/lexend';
import { Nunito_600SemiBold, Nunito_800ExtraBold, Nunito_900Black } from '@expo-google-fonts/nunito';
import { useFonts } from 'expo-font';

export const fontMap = {
  AtkinsonHyperlegible_400Regular,
  AtkinsonHyperlegible_700Bold,
  Nunito_600SemiBold,
  Nunito_800ExtraBold,
  Nunito_900Black,
  Lexend_400Regular,
  Lexend_500Medium,
  Fredoka_500Medium,
  Fredoka_600SemiBold,
} as const;

export const registeredFontFamilies: readonly string[] = Object.keys(fontMap);

/** `[loaded, error]`: render once either is set; a missing font only changes the typeface. */
export function useAppFonts(): [boolean, Error | null] {
  return useFonts(fontMap);
}
