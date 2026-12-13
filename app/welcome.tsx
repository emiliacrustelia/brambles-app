import { router } from 'expo-router';
import { Button } from '@/ui/primitives/Button';
import { Screen } from '@/ui/primitives/Screen';
import { Text } from '@/ui/primitives/Text';
import { en } from '@/i18n/en';
export { RouteErrorBoundary as ErrorBoundary } from '@/diagnostics/RouteErrorBoundary';

export default function Welcome() {
  return (
    <Screen plain scroll>
      <Text variant="title" accessibilityRole="header" testID="welcome-title">
        {en.welcome.title}
      </Text>
      <Text>{en.welcome.line1}</Text>
      <Text>{en.welcome.line2}</Text>
      <Text>{en.welcome.line3}</Text>
      <Button
        testID="welcome-setup"
        label={en.welcome.setUp}
        variant="primary"
        onPress={() => router.push({ pathname: '/gate', params: { returnTo: '/parent' } })}
      />
    </Screen>
  );
}
