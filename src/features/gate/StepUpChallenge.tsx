// Step-up (A39): a fresh six-digit challenge before one destructive or exporting action, even
// when the gate is unlocked. Passing it grants exactly that action once (consumeStepUp).
import type { StepUpAction } from '@/state/types';
import type { AppStoreApi } from '@/state/appStore';
import { GateChallenge } from './GateChallenge';

export interface StepUpChallengeProps {
  action: StepUpAction;
  store: AppStoreApi;
  onPassed: () => void;
  onCancel: () => void;
  random?: () => number;
}

export function StepUpChallenge({ action, store, onPassed, onCancel, random }: StepUpChallengeProps) {
  return (
    <GateChallenge
      kind="stepUp"
      store={store}
      random={random}
      onCancel={onCancel}
      onSuccess={() => {
        store.getState().grantStepUp(action);
        onPassed();
      }}
    />
  );
}

export const STEP_UP_ACTIONS: readonly StepUpAction[] = ['delete_all', 'restore', 'delete_profile', 'reset', 'export'];

export function parseStepUp(input: unknown): StepUpAction | null {
  return STEP_UP_ACTIONS.find((a) => a === input) ?? null;
}
