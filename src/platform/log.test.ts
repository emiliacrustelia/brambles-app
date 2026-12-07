import { log, setLogSink } from './log';

describe('log()', () => {
  const originalDev = (globalThis as { __DEV__?: boolean }).__DEV__;
  afterEach(() => {
    (globalThis as { __DEV__?: boolean }).__DEV__ = originalDev;
  });

  it('writes a code and numeric fields in development', () => {
    (globalThis as { __DEV__?: boolean }).__DEV__ = true;
    const lines: string[] = [];
    const restore = setLogSink((level, line) => lines.push(`${level} ${line}`));
    log('info', 'DB_MIGRATED', { version: 1, fresh: true });
    restore();
    expect(lines).toEqual(['info [DB_MIGRATED] version=1 fresh=true']);
  });

  it('writes nothing in production', () => {
    (globalThis as { __DEV__?: boolean }).__DEV__ = false;
    const lines: string[] = [];
    const restore = setLogSink((_level, line) => lines.push(line));
    log('error', 'DB_OPEN_FAILED');
    restore();
    expect(lines).toEqual([]);
  });
});
