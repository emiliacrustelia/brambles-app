// Profile edit: Reset progress and Delete profile (PLAN §8.2 Profile add / edit, A39). Each asks
// the step-up challenge, then a 3 s hold-to-confirm that names the consequence ("Deletes Maya's 42
// games. This can't be undone."), then writes the undo snapshot and acts (restoreJson.ts). One
// pass allows one action; cancelling returns the grant.
import { useState } from 'react';
import { View } from 'react-native';
import { deleteProfile, resetProgress, type RestoreDeps } from '@/db/backup/restoreJson';
import type { Profile } from '@/db/types';
import { isAppError } from '@/errors/codes';
import { en } from '@/i18n/en';
import { log } from '@/platform/log';
import type { StepUpAction } from '@/state/types';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/primitives/Button';
import { HoldButton } from '@/ui/primitives/HoldButton';
import { Text } from '@/ui/primitives/Text';
import { appVersion } from '../appVersion';
import { StepUpChallenge } from '../gate/StepUpChallenge';
import { useServices } from '../services';

type Kind = 'reset' | 'delete';
const STEP_UP: Record<Kind, StepUpAction> = { reset: 'reset', delete: 'delete_profile' };
type Phase =
  | { kind: 'idle' }
  | { kind: 'challenge'; action: Kind }
  | { kind: 'confirm'; action: Kind; games: number }
  | { kind: 'working' }
  | { kind: 'done' }
  | { kind: 'error'; message: string };

export interface ProfileDangerProps {
  readonly profile: Profile;
  /** After a delete: leave the edit screen. */
  readonly onDeleted: () => void;
  readonly random?: () => number;
}

export function ProfileDanger({ profile, onDeleted, random }: ProfileDangerProps) {
  const t = useTheme();
  const { repos, appStore, platform, wallClock } = useServices();
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });

  const deps: RestoreDeps = { repos, undoFiles: platform.undoFiles, wallClock, appVersion: appVersion() };

  const cancel = (action: Kind) => {
    appStore.getState().consumeStepUp(STEP_UP[action]);
    setPhase({ kind: 'idle' });
  };

  async function afterChallenge(action: Kind) {
    try {
      const counts = await repos.backup.counts(profile.id);
      setPhase({ kind: 'confirm', action, games: counts.games });
    } catch {
      appStore.getState().consumeStepUp(STEP_UP[action]);
      setPhase({ kind: 'error', message: en.dataTools.failed });
    }
  }

  async function run(action: Kind) {
    if (!appStore.getState().consumeStepUp(STEP_UP[action])) {
      setPhase({ kind: 'idle' });
      return;
    }
    setPhase({ kind: 'working' });
    try {
      if (action === 'reset') {
        await resetProgress(deps, profile.id);
        setPhase({ kind: 'done' });
        return;
      }
      await deleteProfile(deps, profile.id);
      if (appStore.getState().activeProfileId === profile.id) appStore.getState().setActiveProfile(null);
      onDeleted();
    } catch (e) {
      const code = isAppError(e) ? e.code : 'DB_WRITE_FAILED';
      log('error', code);
      setPhase({ kind: 'error', message: code === 'UNDO_WRITE_FAILED' ? en.dataTools.undoSaveFailed : en.dataTools.failed });
    }
  }

  const gap = { gap: t.spacing.md };

  if (phase.kind === 'challenge') {
    const action = phase.action;
    return (
      <View style={gap}>
        <Text tone="textMuted">{en.dataTools.challengeHint}</Text>
        <StepUpChallenge
          action={STEP_UP[action]}
          store={appStore}
          random={random}
          onPassed={() => void afterChallenge(action)}
          onCancel={() => setPhase({ kind: 'idle' })}
        />
      </View>
    );
  }

  if (phase.kind === 'confirm') {
    const { action, games } = phase;
    const line =
      action === 'reset'
        ? en.dataTools.resetConsequence(profile.nickname, games)
        : en.dataTools.deleteConsequence(profile.nickname, games);
    return (
      <View style={gap}>
        <Text testID="danger-consequence">{line}</Text>
        <HoldButton
          label={action === 'reset' ? en.profileDanger.holdReset : en.profileDanger.holdDelete}
          testID="danger-hold"
          onConfirm={() => void run(action)}
        />
        <Button label={en.dataTools.cancel} variant="quiet" onPress={() => cancel(action)} />
      </View>
    );
  }

  return (
    <View style={gap}>
      <Button label={en.profileDanger.reset} disabled={phase.kind === 'working'} onPress={() => setPhase({ kind: 'challenge', action: 'reset' })} testID="reset-progress" />
      <Button label={en.profileDanger.delete} disabled={phase.kind === 'working'} onPress={() => setPhase({ kind: 'challenge', action: 'delete' })} testID="delete-profile" />
      {phase.kind === 'working' ? <Text accessibilityLiveRegion="polite">{en.dataTools.working}</Text> : null}
      {phase.kind === 'done' ? <Text testID="danger-done" accessibilityLiveRegion="polite">{en.dataTools.resetDone}</Text> : null}
      {phase.kind === 'error' ? <Text testID="danger-error" accessibilityRole="alert">{phase.message}</Text> : null}
    </View>
  );
}
