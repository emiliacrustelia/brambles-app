// Data screen export (PLAN §8.2, A39, A43): unreachable without the six-digit step-up challenge,
// one pass allows one export, the file is shared from the cache folder and deleted afterwards.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { FakeWallClock } from '../../test/fakes/clock';
import { createFakePlatform } from '../../test/fakes/platform';
import { createInMemoryRepos } from '../../test/fakes/repos';
import { createServices, ServicesProvider, type Services } from '@/features/services';
import { ExportSection } from '@/features/data/ExportSection';
import { en } from '@/i18n/en';
import DataScreen from '../parent/data';
import ParentDashboard from '../parent/index';

jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
    useFocusEffect: (cb: () => void | (() => void)) => useEffect(cb, [cb]),
  };
});
const mockRouter = (jest.requireMock('expo-router') as { router: Record<'push', jest.Mock> }).router;

let services: Services;
let platform: ReturnType<typeof createFakePlatform>;

beforeEach(() => {
  jest.clearAllMocks();
  const wallClock = new FakeWallClock();
  wallClock.set(Date.UTC(2026, 11, 11, 9, 0, 0));
  platform = createFakePlatform();
  services = createServices(createInMemoryRepos({ wallClock }), wallClock, { ...platform, wallClock });
});

const renderWith = (ui: React.ReactElement) => render(<ServicesProvider services={services}>{ui}</ServicesProvider>);

// Distinct values every call, as in the gate tests: the first six-digit challenge is 100000.
function sequence() {
  let n = 0;
  return () => (n++ * 0.1) % 1;
}

async function solve(digits: string) {
  await act(async () => {}); // let the challenge load the persisted cooldown (keypad is off until then)
  for (const d of digits) await fireEvent.press(screen.getByLabelText(d));
  await fireEvent.press(screen.getByLabelText('Check answer'));
}

describe('Data export', () => {
  it('shows the notice and does nothing until the challenge is solved', async () => {
    await renderWith(<ExportSection random={sequence()} />);
    expect(screen.getByText(en.backup.notice)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(en.backup.exportJson));
    expect(screen.getByTestId('challenge-words')).toBeTruthy();
    expect(platform.share.files.size).toBe(0);
    expect(platform.share.shared).toHaveLength(0);
    await solve('123456'); // wrong
    expect(platform.share.shared).toHaveLength(0);
    expect(services.appStore.getState().stepUp).toBeNull();
  });

  it('a correct challenge exports once, shares from the cache and deletes the file', async () => {
    await renderWith(<ExportSection random={sequence()} />);
    await fireEvent.press(screen.getByLabelText(en.backup.exportJson));
    await solve('100000');
    await waitFor(() => expect(screen.getByTestId('export-done')).toBeTruthy());
    expect(platform.share.shared).toHaveLength(1);
    expect(platform.share.shared[0].uri).toBe('file:///cache/exports/mathfacts-backup-2026-12-11.json');
    expect(platform.share.files.size).toBe(0);
    // The grant was consumed: a second export needs a new challenge.
    expect(services.appStore.getState().stepUp).toBeNull();
    await fireEvent.press(screen.getByLabelText(en.backup.exportJson));
    expect(screen.getByTestId('challenge-words')).toBeTruthy();
    expect(platform.share.shared).toHaveLength(1);
  });

  it('shows a calm failure and shares nothing when the write fails', async () => {
    platform.share.failNextWrite = true;
    await renderWith(<ExportSection random={sequence()} />);
    await fireEvent.press(screen.getByLabelText(en.backup.exportJson));
    await solve('100000');
    await waitFor(() => expect(screen.getByTestId('export-failed')).toBeTruthy());
    expect(platform.share.shared).toHaveLength(0);
  });

  it('the Data screen renders the export section, and the dashboard has a Data row', async () => {
    await renderWith(<DataScreen />);
    expect(screen.getByLabelText(en.backup.exportJson)).toBeTruthy();
    await screen.unmount();
    await renderWith(<ParentDashboard />);
    await waitFor(() => expect(screen.getByLabelText(en.parent.data)).toBeTruthy());
    await fireEvent.press(screen.getByLabelText(en.parent.data));
    expect(mockRouter.push).toHaveBeenCalledWith('/parent/data');
  });
});
