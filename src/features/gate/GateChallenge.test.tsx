import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { FakeWallClock } from '../../../test/fakes/clock';
import { createInMemoryRepos } from '../../../test/fakes/repos';
import { createAppStore } from '@/state/appStore';
import { GateChallenge } from './GateChallenge';
import { StepUpChallenge } from './StepUpChallenge';

function setup() {
  const wallClock = new FakeWallClock();
  wallClock.set(5_000_000);
  const repos = createInMemoryRepos({ wallClock });
  const store = createAppStore({ wallClock, settings: repos.settings });
  let n = 0;
  // Distinct values every call: 1000, 1900, 2800, ...
  const random = () => (n++ * 0.1) % 1;
  return { wallClock, repos, store, random };
}

async function typeAndCheck(digits: string) {
  for (const d of digits) await fireEvent.press(screen.getByLabelText(d));
  await fireEvent.press(screen.getByLabelText('Check answer'));
}

function currentWords() {
  return screen.getByTestId('challenge-words').props.children as string;
}

describe('Gate screen behaviour (A15, A39)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('shows the number in words and calls onSuccess on a correct entry', async () => {
    const { store, random } = setup();
    const onSuccess = jest.fn();
    await render(<GateChallenge kind="gate" store={store} random={random} onSuccess={onSuccess} onCancel={jest.fn()} />);
    expect(currentWords()).toBe('one thousand');
    await typeAndCheck('1000');
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it('a wrong entry gives a fresh challenge and records a miss', async () => {
    const { store, random } = setup();
    const onSuccess = jest.fn();
    await render(<GateChallenge kind="gate" store={store} random={random} onSuccess={onSuccess} onCancel={jest.fn()} />);
    const before = currentWords();
    await typeAndCheck('9999');
    expect(onSuccess).not.toHaveBeenCalled();
    expect(currentWords()).not.toBe(before);
    expect(store.getState().cooldown.failures.misses).toBe(1);
  });

  it('three wrong entries lock the keypad with a visible countdown that ticks', async () => {
    const { store, random, wallClock } = setup();
    await render(<GateChallenge kind="gate" store={store} random={random} onSuccess={jest.fn()} onCancel={jest.fn()} />);
    for (let i = 0; i < 3; i++) await typeAndCheck('1');
    expect(screen.getByTestId('gate-cooldown').props.children).toContain('0:30');
    expect(screen.getByLabelText('5').props.accessibilityState.disabled).toBe(true);

    wallClock.advance(10_000);
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId('gate-cooldown').props.children).toContain('0:20');

    wallClock.advance(20_000);
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.queryByTestId('gate-cooldown')).toBeNull();
    expect(screen.getByLabelText('5').props.accessibilityState.disabled).toBe(false);
  });

  it('a cooldown from before a restart is shown on mount', async () => {
    const { store, repos, wallClock, random } = setup();
    for (let i = 0; i < 3; i++) await store.getState().recordGateFailure();
    wallClock.advance(5_000);
    const restarted = createAppStore({ wallClock, settings: repos.settings });
    await render(
      <GateChallenge kind="gate" store={restarted} random={random} onSuccess={jest.fn()} onCancel={jest.fn()} />,
    );
    expect(screen.getByTestId('gate-cooldown').props.children).toContain('0:25');
  });

  it('the keypad stays off, labelled Loading, until the saved cooldown is read', async () => {
    const { store, repos, wallClock, random } = setup();
    for (let i = 0; i < 3; i++) await store.getState().recordGateFailure();
    let release: () => void = () => {};
    const gateOpen = new Promise<void>((r) => (release = r));
    const slow = {
      ...repos.settings,
      get: async (k: never) => {
        await gateOpen;
        return repos.settings.get(k);
      },
    } as typeof repos.settings;
    const restarted = createAppStore({ wallClock, settings: slow });
    await render(
      <GateChallenge kind="gate" store={restarted} random={random} onSuccess={jest.fn()} onCancel={jest.fn()} />,
    );
    expect(screen.getByTestId('gate-loading')).toBeTruthy();
    expect(screen.getByLabelText('5').props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByLabelText('5'));
    expect(screen.getByTestId('gate-entry').props.children).toBe('');
    await act(async () => {
      release();
    });
    expect(screen.queryByTestId('gate-loading')).toBeNull();
    // The saved escalation survived: still inside the first lockout.
    expect(screen.getByTestId('gate-cooldown').props.children).toContain('0:30');
    expect((await repos.settings.get('gate_failures'))?.lockouts).toBe(1);
  });

  it('Cancel calls onCancel', async () => {
    const { store } = setup();
    const onCancel = jest.fn();
    await render(<GateChallenge kind="gate" store={store} onSuccess={jest.fn()} onCancel={onCancel} />);
    await fireEvent.press(screen.getByLabelText('Cancel'));
    expect(onCancel).toHaveBeenCalled();
  });
});

describe('Step-up challenge (A39)', () => {
  it('asks a six-digit number even when the gate is unlocked, and grants that one action once', async () => {
    const { store, random } = setup();
    await store.getState().unlockGate();
    expect(store.getState().isUnlocked()).toBe(true);
    const onPassed = jest.fn();
    await render(
      <StepUpChallenge action="delete_profile" store={store} random={random} onPassed={onPassed} onCancel={jest.fn()} />,
    );
    // random 0 -> 100000
    expect(currentWords()).toBe('one hundred thousand');
    await typeAndCheck('100000');
    expect(onPassed).toHaveBeenCalledTimes(1);
    expect(store.getState().consumeStepUp('reset')).toBe(false);
    expect(store.getState().consumeStepUp('delete_profile')).toBe(true);
    expect(store.getState().consumeStepUp('delete_profile')).toBe(false);
  });

  it('a wrong six-digit entry grants nothing', async () => {
    const { store, random } = setup();
    const onPassed = jest.fn();
    await render(
      <StepUpChallenge action="export" store={store} random={random} onPassed={onPassed} onCancel={jest.fn()} />,
    );
    await typeAndCheck('123456');
    expect(onPassed).not.toHaveBeenCalled();
    expect(store.getState().stepUp).toBeNull();
  });
});
