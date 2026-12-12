import { render, screen, act } from '@testing-library/react-native';
import { Text } from 'react-native';
import { AppError } from '@/errors/codes';
import { setLogRecorder, setLogSink, log as appLog } from '@/platform/log';
import { installGlobalHandler, installRejectionTracking, invariant, withTypedErrors, type ErrorUtilsLike, type HermesLike } from './capture';
import { createDiagnosticsLog, createMemoryStorage } from './log';
import { createDiagnostics, setDiagnostics, type Diagnostics } from './recorder';
import { RootErrorBoundary } from './RootErrorBoundary';
import { RouteErrorBoundary } from './RouteErrorBoundary';
import { MARKERS } from '../../test/diagnostics/markers';

jest.mock('expo-router', () => ({
  router: { replace: jest.fn() },
  useSegments: () => ['child', '[profileId]', 'results'],
}));

const NOW = Date.UTC(2026, 11, 11, 10, 0, 0);
let diag: Diagnostics;

let restoreSink: () => void;
beforeEach(() => {
  restoreSink = setLogSink(() => undefined);
  diag = createDiagnostics({ log: createDiagnosticsLog({ storage: async () => createMemoryStorage(), now: () => NOW }), now: () => NOW });
  setDiagnostics(diag);
});
afterEach(() => {
  setDiagnostics(null);
  restoreSink();
});

const events = async () => (await diag.log.snapshot()).events;

function thrown(message: string): Error {
  const e = new TypeError(message);
  e.stack = `TypeError: ${message}\n    at handler (index.android.bundle:10:20)\n    at /data/${MARKERS[0]}/x.js:1:1`;
  return e;
}

describe('global handler', () => {
  function fakeUtils(previous: jest.Mock | undefined) {
    let installed: ((e: unknown, f?: boolean) => void) | undefined;
    const utils: ErrorUtilsLike = {
      getGlobalHandler: () => previous,
      setGlobalHandler: (h) => {
        installed = h;
      },
    };
    return { utils, fire: (e: unknown, f?: boolean) => installed?.(e, f) };
  }

  it('records an injected throw once, scrubbed, and calls the previous handler with isFatal', async () => {
    const previous = jest.fn();
    const { utils, fire } = fakeUtils(previous);
    installGlobalHandler(diag, utils);
    const err = thrown(`bad answer for ${MARKERS[2]}`);
    fire(err, true);
    fire(err, true);
    expect(previous).toHaveBeenCalledTimes(2);
    expect(previous).toHaveBeenCalledWith(err, true);
    const list = await events();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ code: 'JS_UNCAUGHT', severity: 'fatal', frames: ['handler@index.android.bundle:10:20', 'anonymous@x.js:1:1'], context: { fatal: 'true', errorClass: 'TypeError' } });
    for (const m of MARKERS) expect(JSON.stringify(await events())).not.toContain(m);
  });

  it('a throwing recorder never reaches the app, and the previous handler still runs', () => {
    const previous = jest.fn();
    const { utils, fire } = fakeUtils(previous);
    const broken = { ...diag, recordError: () => { throw new Error('boom'); } } as Diagnostics;
    installGlobalHandler(broken, utils);
    expect(() => fire(new Error('x'), false)).not.toThrow();
    expect(previous).toHaveBeenCalledWith(expect.any(Error), false);
  });

  it('survives a missing ErrorUtils and a missing previous handler', () => {
    expect(() => installGlobalHandler(diag, undefined)()).not.toThrow();
    const { utils, fire } = fakeUtils(undefined);
    installGlobalHandler(diag, utils);
    expect(() => fire(new Error('x'))).not.toThrow();
  });

  it('records an AppError by code only', async () => {
    const { utils, fire } = fakeUtils(undefined);
    installGlobalHandler(diag, utils);
    fire(new AppError('DB_WRITE_FULL'), false);
    expect((await events())[0]).toMatchObject({ code: 'DB_WRITE_FULL', kind: 'io', frames: [] });
  });
});

