import { router, useLocalSearchParams } from 'expo-router';
import { Screen } from '@/features/_placeholders/ui';
import { getServices } from '@/features/_placeholders/services';
import { GateChallenge } from '@/features/gate/GateChallenge';
import { validateReturnTo } from '@/features/gate/returnTo';
import { StepUpChallenge, parseStepUp } from '@/features/gate/StepUpChallenge';

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export default function Gate() {
  const params = useLocalSearchParams<{ returnTo?: string; stepUp?: string }>();
  const { appStore } = getServices();
  const stepUp = parseStepUp(params.stepUp);

  return (
    <Screen>
      {stepUp ? (
        <StepUpChallenge action={stepUp} store={appStore} onPassed={close} onCancel={close} />
      ) : (
        <GateChallenge
          kind="gate"
          store={appStore}
          onCancel={close}
          onSuccess={async () => {
            await appStore.getState().unlockGate();
            router.replace(validateReturnTo(params.returnTo) as never);
          }}
        />
      )}
    </Screen>
  );
}
