// Parent Diagnostics screen and report (PLAN §6.13, A43): status line, exact payload, send through
// the share sheet with the cache file deleted after, clear, no marker in the report, and the
// parent layout redirecting to the gate when locked.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { FakeWallClock } from '../../../test/fakes/clock';
import { createFakePlatform } from '../../../test/fakes/platform';
import { createInMemoryRepos } from '../../../test/fakes/repos';
import { MARKERS } from '../../../test/diagnostics/markers';
import ParentLayout from '../../../app/parent/_layout';
import { createDiagnosticsLog, createMemoryStorage } from '@/diagnostics/log';
import { createDiagnostics, type Diagnostics } from '@/diagnostics/recorder';
import { buildReport, reportJson, sendReport } from '@/diagnostics/report';
import { currentBuild, currentDevice } from '@/diagnostics/environment';
import { AppError } from '@/errors/codes';
import { en } from '@/i18n/en';
import { setLogSink } from '@/platform/log';
import { createServices, ServicesProvider, type Services } from '../services';
import { DiagnosticsScreen, statusLine } from './DiagnosticsScreen';

jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  const { useEffect } = jest.requireActual('react');
  return {
    router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
    Redirect: ({ href }: { href: unknown }) => <Text testID="redirect">{JSON.stringify(href)}</Text>,
    Stack: () => <Text testID="children">parent children</Text>,
    usePathname: () => '/parent/diagnostics',
    useFocusEffect: (cb: () => void | (() => void)) => useEffect(cb, [cb]),
  };
});

// 2026-12-11 10:00 UTC
const NOW = Date.UTC(2026, 11, 11, 10, 0, 0);
let services: Services;
let platform: ReturnType<typeof createFakePlatform>;
let diag: Diagnostics;
let wallClock: FakeWallClock;

beforeEach(() => {
  wallClock = new FakeWallClock();
  wallClock.set(NOW);
  platform = createFakePlatform();
  services = createServices(createInMemoryRepos({ wallClock }), wallClock, { ...platform, wallClock });
  diag = createDiagnostics({ log: createDiagnosticsLog({ storage: async () => createMemoryStorage(), now: () => NOW }), now: () => NOW });
});

const renderScreen = () =>
  render(
    <ServicesProvider services={services}>
      <DiagnosticsScreen diagnostics={diag} />
    </ServicesProvider>,
  );

function record(n = 1) {
  for (let i = 0; i < n; i++) diag.recordError(new AppError('DB_WRITE_FULL'), { code: 'DB_WRITE_FULL', site: 'repo', source: 'adapter' });
}

