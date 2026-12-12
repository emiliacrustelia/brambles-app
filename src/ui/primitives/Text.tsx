import { createContext, useContext } from 'react';
import { Text as RNText, type TextProps as RNTextProps } from 'react-native';
import { useTheme } from '@/theme/useTheme';

/** Parent screens and lists scale text up to 200% (§10.1). */
export const PARENT_FONT_SCALE_CAP = 2;
/** The play screen caps every text at 1.3x so the keypad never overflows (§10.1). */
export const PLAY_FONT_SCALE_CAP = 1.3;

/** Provided by the play layout; an inner cap lowers any larger `maxFontSizeMultiplier`. */
export const FontScaleCapContext = createContext<number | null>(null);

export type TextVariant = 'body' | 'strong' | 'caption' | 'label' | 'title' | 'numeral';
export type TextTone = 'text' | 'textMuted' | 'textOnAccent';

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  tone?: TextTone;
  /** Token key of `typography.sizes` to use instead of the variant's default. */
  size?: 'key' | 'scoreHud' | 'answerDigit' | 'problem' | 'resultPoints';
}

/** Themed text: family, size, weight and colour all come from tokens (§9.1). */
export function Text({ variant = 'body', tone = 'text', size, style, maxFontSizeMultiplier, ...rest }: TextProps) {
  const cap = useContext(FontScaleCapContext);
  const multiplier = Math.min(maxFontSizeMultiplier !== undefined && maxFontSizeMultiplier > 0 ? maxFontSizeMultiplier : PARENT_FONT_SCALE_CAP, cap ?? Infinity);
  const { typography: t, colors } = useTheme();
  const family =
    variant === 'strong' || variant === 'title' ? t.fonts.bodyStrong : variant === 'numeral' ? t.fonts.numeral : t.fonts.body;
  const fontSize = size ? t.sizes[size] : variant === 'strong' ? t.sizes.body : variant === 'numeral' ? t.sizes.key : t.sizes[variant];
  const weight = variant === 'numeral' ? t.weights.numeral : variant === 'strong' || variant === 'title' ? t.weights.strong : t.weights.body;
  return (
    <RNText
      {...rest}
      maxFontSizeMultiplier={multiplier}
      style={[
        {
          fontFamily: family,
          fontSize,
          fontWeight: weight,
          lineHeight: fontSize * (variant === 'numeral' ? t.lineHeight.tight * 1.15 : t.lineHeight.body),
          letterSpacing: variant === 'caption' ? t.letterSpacing.caption : t.letterSpacing.body,
          color: colors[tone],
          fontVariant: [...t.fontVariant],
        },
        style,
      ]}
    />
  );
}
