// Keypad: 1 2 3 / 4 5 6 / 7 8 9 / ⌫ 0 ✓ in every theme; it never moves (PLAN §2.1, §10.2).
// No per-key haptic (A34). Entry rules (3 digits, leading 0) live in the engine / entry.ts.
import { StyleSheet, View } from 'react-native';
import type { Digit } from '@/engine/game/types';
import { en } from '@/i18n/en';
import type { Theme } from '@/theme/themes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Key } from './index';
import type { KeyKind, KeypadProps } from '../types';

type Cell = { kind: KeyKind; digit?: Digit };

export const KEY_LAYOUT: readonly (readonly Cell[])[] = [
  [{ kind: 'digit', digit: 1 }, { kind: 'digit', digit: 2 }, { kind: 'digit', digit: 3 }],
  [{ kind: 'digit', digit: 4 }, { kind: 'digit', digit: 5 }, { kind: 'digit', digit: 6 }],
  [{ kind: 'digit', digit: 7 }, { kind: 'digit', digit: 8 }, { kind: 'digit', digit: 9 }],
  [{ kind: 'backspace' }, { kind: 'digit', digit: 0 }, { kind: 'submit' }],
];

const factory = (t: Theme) =>
  StyleSheet.create({
    pad: { gap: t.layout.keyGap.row },
    row: { flexDirection: 'row', gap: t.layout.keyGap.column },
  });

export function Keypad({ onDigit, onBackspace, onSubmit, submitDisabled, disabled }: KeypadProps) {
  const s = useThemedStyles(factory);
  return (
    <View style={s.pad} accessibilityLabel={en.play.keypad} testID="keypad">
      {KEY_LAYOUT.map((row, r) => (
        <View key={r} style={s.row}>
          {row.map((cell, c) => {
            const index = r * 3 + c;
            if (cell.kind === 'digit') {
              const d = cell.digit as Digit;
              return (
                <Key key={index} kind="digit" digit={d} index={index} disabled={disabled} onPress={() => onDigit(d)} accessibilityLabel={en.play.digit(d)} />
              );
            }
            if (cell.kind === 'backspace') {
              return <Key key={index} kind="backspace" index={index} disabled={disabled} onPress={onBackspace} accessibilityLabel={en.play.delete} />;
            }
            return (
              <Key key={index} kind="submit" index={index} disabled={disabled || submitDisabled} onPress={onSubmit} accessibilityLabel={en.play.checkAnswer} />
            );
          })}
        </View>
      ))}
    </View>
  );
}
