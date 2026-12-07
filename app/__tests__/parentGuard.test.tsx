import { act, render, screen } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { FakeWallClock } from '../../test/fakes/clock';
import { createInMemoryRepos } from '../../test/fakes/repos';
import { createServices, setServices, type Services } from '@/features/_placeholders/services';
import ParentLayout from '../parent/_layout';

jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  const { useEffect } = jest.requireActual('react');
  return {
    Redirect: ({ href }: { href: unknown }) => <Text testID="redirect">{JSON.stringify(href)}</Text>,
    Stack: () => <Text testID="children">parent children</Text>,
    usePathname: () => '/parent/settings',
    useFocusEffect: (cb: () => void | (() => void)) => useEffect(cb, [cb]),
  };
});

let services: Services;
let wallClock: FakeWallClock;
let appStateListener: ((s: string) => void) | null;

beforeEach(() => {
  jest.useFakeTimers();
  wallClock = new FakeWallClock();
  wallClock.set(10_000_000);
  services = createServices(createInMemoryRepos({ wallClock }), wallClock);
  setServices(services);
  appStateListener = null;
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_t: string, l: (s: string) => void) => {
    appStateListener = l;
    return { remove: jest.fn() };
  }) as never);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  setServices(null);
});

describe('parent route guard (A15, A39)', () => {
  it('locked: redirects to the gate with returnTo set to the current parent path', async () => {
    await render(<ParentLayout />);
    expect(JSON.parse(screen.getByTestId('redirect').props.children)).toEqual({
      pathname: '/gate',
      params: { returnTo: '/parent/settings' },
    });
    expect(screen.queryByTestId('children')).toBeNull();
  });

  it('unlocked: renders the parent screens', async () => {
    await services.appStore.getState().unlockGate();
    await render(<ParentLayout />);
    expect(screen.getByTestId('children')).toBeTruthy();
    expect(screen.queryByTestId('redirect')).toBeNull();
  });

  it('redirects once the 5-minute idle timeout passes', async () => {
    await services.appStore.getState().unlockGate();
    await render(<ParentLayout />);
    expect(screen.getByTestId('children')).toBeTruthy();
    await act(async () => {
      wallClock.advance(300_001);
      jest.advanceTimersByTime(300_100);
    });
    expect(screen.getByTestId('redirect')).toBeTruthy();
    expect(services.appStore.getState().isUnlocked()).toBe(false);
  });

  it('AppState background locks and redirects', async () => {
    await services.appStore.getState().unlockGate();
    await render(<ParentLayout />);
    expect(appStateListener).not.toBeNull();
    await act(async () => {
      appStateListener?.('background');
    });
    expect(screen.getByTestId('redirect')).toBeTruthy();
    expect(screen.queryByTestId('children')).toBeNull();
  });
});
