// Data screen, export section (PLAN §8.2 Data, A21, A39, A43): a notice that the file leaves the
// app, the step-up challenge (one pass, one export), progress, then the share sheet. The cache
// file is deleted when the sheet closes (exportJson). Only codes are logged, never contents.
import { useState } from 'react';
import { View } from 'react-native';
import { exportJson } from '@/db/backup/exportJson';
import { isAppError } from '@/errors/codes';
import { en } from '@/i18n/en';
import { log } from '@/platform/log';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/primitives/Button';
import { Text } from '@/ui/primitives/Text';
import { appVersion } from '../appVersion';
import { StepUpChallenge } from '../gate/StepUpChallenge';
import { useServices } from '../services';

type Phase = 'idle' | 'challenge' | 'working' | 'done' | 'failed';

export function ExportSection({ random }: { random?: () => number }) {
  const t = useTheme();
  const { repos, appStore, platform, wallClock } = useServices();
  const [phase, setPhase] = useState<Phase>('idle');

  async function run() {
    // One pass allows one export: the grant is consumed before any work starts.
    if (!appStore.getState().consumeStepUp('export')) {
      setPhase('idle');
      return;
    }
    setPhase('working');
    try {
      await exportJson({
        repos,
        share: platform.share,
        wallClock,
        appVersion: appVersion(),
        dialogTitle: en.backup.shareTitle,
      });
      setPhase('done');
    } catch (e) {
      log('error', isAppError(e) ? e : 'EXPORT_WRITE_FAILED');
      setPhase('failed');
    }
  }

  if (phase === 'challenge') {
    return (
      <View style={{ gap: t.spacing.md }}>
        <Text tone="textMuted">{en.backup.confirmHint}</Text>
        <StepUpChallenge
          action="export"
          store={appStore}
          random={random}
          onPassed={() => void run()}
          onCancel={() => setPhase('idle')}
        />
      </View>
    );
  }

  return (
    <View style={{ gap: t.spacing.md }}>
      <Text tone="textMuted">{en.backup.notice}</Text>
      <Button
        testID="data-export-json"
        label={en.backup.exportJson}
        variant="primary"
        disabled={phase === 'working'}
        onPress={() => setPhase('challenge')}
      />
      {phase === 'working' ? (
        <Text testID="export-progress" accessibilityLiveRegion="polite">
          {en.backup.working}
        </Text>
      ) : null}
      {phase === 'done' ? <Text testID="export-done">{en.backup.done}</Text> : null}
      {phase === 'failed' ? <Text testID="export-failed">{en.backup.failed}</Text> : null}
    </View>
  );
}
