// Safe mode (PLAN §6.7, §8.2 Startup, A41, A43): shown when the database cannot be opened or
// migrated, or when a restore did not finish (`RESTORE_INTERRUPTED`). No profile data is loaded or
// shown. Calm text and the typed code only (no driver message, §6.13), Try again, and three gated
// actions: export the raw database (WAL checkpoint, then copy), restore the saved copy, delete all
// data. Each asks the six-digit step-up challenge inline (`/gate` and the services are not
// available here); one pass allows one action. Not a route (C11 v6).
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { SettingKey, SettingsRepo } from '@/db/types';
import { isAppError, type ErrorCode } from '@/errors/codes';
import { en } from '@/i18n/en';
import { log } from '@/platform/log';
import { createAppStore } from '@/state/appStore';
import type { StepUpAction } from '@/state/types';
import type { Theme } from '@/theme/themes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Button } from '@/ui/primitives/Button';
import { Screen } from '@/ui/primitives/Screen';
import { Text } from '@/ui/primitives/Text';
import { StepUpChallenge } from '../gate/StepUpChallenge';
import { deleteEverything, exportRawDatabase, hasSavedCopy, restoreSavedCopy, type SafeModeDeps } from './safeModeActions';

export interface SafeModeProps {
  readonly code: ErrorCode;
  readonly onRetry: () => void;
  /** The gated actions; absent only where nothing can be offered. */
  readonly actions?: SafeModeDeps;
  readonly random?: () => number;
}

const factory = (t: Theme) =>
  StyleSheet.create({ body: { flex: 1, justifyContent: 'center', gap: t.spacing.lg }, group: { gap: t.spacing.xs } });

function memorySettings(): SettingsRepo {
  const m = new Map<SettingKey, unknown>();
  return {
    get: async (k) => (m.has(k) ? (m.get(k) as never) : null),
    set: async (k, v) => void m.set(k, v),
    remove: async (k) => void m.delete(k),
  };
}

type Phase = 'idle' | 'challenge' | 'working' | 'failed' | 'busy';
type Action = 'export' | 'restore' | 'delete';
const STEP_UP: Record<Action, StepUpAction> = { export: 'export', restore: 'restore', delete: 'delete_all' };

export function SafeMode({ code, onRetry, actions, random }: SafeModeProps) {
  const s = useThemedStyles(factory);
  const [phase, setPhase] = useState<Phase>('idle');
  const [action, setAction] = useState<Action | null>(null);
  const [saved, setSaved] = useState(false);
  // The persisted cooldown applies when the settings table can be read; otherwise a fresh store.
  const store = useMemo(
    () =>
      createAppStore({
        wallClock: actions?.wallClock ?? { now: () => Date.now() },
        settings: actions?.recovery.repos?.settings ?? memorySettings(),
      }),
    [actions],
  );

  useEffect(() => {
    let live = true;
    if (actions) void hasSavedCopy(actions).then((v) => live && setSaved(v));
    return () => {
      live = false;
    };
  }, [actions]);

  async function run(which: Action) {
    if (!actions || !store.getState().consumeStepUp(STEP_UP[which])) {
      setPhase('idle');
      return;
    }
    setPhase('working');
    try {
      if (which === 'export') {
        const r = await exportRawDatabase(actions);
        setPhase(r === 'busy' ? 'busy' : 'idle');
        return;
      }
      if (which === 'restore') {
        if (!(await restoreSavedCopy(actions))) {
          setPhase('failed');
          return;
        }
      } else {
        await deleteEverything(actions);
      }
      onRetry();
    } catch (e) {
      log('error', isAppError(e) ? e : 'DB_WRITE_FAILED');
      setPhase('failed');
    }
  }

  const ask = (which: Action) => {
    setAction(which);
    setPhase('challenge');
  };

  return (
    <Screen plain scroll>
      <View style={s.body} testID="safe-mode">
        <Text variant="title" accessibilityRole="header">
          {en.startup.safeModeTitle}
        </Text>
        <Text>{code === 'RESTORE_INTERRUPTED' ? en.safeActions.restoreInterrupted : en.startup.safeModeBody}</Text>
        <Text variant="caption" tone="textMuted" testID="safe-mode-code">
          {en.startup.code(code)}
        </Text>
        <Button label={en.startup.tryAgain} variant="primary" onPress={onRetry} />

        {actions && phase === 'challenge' && action ? (
          <View style={s.group}>
            <Text tone="textMuted">{en.safeActions.challengeHint}</Text>
            <StepUpChallenge
              action={STEP_UP[action]}
              store={store}
              random={random}
              onPassed={() => void run(action)}
              onCancel={() => setPhase('idle')}
            />
          </View>
        ) : actions ? (
          <View style={s.group}>
            <Text tone="textMuted">{en.safeActions.exportNote}</Text>
            <Button label={en.safeActions.export} disabled={phase === 'working'} onPress={() => ask('export')} testID="safe-export" />
            {saved ? (
              <>
                <Text tone="textMuted">{en.safeActions.restoreSavedNote}</Text>
                <Button label={en.safeActions.restoreSaved} disabled={phase === 'working'} onPress={() => ask('restore')} testID="safe-restore" />
              </>
            ) : null}
            <Text tone="textMuted">{en.safeActions.deleteAllNote}</Text>
            <Button label={en.safeActions.deleteAll} disabled={phase === 'working'} onPress={() => ask('delete')} testID="safe-delete" />
            {phase === 'working' ? <Text accessibilityLiveRegion="polite">{en.safeActions.working}</Text> : null}
            {phase === 'failed' ? <Text testID="safe-failed">{en.safeActions.failed}</Text> : null}
            {phase === 'busy' ? <Text testID="safe-busy">{en.safeActions.exportBusy}</Text> : null}
          </View>
        ) : null}
      </View>
    </Screen>
  );
}
