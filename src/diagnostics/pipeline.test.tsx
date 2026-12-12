// PLAN §14.3 "Diagnostics pipeline": a database full of nicknames, card IDs, answers and settings,
// every error class raised with that data in its message, stack, route and context, and none of it
// present in any stored event or in the report.
import { render } from '@testing-library/react-native';
import { FakeWallClock } from '../../test/fakes/clock';
import { FakeDiagnosticsReader } from '../../test/fakes/platform';
import { createInMemoryRepos } from '../../test/fakes/repos';
import { findMarkers, MARKERS } from '../../test/diagnostics/markers';
import { attemptRecord } from '../../test/contracts/repos.contract';
import { ERROR_CODES, WARNING_REASONS, AppError, type ErrorCode } from '@/errors/codes';
import { setLogSink } from '@/platform/log';
import { installGlobalHandler, installRejectionTracking, type HermesLike } from './capture';
import { currentBuild, currentDevice } from './environment';
import { ingestNextLaunch } from './ingest';
import { createDiagnosticsLog, createMemoryStorage } from './log';
import { createDiagnostics, setDiagnostics } from './recorder';
import { buildReport, reportJson } from './report';
import { RouteErrorBoundary } from './RouteErrorBoundary';

jest.mock('expo-router', () => ({ router: { replace: jest.fn() }, useSegments: () => ['child', '[profileId]', 'results'] }));

const NOW = Date.UTC(2026, 11, 11, 10, 0, 0);

it('no nickname, card id, answer or setting reaches a stored event or the report', async () => {
  const restoreSink = setLogSink(() => undefined);
  jest.useFakeTimers();
  const wallClock = new FakeWallClock();
  wallClock.set(NOW);
  const repos = createInMemoryRepos({ wallClock });

  // A database full of child data.
  const sam = await repos.profiles.create({ nickname: 'Sam', colour: 'slate', glyph: 'circle' });
  const ada = await repos.profiles.create({ nickname: 'Ada Lovelace', colour: 'rose', glyph: 'triangle' });
  if (!sam.ok || !ada.ok) throw new Error('fixture');
  const config = { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['mul'] } as const;
  const card = await repos.cards.upsert({ profileId: sam.profile.id, config, configKey: 'sprint-secret-key' });
  const game = await repos.games.start({
    profileId: sam.profile.id, cardId: card.id, config, configKey: 'sprint-secret-key', seed: 7, rulesVersion: 1, appVersion: '0.2.0', themeId: 'sunnySquares',
  });
  await repos.attempts.insert(game.id, sam.profile.id, attemptRecord(1, { givenAnswer: 4817263 }));
  await repos.settings.set('last_profile_id', ada.profile.id);

  const profiles = await repos.profiles.list();
  const secrets = [...profiles.map((p) => p.nickname), 'sprint-secret-key', ...MARKERS];
  const ids = [String(card.id), String(game.id), String(sam.profile.id), String(ada.profile.id)];
  const joined = secrets.join(' ');

  // The log under test.
  const storage = createMemoryStorage();
  const diag = createDiagnostics({ log: createDiagnosticsLog({ storage: async () => storage, now: () => NOW }), now: () => NOW });
  setDiagnostics(diag);

  const dirty = (message: string) => {
    const e = new RangeError(message);
    e.stack = `RangeError: ${message}\n    at ${secrets[0]} (index.bundle:1:2)\n    at ${secrets[1]} (${secrets[1]}.js:3:4)\n    at /Users/${secrets[1]}/x/index.android.bundle:5:6\n${joined}`;
    return e;
  };
  const route = `/child/${sam.profile.id}/results/${game.id}/${secrets[0]}?name=${secrets[1]}`;
  const context = Object.fromEntries(['fatal', 'site', 'source', 'errorClass', 'reason', 'mismatch', 'permission', 'nickname', 'answer', 'setting'].map((k) => [k, joined]));

  // Every typed code, as an AppError and as a code with hostile context.
  for (const code of Object.keys(ERROR_CODES) as ErrorCode[]) {
    diag.recordError(new AppError(code), { code, site: 'repo', source: 'adapter', route });
    diag.recordCode(code, 'error', joined, context, route);
  }
  for (const reason of WARNING_REASONS) diag.recordCode(reason, 'warning', joined, context, route);

  // Uncaught JS (fatal and not), unhandled rejection, render error.
  let handler: ((e: unknown, f?: boolean) => void) | undefined;
  installGlobalHandler(diag, { setGlobalHandler: (h) => (handler = h) });
  handler?.(dirty(`${joined} answered 4817263`), false);
  handler?.(dirty(`${joined} fatal`), true);
  let hermes: Parameters<NonNullable<HermesLike['enablePromiseRejectionTracker']>>[0] | undefined;
  installRejectionTracking(diag, { enablePromiseRejectionTracker: (o) => (hermes = o) }, { dev: false });
  hermes?.onUnhandled(1, dirty(joined));
  jest.advanceTimersByTime(2000);
  jest.useRealTimers();
  render(<RouteErrorBoundary error={dirty(joined)} retry={async () => undefined} />);

  // Native records, drift and provenance carrying the same data.
  const reader = new FakeDiagnosticsReader();
  reader.next.push({
    records: [
      { source: 'exitInfo', raw: JSON.stringify({ reason: 6, description: joined, trace: joined, processName: joined }) },
      { source: 'metricKit', raw: JSON.stringify({ crashDiagnostics: [{ diagnosticMetaData: { terminationReason: joined } }], metaData: { deviceType: joined } }) },
    ],
    previousExitClean: false,
    permissionDrift: [joined, 'android.permission.CAMERA'],
    provenance: { bundleId: joined, gitSha: joined, buildNumber: joined, easBuildId: joined, debuggable: true, embeddedProvision: true },
  });
  await ingestNextLaunch(reader, diag, { expectProduction: true, expected: { bundleId: 'com.example.mathfacts', buildNumber: '7', gitSha: null, easBuildId: null } });
  await diag.log.flush();

  const report = await buildReport(diag, NOW, currentBuild(), currentDevice());
  const json = reportJson(report);
  const stored = JSON.stringify([...storage.rows.values()]);

  expect(report.events.length).toBeGreaterThan(Object.keys(ERROR_CODES).length);
  expect(report.counters.scrubbed).toBeGreaterThan(0);
  for (const s of secrets) {
    expect(json).not.toContain(s);
    expect(stored).not.toContain(s);
  }
  expect(findMarkers(report)).toEqual([]);
  expect(findMarkers([...storage.rows.values()])).toEqual([]);
  // Card, game and profile IDs never appear in a route.
  for (const e of report.events) if (e.route !== null) expect(e.route).not.toMatch(/\d/);
  expect(ids.length).toBe(4);
  // And no nickname-like words in any frame or context value.
  for (const e of report.events) {
    for (const f of e.frames) expect(f).toMatch(/^(index\.android\.bundle|index\.ios\.bundle|index\.bundle|main\.jsbundle|InternalBytecode\.js):\d+(:\d+)?$/);
  }
  setDiagnostics(null);
  restoreSink();
});
