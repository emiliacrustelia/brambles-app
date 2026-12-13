// Parent Diagnostics screen and report (PLAN §6.13, A43): status line, exact payload, send through
// the share sheet with the cache file deleted after, clear, no marker in the report, and the
// parent layout redirecting to the gate when locked.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { FakeWallClock } from '../../../test/fakes/clock';
import { createFakePlatform } from '../../../test/fakes/platform';
import { createInMemoryRepos } from '../../../test/fakes/repos';
import { findMarkers } from '../../../test/diagnostics/markers';
import ParentLayout from '../../../app/parent/_layout';
import { createDiagnosticsLog, createMemoryStorage } from '@/diagnostics/log';
import { createDiagnostics, type Diagnostics } from '@/diagnostics/recorder';
import { buildReport, reportJson, sendReport } from '@/diagnostics/report';
import { currentBuild, currentDevice } from '@/diagnostics/environment';
import { AppError } from '@/errors/codes';
import { en } from '@/i18n/en';
import { setLogSink } from '@/platform/log';
import { createServices, ServicesProvider, type Services } from '../services';
import { DiagnosticsScreen, sinceLabel, statusLine } from './DiagnosticsScreen';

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
    diag.recordCode('JS_UNCAUGHT', 'error', 'global');
    diag.recordCode('JS_UNCAUGHT', 'error', 'route');
    await renderScreen();
    await waitFor(() => expect(screen.getByTestId('diagnostics-status').props.children).toBe('3 problems recorded since 11 December'));
  });

  it('shows the local day on screen, not the UTC day (i3-06: 20:07 in New York read "13 December")', () => {
    // Jest ignores process.env.TZ changes, so stub the local getters: an event at 01:07 UTC on 13 December is
    // 12 December on a phone in New York. The UTC getters must not be used for the label.
    const date = jest.spyOn(Date.prototype, 'getDate').mockReturnValue(12);
    const month = jest.spyOn(Date.prototype, 'getMonth').mockReturnValue(11);
    const utcDate = jest.spyOn(Date.prototype, 'getUTCDate');
    try {
      expect(sinceLabel('2026-12-13T01:07Z')).toBe('12 December');
      expect(utcDate).not.toHaveBeenCalled();
    } finally {
      date.mockRestore();
      month.mockRestore();
      utcDate.mockRestore();
    }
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

  it('shows each event in plain words as well as the raw JSON', async () => {
    record(2);
    await renderScreen();
    await waitFor(() => expect(screen.getByLabelText(en.diagnostics.viewDetails)).toBeTruthy());
    await fireEvent.press(screen.getByLabelText(en.diagnostics.viewDetails));
    const line = screen.getByTestId('diagnostics-event').props.children as string;
    expect(line).toBe('Saving failed because the phone’s storage was full. Happened 2 times, last on 11 December.');
    expect(screen.getByTestId('diagnostics-payload')).toBeTruthy();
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
  it('contains none of the stored nicknames or answers, which are injected into every error field', async () => {
    const names = ['Sam', 'Ada Lovelace', 'Kid0', 'Kid1'];
    for (const nickname of names) {
      const r = await services.repos.profiles.create({ nickname, colour: 'slate', glyph: 'circle' });
      expect(r.ok).toBe(true);
    }
    // Read the nicknames back from the database, as app code would, and quote them in errors.
    const stored = (await services.repos.profiles.list()).map((p) => p.nickname);
    expect(stored.sort()).toEqual([...names].sort());
    for (const nick of stored) {
      const err = new RangeError(`${nick} answered 4817263`);
      err.stack = `RangeError: ${nick}\n    at ${nick} (/Users/${nick}/app/index.bundle:3:4)\n    at ok (${nick}.js:5:6)`;
      diag.recordError(err, { code: 'JS_UNCAUGHT', site: 'global', source: 'global', route: `/child/${nick}/results` });
      diag.recordCode('DB_INTEGRITY', 'error', nick, { deviceName: nick, permission: nick, reason: nick }, `/x/${nick}`);
    }
    const report = await buildReport(diag, NOW, currentBuild(), currentDevice());
    const json = reportJson(report);
    for (const nick of stored) expect(json).not.toContain(nick);
    expect(findMarkers(report)).toEqual([]);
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
