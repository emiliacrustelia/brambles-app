// Data (PLAN §8.2). Increment 2: the JSON export only. CSV, restore, reset and delete arrive in
// Increment 4.
import { router } from 'expo-router';
import { CsvSection } from '@/features/data/CsvSection';
import { ExportSection } from '@/features/data/ExportSection';
import { en } from '@/i18n/en';
import { Button } from '@/ui/primitives/Button';
import { Screen } from '@/ui/primitives/Screen';
import { Text } from '@/ui/primitives/Text';
export { RouteErrorBoundary as ErrorBoundary } from '@/diagnostics/RouteErrorBoundary';

export default function Data() {
  return (
    <Screen plain scroll>
      <Text variant="title" accessibilityRole="header" testID="data-title">
        {en.backup.title}
      </Text>
      <ExportSection />
      <CsvSection />
      <Button
        label={en.backup.back}
        variant="quiet"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/parent'))}
      />
    </Screen>
  );
}
