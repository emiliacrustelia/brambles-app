// Data screen, destructive tools (PLAN §8.2 Data, §7.5, A39, A41): Restore from backup, Reset a
// child's progress, Delete all data and Undo last change.
//
// Flow for the first three: step-up challenge (six digits, one pass allows one action), then the
// choice (a file with its preview, a child, or the consequence line), then a 3 s hold-to-confirm.
// The step-up grant is consumed only when the action actually runs, and cancelled with the flow.
// Restore errors change nothing. Every action writes the undo snapshot first (restoreJson.ts);
// Undo needs the unlocked gate (this route is gated) but no step-up. Codes only are logged.
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { LIMITS } from '@/db/backup/schema-v1';
import {
  currentUndo,
  deleteAllData,
  resetProgress,
  restoreRows,
  undoLastChange,
  type RestoreDeps,
} from '@/db/backup/restoreJson';
import { validateBackup, type RestoreRejection } from '@/db/backup/validateBackup';
import type { BackupRows, DataCounts, Profile } from '@/db/types';
import { getDiagnostics } from '@/diagnostics/recorder';
import { isAppError, type ErrorCode } from '@/errors/codes';
import { en } from '@/i18n/en';
import type { PickedDocument } from '@/platform/types';
import { log } from '@/platform/log';
import type { StepUpAction } from '@/state/types';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/primitives/Button';
import { HoldButton } from '@/ui/primitives/HoldButton';
import { Text } from '@/ui/primitives/Text';
import { appVersion } from '../appVersion';
import { StepUpChallenge } from '../gate/StepUpChallenge';
import { useServices } from '../services';

type Tool = 'restore' | 'reset' | 'deleteAll';
const STEP_UP: Record<Tool, StepUpAction> = { restore: 'restore', reset: 'reset', deleteAll: 'delete_all' };

type Phase =
  | { kind: 'idle' }
  | { kind: 'challenge'; tool: Tool }
  | { kind: 'choose'; tool: 'reset'; profiles: Profile[] }
  | { kind: 'confirm'; tool: 'restore'; rows: BackupRows; counts: DataCounts }
  | { kind: 'confirm'; tool: 'reset'; profile: Profile; games: number }
  | { kind: 'confirm'; tool: 'deleteAll'; counts: DataCounts }
  | { kind: 'working' }
  | { kind: 'done'; message: string }
  | { kind: 'error'; message: string };

