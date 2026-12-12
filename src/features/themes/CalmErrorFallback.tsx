// Minimal calm fallback for the theme picker route's `ErrorBoundary` export (C11 v4). It records
// nothing and shows no error text. The diagnostics stream (i3-04) supplies the shared helper; the
// merge replaces this with it.
import { router } from 'expo-router';
import { View } from 'react-native';
import { en } from '@/i18n/en';
import { Button } from '@/ui/primitives/Button';
import { Text } from '@/ui/primitives/Text';

export function CalmErrorFallback() {
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 16 }}>
      <Text variant="title" accessibilityRole="header">
        {en.themePicker.errorTitle}
      </Text>
      <Button label={en.themePicker.errorBack} variant="primary" onPress={() => router.replace('/')} />
    </View>
  );
}