describe('rejection tracking', () => {
  it('records an unhandled rejection once through the Hermes hook', async () => {
    let options: Parameters<NonNullable<HermesLike['enablePromiseRejectionTracker']>>[0] | undefined;
    const hermes: HermesLike = { enablePromiseRejectionTracker: (o) => (options = o) };
    expect(installRejectionTracking(diag, hermes, { dev: false })).toBe(true);
    const err = thrown(MARKERS[1]);
    options?.onUnhandled(1, err);
    options?.onUnhandled(1, err);
    const list = await events();
    expect(list).toHaveLength(1);
    expect(list[0].code).toBe('JS_UNHANDLED_REJECTION');
    expect(JSON.stringify(list)).not.toContain(MARKERS[1]);
  });

  it('leaves the development tracker alone unless forced, and tolerates a missing hook', () => {
    const enable = jest.fn();
    expect(installRejectionTracking(diag, { enablePromiseRejectionTracker: enable }, { dev: true })).toBe(false);
    expect(enable).not.toHaveBeenCalled();
    expect(installRejectionTracking(diag, { enablePromiseRejectionTracker: enable }, { dev: true, force: true })).toBe(true);
    expect(installRejectionTracking(diag, undefined, { dev: false })).toBe(false);
    expect(
      installRejectionTracking(diag, { enablePromiseRejectionTracker: () => { throw new Error('x'); } }, { dev: false }),
    ).toBe(false);
  });
});

describe('invariant and typed adapters', () => {
  it('records ASSERTION_FAILED instead of throwing in production, throws in development', async () => {
    expect(() => invariant(false, 'engine', false)).not.toThrow();
    invariant(true, 'engine', false);
    await expect(events()).resolves.toHaveLength(1);
    expect((await events())[0]).toMatchObject({ code: 'ASSERTION_FAILED', context: { site: 'engine' } });
    expect(() => invariant(false, 'engine', true)).toThrow();
  });

  it('withTypedErrors records the typed error and rethrows only a code', async () => {
    const driverError = Object.assign(new Error(`UNIQUE failed for ${MARKERS[3]}`), { code: 'SQLITE_X' });
    await expect(withTypedErrors('files', 'RESTORE_READ_FAILED', async () => { throw driverError; })).rejects.toMatchObject({ code: 'RESTORE_READ_FAILED' });
    await expect(withTypedErrors('files', 'RESTORE_READ_FAILED', async () => { throw new AppError('PERM_URI_REVOKED'); })).rejects.toMatchObject({ code: 'PERM_URI_REVOKED' });
    const list = await events();
    expect(list.map((e) => e.code).sort()).toEqual(['PERM_URI_REVOKED', 'RESTORE_READ_FAILED']);
    expect(JSON.stringify(list)).not.toContain(MARKERS[3]);
  });
});

describe('log() routing', () => {
  it('routes warn and error to the recorder in every build', async () => {
    const restore = setLogRecorder((level, code) => diag.recordCode(code, level === 'warn' ? 'warning' : 'error', 'log', { source: 'log' }));
    appLog('warn', 'SHARE_CANCELLED');
    appLog('error', 'DB_OPEN_FAILED');
    appLog('info', 'ANYTHING');
    restore();
    appLog('error', 'DB_OPEN_FAILED');
    const list = await events();
    expect(list.map((e) => `${e.code}:${e.severity}`).sort()).toEqual(['DB_OPEN_FAILED:error', 'SHARE_CANCELLED:warning']);
    expect(list.find((e) => e.code === 'DB_OPEN_FAILED')?.count).toBe(1);
  });

  it('a throwing recorder never reaches log() callers', () => {
    const restore = setLogRecorder(() => { throw new Error('x'); });
    expect(() => appLog('error', 'DB_OPEN_FAILED')).not.toThrow();
    restore();
  });
});

describe('render errors', () => {
  function Boom(): never {
    throw thrown(`render ${MARKERS[0]}`);
  }

  it('the route boundary records RENDER_ERROR once with the route template, and shows the fallback', async () => {
    const error = thrown(`render ${MARKERS[0]}`);
    await render(<RouteErrorBoundary error={error} retry={async () => undefined} />);
    expect(screen.getByTestId('error-fallback')).toBeTruthy();
    const list = await events();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ code: 'RENDER_ERROR', kind: 'render', route: '/child/[profileId]/results' });
    expect(JSON.stringify(list)).not.toContain(MARKERS[0]);
  });

  it('the root boundary catches a render error, records it once and offers a retry', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await render(
      <RootErrorBoundary>
        <Boom />
      </RootErrorBoundary>,
    );
    spy.mockRestore();
    expect(screen.getByTestId('error-fallback')).toBeTruthy();
    await act(async () => {});
    const list = await events();
    expect(list.filter((e) => e.code === 'RENDER_ERROR')).toHaveLength(1);
    expect(list[0].count).toBe(1);
    expect(JSON.stringify(list)).not.toContain(MARKERS[0]);
  });

  it('children render normally', async () => {
    await render(
      <RootErrorBoundary>
        <Text>fine</Text>
      </RootErrorBoundary>,
    );
    expect(screen.getByText('fine')).toBeTruthy();
  });
});