describe('Diagnostics screen', () => {
  it('says nothing was recorded when the log is empty', async () => {
    await renderScreen();
    await waitFor(() => expect(screen.getByTestId('diagnostics-status').props.children).toBe(en.diagnostics.statusNone));
  });

  it('shows "N problems recorded since 11 December"', async () => {
    record();
    diag.recordCode('JS_UNCAUGHT', 'error', 'x');
    diag.recordCode('JS_UNCAUGHT', 'error', 'y');
    await renderScreen();
    await waitFor(() => expect(screen.getByTestId('diagnostics-status').props.children).toBe('3 problems recorded since 11 December'));
  });

  it('formats singular and the first-seen day', async () => {
    record();
    const report = await buildReport(diag, NOW, currentBuild(), currentDevice());
    expect(statusLine(report)).toBe('1 problem recorded since 11 December');
  });

  it('view details shows the exact payload that a report contains', async () => {
    record();
    await renderScreen();
    await waitFor(() => expect(screen.getByLabelText(en.diagnostics.viewDetails)).toBeTruthy());
    await fireEvent.press(screen.getByLabelText(en.diagnostics.viewDetails));
    const shown = screen.getByTestId('diagnostics-payload').props.children as string;
    expect(JSON.parse(shown).events[0]).toMatchObject({ code: 'DB_WRITE_FULL', count: 1 });
    await fireEvent.press(screen.getByLabelText(en.diagnostics.send));
    await waitFor(() => expect(screen.getByTestId('diagnostics-sent')).toBeTruthy());
    expect(platform.share.shared[0]).toBeDefined();
  });

  it('send writes to the cache, opens the share sheet and deletes the file afterwards', async () => {
    record();
    await renderScreen();
    await waitFor(() => expect(screen.getByLabelText(en.diagnostics.send).props.accessibilityState.disabled).toBe(false));
    await fireEvent.press(screen.getByLabelText(en.diagnostics.send));
    await waitFor(() => expect(screen.getByTestId('diagnostics-sent')).toBeTruthy());
    expect(platform.share.shared).toHaveLength(1);
    expect(platform.share.shared[0].uri).toBe('file:///cache/exports/mathfacts-diagnostics-2026-12-11.json');
    expect(platform.share.shared[0].mimeType).toBe('application/json');
    expect(platform.share.files.size).toBe(0);
  });

  it('shows a calm failure and leaves no file when writing fails', async () => {
    record();
    const restore = setLogSink(() => undefined);
    platform.share.failNextWrite = true;
    await renderScreen();
    await waitFor(() => expect(screen.getByLabelText(en.diagnostics.send).props.accessibilityState.disabled).toBe(false));
    await fireEvent.press(screen.getByLabelText(en.diagnostics.send));
    await waitFor(() => expect(screen.getByTestId('diagnostics-failed')).toBeTruthy());
    restore();
    expect(platform.share.shared).toHaveLength(0);
    expect(platform.share.files.size).toBe(0);
  });

  it('Clear diagnostics empties the log', async () => {
    record(2);
    await renderScreen();
    await waitFor(() => expect(screen.getByTestId('diagnostics-status').props.children).toMatch(/2 problems/));
    await fireEvent.press(screen.getByLabelText(en.diagnostics.clear));
    await waitFor(() => expect(screen.getByTestId('diagnostics-cleared')).toBeTruthy());
    await waitFor(() => expect(screen.getByTestId('diagnostics-status').props.children).toBe(en.diagnostics.statusNone));
    expect((await diag.log.snapshot()).events).toEqual([]);
  });
});

describe('report contents', () => {
  it('contains no marker even when the database is full of marker nicknames and errors quote them', async () => {
    for (const [i, m] of MARKERS.entries()) {
      // A profile and an error that carries the marker in message, stack, route and context.
      await services.repos.profiles.create({ nickname: `Kid${i}`, colour: 'slate', glyph: 'circle' }).catch(() => undefined);
      const err = new RangeError(`${m} answered ${m}`);
      err.stack = `RangeError: ${m}\n    at ${m} (/Users/${m}/app/index.bundle:3:4)\n    at ok (index.bundle:5:6)`;
      diag.recordError(err, { code: 'JS_UNCAUGHT', site: 'global', source: 'global', route: `/child/${m}/results` });
      (diag as { recordCode: (...a: unknown[]) => void }).recordCode('DB_INTEGRITY', 'error', m, { deviceName: m, permission: m }, `/x/${m}`);
    }
    const report = await buildReport(diag, NOW, currentBuild(), currentDevice());
    const json = reportJson(report);
    for (const m of MARKERS) expect(json).not.toContain(m);
    expect(report.counters.scrubbed).toBeGreaterThan(0);
    expect(report.events.length).toBeGreaterThan(0);
  });

  it('sendReport deletes the file even when sharing is unavailable', async () => {
    platform.share.available = false;
    await expect(sendReport(platform.share, '{}', NOW)).rejects.toMatchObject({ code: 'EXPORT_WRITE_FAILED' });
    expect(platform.share.files.size).toBe(0);
  });
});

describe('gate', () => {
  it('redirects to the gate when locked, with returnTo the diagnostics path', async () => {
    await render(
      <ServicesProvider services={services}>
        <ParentLayout />
      </ServicesProvider>,
    );
    expect(JSON.parse(screen.getByTestId('redirect').props.children)).toEqual({ pathname: '/gate', params: { returnTo: '/parent/diagnostics' } });
    await act(async () => {});
  });
});
