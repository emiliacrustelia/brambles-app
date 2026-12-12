// Minimal calm fallback for the theme picker route's `ErrorBoundary` export (C11 v4), built from
// the theme primitives. It records nothing and shows no error text. The diagnostics stream (i3-04)
// has its own `ErrorFallback`; the merge reconciles the two.
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { en } from '@/i18n/en';
import type { Theme } from '@/theme/themes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Button } from '@/ui/primitives/Button';
import { Screen } from '@/ui/primitives/Screen';
import { Text } from '@/ui/primitives/Text';

const factory = (t: Theme) => StyleSheet.create({ title: { marginBottom: t.spacing.lg } });

export function CalmErrorFallback() {
  const s = useThemedStyles(factory);
  return (
    <Screen plain>
      <Text variant="title" accessibilityRole="header" style={s.title}>
        {en.themePicker.errorTitle}
      </Text>
      <Button label={en.themePicker.errorBack} variant="primary" onPress={() => router.replace('/')} />
    </Screen>
  );
}
