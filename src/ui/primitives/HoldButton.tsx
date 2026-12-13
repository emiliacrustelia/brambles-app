// Hold-to-confirm (PLAN §8.2 Data and Profile edit): the parent presses and holds for 3 s; letting
// go early cancels. One timeout, no interval. The words change while holding so the state never
// rests on colour alone. Screen-reader users, who cannot hold a press, use the "activate" action
// (the step-up challenge has already been passed by then).
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { en } from '@/i18n/en';
import type { Theme } from '@/theme/themes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Text } from './Text';

export const HOLD_MS = 3000;

export interface HoldButtonProps {
  label: string;
  onConfirm: () => void;
  holdMs?: number;
  disabled?: boolean;
  testID?: string;
}

const factory = (t: Theme) =>
  StyleSheet.create({
    base: {
      minHeight: t.layout.minTapTarget,
      paddingHorizontal: t.spacing.lg,
      borderRadius: t.radii.md,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: t.borderWidths.control,
      borderColor: t.colors.border,
      backgroundColor: t.colors.raised,
    },
    holding: { borderStyle: 'dashed', borderWidth: t.borderWidths.focus },
    disabled: { opacity: 0.5 },
  });

export function HoldButton({ label, onConfirm, holdMs = HOLD_MS, disabled, testID }: HoldButtonProps) {
  const s = useThemedStyles(factory);
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const done = useRef(false);

  const cancel = () => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  };
  useEffect(() => () => {
    if (timer.current !== null) clearTimeout(timer.current);
  }, []);

  const start = () => {
    if (disabled || done.current) return;
    setHolding(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      done.current = true;
      setHolding(false);
      onConfirm();
    }, holdMs);
  };

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={en.hold.hint(Math.round(holdMs / 1000))}
      accessibilityState={{ disabled: !!disabled }}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'activate' && !disabled && !done.current) {
          done.current = true;
          onConfirm();
        }
      }}
      disabled={disabled}
      onPressIn={start}
      onPressOut={cancel}
      style={[s.base, holding && s.holding, disabled && s.disabled]}
    >
      <Text variant="strong" maxFontSizeMultiplier={2}>
        {holding ? en.hold.holding : label}
      </Text>
      <Text variant="caption" tone="textMuted" maxFontSizeMultiplier={2}>
        {en.hold.hint(Math.round(holdMs / 1000))}
      </Text>
    </Pressable>
  );
}