export function DataTools({ random }: { random?: () => number }) {
  const t = useTheme();
  const { repos, appStore, platform, wallClock } = useServices();
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [undoAt, setUndoAt] = useState<number | null>(null);

  const deps: RestoreDeps = {
    repos,
    undoFiles: platform.undoFiles,
    wallClock,
    appVersion: appVersion(),
    clearDiagnostics: async () => void (await getDiagnostics()?.log.clear()),
  };

  const refreshUndo = useCallback(async () => {
    const cur = await currentUndo({ undoFiles: platform.undoFiles, wallClock }).catch(() => null);
    setUndoAt(cur?.createdAt ?? null);
  }, [platform.undoFiles, wallClock]);
  useEffect(() => {
    let live = true;
    void currentUndo({ undoFiles: platform.undoFiles, wallClock })
      .catch(() => null)
      .then((cur) => {
        if (live) setUndoAt(cur?.createdAt ?? null);
      });
    return () => {
      live = false;
    };
  }, [platform.undoFiles, wallClock]);

  const fail = (e: unknown) => {
    const code: ErrorCode = isAppError(e) ? e.code : 'DB_WRITE_FAILED';
    log('error', code);
    setPhase({ kind: 'error', message: code === 'UNDO_WRITE_FAILED' ? en.dataTools.undoSaveFailed : en.dataTools.failed });
  };

  const cancel = (tool?: Tool) => {
    if (tool) appStore.getState().consumeStepUp(STEP_UP[tool]);
    setPhase({ kind: 'idle' });
  };

  /** After the challenge: Restore picks and validates a file; Reset lists the children; Delete all counts. */
  async function afterChallenge(tool: Tool) {
    try {
      if (tool === 'restore') {
        setPhase({ kind: 'working' });
        await pickAndPreview();
      } else if (tool === 'reset') {
        const profiles = await repos.profiles.list();
        setPhase({ kind: 'choose', tool: 'reset', profiles });
      } else {
        setPhase({ kind: 'confirm', tool: 'deleteAll', counts: await repos.backup.counts() });
      }
    } catch (e) {
      appStore.getState().consumeStepUp(STEP_UP[tool]);
      fail(e);
    }
  }

  async function pickAndPreview() {
    let doc: PickedDocument | null = null;
    try {
      doc = await platform.documentPicker.pickJson();
      if (doc === null) {
        log('warn', 'PICKER_CANCELLED');
        cancel('restore');
        return;
      }
      const read = await platform.documentPicker.readText(doc, LIMITS.maxFileBytes);
      if (!read.ok) return restoreError('RESTORE_TOO_LARGE');
      const checked = validateBackup(read.text);
      if (!checked.ok) return restoreError(checked.reason);
      setPhase({ kind: 'confirm', tool: 'restore', rows: checked.rows, counts: checked.counts });
    } catch (e) {
      appStore.getState().consumeStepUp('restore');
      const code: ErrorCode = isAppError(e) ? e.code : 'RESTORE_READ_FAILED';
      log('error', code);
      const known = en.dataTools.restoreErrors as Record<string, string>;
      setPhase({ kind: 'error', message: known[code] ?? en.dataTools.restoreErrors.RESTORE_READ_FAILED });
    } finally {
      // The cached copy of the picked file never outlives the read (§13).
      if (doc) await platform.documentPicker.discard(doc).catch(() => undefined);
    }
  }

  function restoreError(reason: RestoreRejection) {
    appStore.getState().consumeStepUp('restore');
    log('warn', reason);
    setPhase({ kind: 'error', message: en.dataTools.restoreErrors[reason] });
  }

  /** After the household's active profile or onboarding state changed, point the app at what is there. */
  async function resync() {
    const last = await repos.settings.get('last_profile_id');
    appStore.getState().setActiveProfile(last);
    await refreshUndo();
  }

  async function execute(tool: Tool, run: () => Promise<void>, message: string, goHome = false) {
    // One pass allows one action: the grant is consumed before any work starts.
    if (!appStore.getState().consumeStepUp(STEP_UP[tool])) {
      setPhase({ kind: 'idle' });
      return;
    }
    setPhase({ kind: 'working' });
    try {
      await run();
      await resync();
      if (goHome) {
        appStore.getState().lock();
        router.replace('/');
        return;
      }
      setPhase({ kind: 'done', message });
    } catch (e) {
      fail(e);
    }
  }

  async function undo() {
    setPhase({ kind: 'working' });
    try {
      const r = await undoLastChange(deps);
      if (!r.ok) {
        await refreshUndo();
        setPhase({ kind: 'error', message: r.reason === 'none' ? en.dataTools.undoUnavailable : en.dataTools.undoFailed });
        return;
      }
      await resync();
      setPhase({ kind: 'done', message: en.dataTools.undone });
    } catch (e) {
      fail(e);
    }
  }

  const gap = { gap: t.spacing.md };

  if (phase.kind === 'challenge') {
    const tool = phase.tool;
    return (
      <View style={gap}>
        <Text tone="textMuted">{en.dataTools.challengeHint}</Text>
        <StepUpChallenge
          action={STEP_UP[tool]}
          store={appStore}
          random={random}
          onPassed={() => void afterChallenge(tool)}
          onCancel={() => setPhase({ kind: 'idle' })}
        />
      </View>
    );
  }

  if (phase.kind === 'choose') {
    return (
      <View style={gap}>
        <Text variant="strong">{en.dataTools.resetPick}</Text>
        {phase.profiles.map((p) => (
          <Button
            key={p.id}
            label={p.nickname}
            onPress={() =>
              void repos.backup
                .counts(p.id)
                .then((c) => setPhase({ kind: 'confirm', tool: 'reset', profile: p, games: c.games }))
                .catch(fail)
            }
          />
        ))}
        <Button label={en.dataTools.cancel} variant="quiet" onPress={() => cancel('reset')} />
      </View>
    );
  }

  if (phase.kind === 'confirm') {
    if (phase.tool === 'restore') {
      const { rows, counts } = phase;
      return (
        <View style={gap} testID="restore-preview">
          <Text variant="title" accessibilityRole="header">
            {en.dataTools.previewTitle}
          </Text>
          <Text testID="restore-counts">{en.dataTools.preview(counts.profiles, counts.games, counts.attempts)}</Text>
          <Text tone="textMuted">{en.dataTools.undoPromise}</Text>
          <HoldButton
            label={en.dataTools.holdRestore}
            testID="hold-restore"
            onConfirm={() =>
              void execute('restore', async () => void (await restoreRows(deps, rows)), en.dataTools.restored)
            }
          />
          <Button label={en.dataTools.cancel} variant="quiet" onPress={() => cancel('restore')} />
        </View>
      );
    }
    if (phase.tool === 'reset') {
      const { profile, games } = phase;
      return (
        <View style={gap}>
          <Text testID="reset-consequence">{en.dataTools.resetConsequence(profile.nickname, games)}</Text>
          <HoldButton
            label={en.dataTools.holdReset}
            testID="hold-reset"
            onConfirm={() => void execute('reset', () => resetProgress(deps, profile.id), en.dataTools.resetDone)}
          />
          <Button label={en.dataTools.cancel} variant="quiet" onPress={() => cancel('reset')} />
        </View>
      );
    }
    const { counts } = phase;
    return (
      <View style={gap}>
        <Text testID="delete-consequence">{en.dataTools.deleteAllConsequence(counts.profiles, counts.games)}</Text>
        <HoldButton
          label={en.dataTools.holdDelete}
          testID="hold-delete-all"
          onConfirm={() => void execute('deleteAll', () => deleteAllData(deps), en.dataTools.deleteDone, true)}
        />
        <Button label={en.dataTools.cancel} variant="quiet" onPress={() => cancel('deleteAll')} />
      </View>
    );
  }

  const busy = phase.kind === 'working';
  return (
    <View style={gap}>
      <Text tone="textMuted">{en.dataTools.restoreNote}</Text>
      <Button label={en.dataTools.restore} disabled={busy} onPress={() => setPhase({ kind: 'challenge', tool: 'restore' })} testID="restore-button" />
      <Text tone="textMuted">{en.dataTools.resetNote}</Text>
      <Button label={en.dataTools.reset} disabled={busy} onPress={() => setPhase({ kind: 'challenge', tool: 'reset' })} testID="reset-button" />
      <Text tone="textMuted">{en.dataTools.deleteAllNote}</Text>
      <Button label={en.dataTools.deleteAll} disabled={busy} onPress={() => setPhase({ kind: 'challenge', tool: 'deleteAll' })} testID="delete-all-button" />
      {undoAt !== null ? (
        <>
          <Text tone="textMuted">{en.dataTools.undoNote}</Text>
          <Button label={en.dataTools.undo} variant="primary" disabled={busy} onPress={() => void undo()} testID="undo-button" />
        </>
      ) : null}
      {busy ? (
        <Text accessibilityLiveRegion="polite" testID="data-working">
          {en.dataTools.working}
        </Text>
      ) : null}
      {phase.kind === 'done' ? (
        <Text testID="data-done" accessibilityLiveRegion="polite">
          {phase.message}
        </Text>
      ) : null}
      {phase.kind === 'error' ? (
        <Text testID="data-error" accessibilityRole="alert">
          {phase.message}
        </Text>
      ) : null}
    </View>
  );
}
