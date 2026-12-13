// Data (PLAN §8.2): JSON export (Increment 2); restore, reset, delete all and undo (Increment 4).
import { router } from 'expo-router';
import { CsvSection } from '@/features/data/CsvSection';
import { DataTools } from '@/features/data/DataTools';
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
      <DataTools />
      <Button
        label={en.backup.back}
        variant="quiet"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/parent'))}
      />
    </Screen>
  );
}
