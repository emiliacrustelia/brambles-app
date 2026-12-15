// The app's own share sheet and document picker do not lock the parental gate (developer decision
// 2026-12-13, A15, §6.6). On Android both are separate activities, so the app goes to 'background'
// while they show; the gate used to lock and the parent came back to the gate instead of "export
// done" or the restore preview. Leaving the app from anywhere else still locks, as before.
// Android order is simulated: the call settles first (onActivityResult runs before onResume), then
// AppState reports 'active'.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { FakeWallClock } from '../../test/fakes/clock';
import { createFakePlatform } from '../../test/fakes/platform';
import { createInMemoryRepos } from '../../test/fakes/repos';
import { toBackupFile } from '@/db/backup/snapshot';
import { createDiagnosticsLog, createMemoryStorage } from '@/diagnostics/log';
import { createDiagnostics, type Diagnostics } from '@/diagnostics/recorder';
import { CsvSection } from '@/features/data/CsvSection';
import { DataTools } from '@/features/data/DataTools';
import { ExportSection } from '@/features/data/ExportSection';
import { DiagnosticsScreen } from '@/features/diagnostics/DiagnosticsScreen';
import { createServices, ServicesProvider, type Services } from '@/features/services';
import { en } from '@/i18n/en';
import { EXTERNAL_SHEET_RETURN_GRACE_MS, bindGateToAppState } from '@/state/appStore';
import ParentLayout from '../parent/_layout';

jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  const { useEffect } = jest.requireActual('react');
  return {
    router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
    Redirect: ({ href }: { href: unknown }) => <Text testID="redirect">{JSON.stringify(href)}</Text>,
    Stack: () => <Text testID="children">parent children</Text>,
    usePathname: () => '/parent/data',
    useFocusEffect: (cb: () => void | (() => void)) => useEffect(cb, [cb]),
  };
});

const NOW = Date.UTC(2026, 11, 13, 9, 0, 0);
let services: Services;
let platform: ReturnType<typeof createFakePlatform>;
let wallClock: FakeWallClock;
let unbind: () => void;

beforeEach(async () => {
  jest.clearAllMocks();
  wallClock = new FakeWallClock();
  wallClock.set(NOW);
  platform = createFakePlatform();
  services = createServices(createInMemoryRepos({ wallClock }), wallClock, { ...platform, wallClock });
  await services.repos.profiles.create({ nickname: 'Maya', colour: 'slate', glyph: 'circle' });
  // As startup binds it on Android (AppStartup: sheetsLeaveForeground = Platform.OS === 'android').
  unbind = bindGateToAppState(services.appStore, platform.appState, { wallClock, sheetsLeaveForeground: true });
  await services.appStore.getState().unlockGate();
});

afterEach(() => unbind());

/** The parent layout (the gate guard) with one Data or Diagnostics section, as on the device. */
const renderInParent = (ui: ReactElement) =>
  render(
    <ServicesProvider services={services}>
      <ParentLayout />
      {ui}
    </ServicesProvider>,
  );

/** The external activity: the app goes to the background; it comes back after the call settled. */
function androidSheet(returnAfterMs = 10) {
  return () => {
    platform.appState.emit('background');
    setTimeout(() => {
      wallClock.advance(returnAfterMs);
      platform.appState.emit('active');
    }, 0);
  };
}

async function solve(digits = '100000') {
  await act(async () => {}); // the challenge loads the persisted cooldown first
  for (const d of digits) await fireEvent.press(screen.getByLabelText(d));
  await fireEvent.press(screen.getByLabelText('Check answer'));
}

async function returned() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 5));
  });
}

function expectUnlockedHere() {
  expect(screen.queryByTestId('redirect')).toBeNull();
  expect(screen.getByTestId('children')).toBeTruthy();
  expect(services.appStore.getState().isUnlocked()).toBe(true);
}

describe('services wiring', () => {
  it('share and pick run inside the external-sheet window; the other adapter calls do not', async () => {
    const seen: number[] = [];
    const count = () => void seen.push(services.appStore.getState().externalSheets);
    platform.share.during = count;
    platform.documentPicker.during = count;
    await services.platform.share.shareFile('file:///cache/exports/x.json', { mimeType: 'application/json' });
    await services.platform.documentPicker.pickJson();
    expect(seen).toEqual([1, 1]);
    expect(services.appStore.getState().externalSheets).toBe(0);
    // Calls reach the injected adapters (their records and test controls stay in use).
    expect(platform.share.shared).toHaveLength(1);
    expect(platform.documentPicker.picks).toBe(1);
    const uri = await services.platform.share.writeExportFile('y.json', '{}');
    expect(platform.share.files.get(uri)).toBe('{}');
  });
});

