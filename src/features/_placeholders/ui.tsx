// PLACEHOLDER primitives for 03c's `src/ui` (deleted at merge). Values come from the theme.
import type { ReactNode } from 'react';
import { Pressable, ScrollView, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { en } from '@/i18n/en';
import { useTheme } from './theme';

export function Screen({ children }: { children: ReactNode }) {
  const t = useTheme();
  return (
    <ScrollView
      style={{ backgroundColor: t.colors.background }}
      contentContainerStyle={{ padding: t.layout.screenPaddingX, gap: t.spacing.md, flexGrow: 1 }}
    >
      {children}
    </ScrollView>
  );
}

export function Heading({ children }: { children: ReactNode }) {
  const t = useTheme();
  return (
    <Text accessibilityRole="header" style={{ color: t.colors.text, fontSize: t.typography.sizes.title }}>
      {children}
    </Text>
  );
}

export function Body({ children, muted, testID }: { children: ReactNode; muted?: boolean; testID?: string }) {
  const t = useTheme();
  return (
    <Text
      testID={testID}
      style={{ color: muted ? t.colors.textMuted : t.colors.text, fontSize: t.typography.sizes.body }}
    >
      {children}
    </Text>
  );
}

export interface ButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
  accessibilityLabel?: string;
  hint?: string;
  style?: StyleProp<ViewStyle>;
}

export function Button({ label, onPress, disabled, secondary, accessibilityLabel, hint, style }: ButtonProps) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        {
          minHeight: t.layout.minTapTarget,
          minWidth: t.layout.minTapTarget,
          paddingHorizontal: t.spacing.lg,
          borderRadius: t.radii.md,
          borderWidth: t.borderWidths.control,
          borderColor: t.colors.border,
          backgroundColor: secondary ? t.colors.surface : t.colors.accent,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: disabled ? 0.5 : 1,
        },
        style,
      ]}
    >
      <Text style={{ color: t.colors.text, fontSize: t.typography.sizes.body }}>{label}</Text>
    </Pressable>
  );
}

/** Selectable chip; selection shows as a check mark and a thick border, not colour alone. */
export function Chip({
  label,
  selected,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        minHeight: t.layout.minTapTarget,
        minWidth: t.layout.minTapTarget,
        paddingHorizontal: t.spacing.md,
        borderRadius: t.radii.pill,
        borderWidth: selected ? t.borderWidths.outline : t.borderWidths.hairline,
        borderColor: t.colors.outline,
        backgroundColor: selected ? t.colors.accentSoft : t.colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: t.colors.text, fontSize: t.typography.sizes.body }}>{selected ? `✓ ${label}` : label}</Text>
    </Pressable>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => (
        <Chip key={o.value} label={o.label} selected={o.value === value} onPress={() => onChange(o.value)} />
      ))}
    </View>
  );
}

export function Stepper({
  label,
  valueLabel,
  onDecrease,
  onIncrease,
  canDecrease,
  canIncrease,
  decreaseLabel,
  increaseLabel,
}: {
  label: string;
  valueLabel: string;
  onDecrease: () => void;
  onIncrease: () => void;
  canDecrease: boolean;
  canIncrease: boolean;
  decreaseLabel: string;
  increaseLabel: string;
}) {
  const t = useTheme();
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: valueLabel }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'increment' && canIncrease) onIncrease();
        if (e.nativeEvent.actionName === 'decrement' && canDecrease) onDecrease();
      }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}
    >
      <Button label="−" accessibilityLabel={decreaseLabel} onPress={onDecrease} disabled={!canDecrease} secondary />
      <Text style={{ color: t.colors.text, fontSize: t.typography.sizes.title, minWidth: 72, textAlign: 'center' }}>
        {valueLabel}
      </Text>
      <Button label="+" accessibilityLabel={increaseLabel} onPress={onIncrease} disabled={!canIncrease} secondary />
    </View>
  );
}

/** Digit pad: 1-9, then Delete, 0, Check on the bottom row (placeholder for the app Keypad). */
export function NumberPad({
  onDigit,
  onDelete,
  onSubmit,
  disabled,
  canSubmit,
}: {
  onDigit: (d: string) => void;
  onDelete: () => void;
  onSubmit: () => void;
  disabled?: boolean;
  canSubmit: boolean;
}) {
  const t = useTheme();
  const key = (label: string, a11y: string, onPress: () => void, off?: boolean) => (
    <Button
      key={a11y}
      label={label}
      accessibilityLabel={a11y}
      onPress={onPress}
      disabled={disabled || off}
      secondary
      style={{ flex: 1, minHeight: t.layout.keyHeight }}
    />
  );
  const rows: ReactNode[] = [];
  for (let r = 0; r < 3; r++) {
    rows.push(
      <View key={r} style={{ flexDirection: 'row', gap: t.layout.keyGap.column }}>
        {[1, 2, 3].map((c) => {
          const d = String(r * 3 + c);
          return key(d, d, () => onDigit(d));
        })}
      </View>,
    );
  }
  rows.push(
    <View key="b" style={{ flexDirection: 'row', gap: t.layout.keyGap.column }}>
      {key('⌫', en.gate.keyDelete, onDelete)}
      {key('0', '0', () => onDigit('0'))}
      {key('✓', en.gate.keySubmit, onSubmit, !canSubmit)}
    </View>,
  );
  return <View style={{ gap: t.layout.keyGap.row }}>{rows}</View>;
}
