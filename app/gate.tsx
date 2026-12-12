import { router, useLocalSearchParams } from 'expo-router';
import { Screen } from '@/ui/primitives/Screen';
import { useServices } from '@/features/services';
import { GateChallenge } from '@/features/gate/GateChallenge';
import { validateReturnTo } from '@/features/gate/returnTo';
import { StepUpChallenge, parseStepUp } from '@/features/gate/StepUpChallenge';
export { RouteErrorBoundary as ErrorBoundary } from '@/diagnostics/RouteErrorBoundary';

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export default function Gate() {
  const params = useLocalSearchParams<{ returnTo?: string; stepUp?: string }>();
  const { appStore } = useServices();
  const stepUp = parseStepUp(params.stepUp);

  return (
    <Screen plain scroll>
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
