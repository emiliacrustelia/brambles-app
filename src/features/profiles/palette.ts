// Profile identity palette (A22): 8 colours and 8 shapes, so a child is never told apart by colour
// alone. These are identity colours stored by key on the profile, not theme colours; they are
// muted and avoid red. Change request noted in the 03d report: a designer-owned palette.
import { en } from '@/i18n/en';

export type ColourKey = keyof typeof en.colourNames;
export type GlyphKey = keyof typeof en.glyphNames;

export const COLOUR_KEYS = ['slate', 'sky', 'teal', 'green', 'gold', 'orange', 'purple', 'pink'] as const;
export const GLYPH_KEYS = ['circle', 'square', 'triangle', 'star', 'diamond', 'heart', 'moon', 'hexagon'] as const;

export const COLOUR_HEX: Record<ColourKey, string> = {
  slate: '#8A98A6',
  sky: '#7FB3D5',
  teal: '#6FBDB0',
  green: '#9BC48A',
  gold: '#E3C56F',
  orange: '#E3A57A',
  purple: '#B39CD0',
  pink: '#E0A3BC',
};

export const GLYPH_CHAR: Record<GlyphKey, string> = {
  circle: '●',
  square: '■',
  triangle: '▲',
  star: '★',
  diamond: '◆',
  heart: '\u2665\uFE0E', // ♥ with the text selector: Android would otherwise draw a red emoji
  moon: '☾',
  hexagon: '⬢',
};

export function colourName(key: string): string {
  return key in en.colourNames ? en.colourNames[key as ColourKey] : key;
}
export function glyphName(key: string): string {
  return key in en.glyphNames ? en.glyphNames[key as GlyphKey] : key;
}
export function colourHex(key: string): string {
  return COLOUR_HEX[key as ColourKey] ?? COLOUR_HEX.slate;
}
export function glyphChar(key: string): string {
  return GLYPH_CHAR[key as GlyphKey] ?? GLYPH_CHAR.circle;
}
