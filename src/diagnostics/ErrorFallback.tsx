// The calm fallback screen for render errors (PLAN §6.13, §10.2). It uses the theme primitives,
// which fall back to Sunny Squares when no provider is mounted, and needs no service, store or
// router. No error text is shown: the boundary records the error, code only.
import { View } from 'react-native';
import { en } from '@/i18n/en';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/primitives/Button';
import { Text } from '@/ui/primitives/Text';

export interface ErrorFallbackProps {
  readonly onRetry: () => void;
  /** Absent at the very root, where there is no router to go home with. */
  readonly onHome?: () => void;
}

export function ErrorFallback({ onRetry, onHome }: ErrorFallbackProps) {
  const t = useTheme();
  return (
    <View
      testID="error-fallback"
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: t.spacing.lg,
        padding: t.spacing.xl,
        backgroundColor: t.colors.background,
      }}
    >
      <Text variant="title" accessibilityRole="header">
        {en.diagnostics.boundary.title}
      </Text>
      <Text>{en.diagnostics.boundary.body}</Text>
      <Button label={en.diagnostics.boundary.retry} variant="primary" onPress={onRetry} />
      {onHome ? <Button label={en.diagnostics.boundary.home} variant="quiet" onPress={onHome} /> : null}
    </View>
  );
}
