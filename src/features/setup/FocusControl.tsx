// Practice focus control (§4.5, §8.2 Game setup): Off, Gentle or Strong, with one plain line for
// the chosen level. It lives on the gated setup screen only; the child never sees the setting,
// the buckets or the scores (§4.5).
import { View } from 'react-native';
import type { Focus } from '@/engine/game/types';
import { en } from '@/i18n/en';
import { useTheme } from '@/theme/useTheme';
import { Segmented } from '@/ui/primitives/Segmented';
import { Text } from '@/ui/primitives/Text';
import { FOCUS_CHOICES } from './setupConfig';

export interface FocusControlProps {
  value: Focus;
  onChange: (focus: Focus) => void;
}

const OPTIONS = FOCUS_CHOICES.map((f) => ({ value: f, label: en.focus.names[f] }));

export function FocusControl({ value, onChange }: FocusControlProps) {
  const t = useTheme();
  return (
    <View style={{ gap: t.spacing.sm }}>
      <Text>{en.focus.label}</Text>
      <Segmented label={en.focus.label} options={OPTIONS} value={value} onChange={onChange} />
      <Text tone="textMuted">{en.focus.lines[value]}</Text>
    </View>
  );
}
