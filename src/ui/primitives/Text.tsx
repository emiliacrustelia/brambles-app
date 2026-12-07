import { Text as RNText, type TextProps as RNTextProps } from 'react-native';
import { useTheme } from '@/theme/useTheme';

export type TextVariant = 'body' | 'strong' | 'caption' | 'label' | 'title' | 'numeral';
export type TextTone = 'text' | 'textMuted' | 'textOnAccent';

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  tone?: TextTone;
  /** Token key of `typography.sizes` to use instead of the variant's default. */
  size?: 'key' | 'scoreHud' | 'answerDigit' | 'problem' | 'resultPoints';
}

/** Themed text: family, size, weight and colour all come from tokens (§9.1). */
export function Text({ variant = 'body', tone = 'text', size, style, ...rest }: TextProps) {
  const { typography: t, colors } = useTheme();
  const family =
    variant === 'strong' || variant === 'title' ? t.fonts.bodyStrong : variant === 'numeral' ? t.fonts.numeral : t.fonts.body;
  const fontSize = size ? t.sizes[size] : variant === 'strong' ? t.sizes.body : variant === 'numeral' ? t.sizes.key : t.sizes[variant];
  const weight = variant === 'numeral' ? t.weights.numeral : variant === 'strong' || variant === 'title' ? t.weights.strong : t.weights.body;
  return (
    <RNText
      {...rest}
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
