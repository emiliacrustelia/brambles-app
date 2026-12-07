// Safe mode (PLAN §6.7, §8.2 Startup): shown when the database cannot be opened or migrated. No
// profile data is loaded. Calm text, the typed code only (no driver message, §6.13) and Try again.
// The gated Export data, pre-restore snapshot and Delete all data actions arrive with backup and
// restore (A41, A43).
import { StyleSheet, View } from 'react-native';
import type { ErrorCode } from '@/errors/codes';
import { en } from '@/i18n/en';
import type { Theme } from '@/theme/themes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Button } from '@/ui/primitives/Button';
import { Screen } from '@/ui/primitives/Screen';
import { Text } from '@/ui/primitives/Text';

export interface SafeModeProps {
  readonly code: ErrorCode;
  readonly onRetry: () => void;
}

const factory = (t: Theme) => StyleSheet.create({ body: { flex: 1, justifyContent: 'center', gap: t.spacing.lg } });

export function SafeMode({ code, onRetry }: SafeModeProps) {
  const s = useThemedStyles(factory);
  return (
    <Screen plain>
      <View style={s.body} testID="safe-mode">
        <Text variant="title" accessibilityRole="header">
          {en.startup.safeModeTitle}
        </Text>
        <Text>{en.startup.safeModeBody}</Text>
        <Text variant="caption" tone="textMuted" testID="safe-mode-code">
          {en.startup.code(code)}
        </Text>
        <Button label={en.startup.tryAgain} variant="primary" onPress={onRetry} />
      </View>
    </Screen>
  );
}
