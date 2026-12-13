// In-app privacy policy (PLAN §8.2 Privacy policy, §11.4). Plain text from src/i18n/en.ts; no
// links out. The full text is docs/PRIVACY-POLICY.md.
import { router } from 'expo-router';
import { View } from 'react-native';
import { en } from '@/i18n/en';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/primitives/Button';
import { Screen } from '@/ui/primitives/Screen';
import { Text } from '@/ui/primitives/Text';
export { RouteErrorBoundary as ErrorBoundary } from '@/diagnostics/RouteErrorBoundary';

export default function Privacy() {
  const t = useTheme();
  return (
    <Screen plain scroll>
      <Text variant="title" accessibilityRole="header">
        {en.privacy.title}
      </Text>
      <Text tone="textMuted">{en.privacy.effective}</Text>
      <Text>{en.privacy.intro}</Text>
      {en.privacy.sections.map((section) => (
        <View key={section.heading} style={{ gap: t.spacing.sm }}>
          <Text accessibilityRole="header" variant="strong">
            {section.heading}
          </Text>
          {section.body.map((paragraph) => (
            <Text key={paragraph}>{paragraph}</Text>
          ))}
        </View>
      ))}
      <Button
        label={en.privacy.back}
        variant="quiet"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/parent'))}
      />
    </Screen>
  );
}
