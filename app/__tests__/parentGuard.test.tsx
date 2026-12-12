import { act, render, screen } from '@testing-library/react-native';
import { FakeWallClock } from '../../test/fakes/clock';
import { FakeAppState } from '../../test/fakes/platform';
import { createInMemoryRepos } from '../../test/fakes/repos';
import { createServices, ServicesProvider, type Services } from '@/features/services';
import { bindGateToAppState } from '@/state/appStore';
import ParentLayout from '../parent/_layout';

let mockPathname = '/parent/settings';
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  const { useEffect } = jest.requireActual('react');
  return {
    Redirect: ({ href }: { href: unknown }) => <Text testID="redirect">{JSON.stringify(href)}</Text>,
    Stack: () => <Text testID="children">parent children</Text>,
    usePathname: () => mockPathname,
    useFocusEffect: (cb: () => void | (() => void)) => useEffect(cb, [cb]),
  };
});

let services: Services;
let wallClock: FakeWallClock;

const renderLayout = () =>
  render(
    <ServicesProvider services={services}>
      <ParentLayout />
    </ServicesProvider>,
  );

beforeEach(() => {
  mockPathname = '/parent/settings';
  jest.useFakeTimers();
  wallClock = new FakeWallClock();
  wallClock.set(10_000_000);
  services = createServices(createInMemoryRepos({ wallClock }), wallClock);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('parent route guard (A15, A39)', () => {
  it('locked: redirects to the gate with returnTo set to the current parent path', async () => {
    await renderLayout();
    expect(JSON.parse(screen.getByTestId('redirect').props.children)).toEqual({
      pathname: '/gate',
      params: { returnTo: '/parent/settings' },
    });
    expect(screen.queryByTestId('children')).toBeNull();
  });

  it('unlocked: renders the parent screens', async () => {
    await services.appStore.getState().unlockGate();
    await renderLayout();
    expect(screen.getByTestId('children')).toBeTruthy();
    expect(screen.queryByTestId('redirect')).toBeNull();
  });

  it('redirects once the 5-minute idle timeout passes', async () => {
    await services.appStore.getState().unlockGate();
    await renderLayout();
    expect(screen.getByTestId('children')).toBeTruthy();
    await act(async () => {
      wallClock.advance(300_001);
      jest.advanceTimersByTime(300_100);
    });
    expect(screen.getByTestId('redirect')).toBeTruthy();
    expect(services.appStore.getState().isUnlocked()).toBe(false);
  });

  it('AppState background (bound at startup) locks and redirects', async () => {
    const appState = new FakeAppState();
    const unbind = bindGateToAppState(services.appStore, appState);
    await services.appStore.getState().unlockGate();
    await renderLayout();
    await act(async () => {
      appState.emit('background');
    });
    unbind();
    expect(screen.getByTestId('redirect')).toBeTruthy();
    expect(screen.queryByTestId('children')).toBeNull();
  });

  it('leaving /parent for the child area locks, so Back lands on the gate (theme picker)', async () => {
    mockPathname = '/parent/profiles/1';
    await services.appStore.getState().unlockGate();
    const view = await renderLayout();
    expect(screen.getByTestId('children')).toBeTruthy();
    // Edit -> Change look pushes the picker.
    mockPathname = '/child/1/themes';
    await view.rerender(
      <ServicesProvider services={services}>
        <ParentLayout />
      </ServicesProvider>,
    );
    expect(services.appStore.getState().isUnlocked()).toBe(false);
    expect(screen.queryByTestId('redirect')).toBeNull();
    // Back from the picker.
    mockPathname = '/parent/profiles/1';
    await view.rerender(
      <ServicesProvider services={services}>
        <ParentLayout />
      </ServicesProvider>,
    );
    expect(JSON.parse(screen.getByTestId('redirect').props.children)).toEqual({
      pathname: '/gate',
      params: { returnTo: '/parent/profiles/1' },
    });
  });
});