describe('share sheet and document picker on Android keep the parent where they were', () => {
  it('regression: JSON export through the share chooser shows "export done", not the gate', async () => {
    platform.share.during = androidSheet();
    await renderInParent(<ExportSection random={() => 0} />);
    await fireEvent.press(screen.getByLabelText(en.backup.exportJson));
    await solve();
    await waitFor(() => expect(screen.getByTestId('export-done')).toBeTruthy());
    await returned();
    expect(platform.share.shared).toHaveLength(1);
    expect(platform.share.files.size).toBe(0); // still deleted after the sheet closed (A43)
    expectUnlockedHere();
    expect(screen.getByTestId('export-done')).toBeTruthy();
  });

  it('CSV export likewise', async () => {
    platform.share.during = androidSheet();
    await renderInParent(<CsvSection random={() => 0} />);
    await fireEvent.press(screen.getByLabelText(en.backup.exportCsv));
    await solve();
    await waitFor(() => expect(screen.getByTestId('csv-export-done')).toBeTruthy());
    await returned();
    expectUnlockedHere();
    expect(screen.getByTestId('csv-export-done')).toBeTruthy();
  });

  it('Restore: back from the document picker, the preview is shown and the gate stays open', async () => {
    const uri = 'file:///cache/picked.json';
    const rows = {
      profiles: [
        {
          id: 1,
          nickname: 'Ana',
          colour: 'sky',
          glyph: 'star',
          themePref: 'auto' as const,
          lightTheme: 'sunnySquares' as const,
          soundOn: false,
          hapticsOn: true,
          sortOrder: 0,
          createdAt: NOW,
        },
      ],
      gameCards: [],
      games: [],
      attempts: [],
      settings: { onboarding_done: true },
    };
    platform.documentPicker.next.push({ uri, size: null });
    platform.documentPicker.contents.set(uri, JSON.stringify(toBackupFile(rows, NOW, '0.4.0')));
    platform.documentPicker.during = androidSheet();
    await renderInParent(<DataTools random={() => 0} />);
    await fireEvent.press(screen.getByLabelText(en.dataTools.restore));
    await solve();
    await waitFor(() => expect(screen.getByTestId('restore-preview')).toBeTruthy());
    await returned();
    expectUnlockedHere();
    expect(screen.getByTestId('restore-preview')).toBeTruthy();
    // The step-up grant is still there for the hold-to-confirm (consumed only when Restore runs).
    expect(services.appStore.getState().stepUp).toBe('restore');
  });

  it('Diagnostics "Send a report" likewise', async () => {
    const diag: Diagnostics = createDiagnostics({
      log: createDiagnosticsLog({ storage: async () => createMemoryStorage(), now: () => NOW }),
      now: () => NOW,
    });
    platform.share.during = androidSheet();
    await renderInParent(<DiagnosticsScreen diagnostics={diag} />);
    await waitFor(() => expect(screen.getByLabelText(en.diagnostics.send).props.accessibilityState.disabled).toBe(false));
    await fireEvent.press(screen.getByLabelText(en.diagnostics.send));
    await waitFor(() => expect(screen.getByTestId('diagnostics-sent')).toBeTruthy());
    await returned();
    expectUnlockedHere();
  });

  it('Home from the Data screen (no sheet open) still locks and shows the gate', async () => {
    await renderInParent(<ExportSection random={() => 0} />);
    await act(async () => platform.appState.emit('background'));
    expect(screen.getByTestId('redirect')).toBeTruthy();
    expect(services.appStore.getState().isUnlocked()).toBe(false);
  });

  it('Home from the share sheet (back after the return grace) locks and shows the gate', async () => {
    platform.share.during = androidSheet(EXTERNAL_SHEET_RETURN_GRACE_MS + 1);
    await renderInParent(<ExportSection random={() => 0} />);
    await fireEvent.press(screen.getByLabelText(en.backup.exportJson));
    await solve();
    await returned();
    await waitFor(() => expect(screen.getByTestId('redirect')).toBeTruthy());
    expect(services.appStore.getState().isUnlocked()).toBe(false);
  });

  it('more than 5 minutes in the share sheet locks on return (A15 idle limit)', async () => {
    platform.share.during = () => {
      platform.appState.emit('background');
      wallClock.advance(300_001);
      setTimeout(() => platform.appState.emit('active'), 0);
    };
    await renderInParent(<ExportSection random={() => 0} />);
    await fireEvent.press(screen.getByLabelText(en.backup.exportJson));
    await solve();
    await returned();
    await waitFor(() => expect(screen.getByTestId('redirect')).toBeTruthy());
    expect(services.appStore.getState().gateUnlockedUntil).toBeNull();
  });
});
