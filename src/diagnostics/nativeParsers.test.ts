import { parseExitInfo, parseMetricKit, parseNativeRecords } from './nativeParsers';

const payload = (extra: Record<string, unknown>) =>
  JSON.stringify({ timeStampBegin: '2026-12-10 09:00:00 +0000', metaData: { appBuildVersion: '9', deviceType: "Ada's iPhone" }, ...extra });

describe('parseMetricKit', () => {
  it('maps each diagnostic list to its C9 code', () => {
    const r = parseMetricKit(
      payload({
        crashDiagnostics: [{ diagnosticMetaData: { signal: 11, terminationReason: 'Nickname Zoe' } }, {}],
        hangDiagnostics: [{}],
        cpuExceptionDiagnostics: [{}],
        diskWriteExceptionDiagnostics: [{}],
        appLaunchDiagnostics: [{}],
      }),
    );
    expect(r.malformed).toBe(0);
    expect(r.events.map((e) => e.code)).toEqual([
      'NATIVE_CRASH',
      'NATIVE_CRASH',
      'IOS_HANG',
      'IOS_CPU_EXCEPTION',
      'IOS_DISK_WRITE_EXCEPTION',
      'IOS_LAUNCH_DIAGNOSTIC',
    ]);
    expect(r.events[0]).toEqual({ code: 'NATIVE_CRASH', severity: 'fatal', context: { source: 'metricKit', reason: 'crash' } });
    expect(JSON.stringify(r)).not.toContain('Zoe');
    expect(JSON.stringify(r)).not.toContain('iPhone');
  });

  it('drops and counts malformed input without throwing', () => {
    expect(parseMetricKit('not json')).toEqual({ events: [], malformed: 1 });
    expect(parseMetricKit('[]')).toEqual({ events: [], malformed: 1 });
    expect(parseMetricKit('{}')).toEqual({ events: [], malformed: 1 });
    expect(parseMetricKit(payload({ crashDiagnostics: 'x', hangDiagnostics: [1, {}] }))).toEqual({
      events: [{ code: 'IOS_HANG', severity: 'error', context: { source: 'metricKit', reason: 'hang' } }],
      malformed: 2,
    });
    expect(parseMetricKit(undefined as unknown as string).malformed).toBe(1);
  });

  it('caps entries per record', () => {
    const r = parseMetricKit(payload({ hangDiagnostics: Array.from({ length: 500 }, () => ({})) }));
    expect(r.events).toHaveLength(50);
  });
});

describe('parseExitInfo', () => {
  const info = (reason: unknown) => JSON.stringify({ reason, importance: 100, timestamp: 1, description: 'killed Zoe', trace: 'tombstone Zoe' });

  it('maps reasons by number and by name', () => {
    const cases: [unknown, string, string][] = [
      [4, 'JAVA_CRASH', 'crash'],
      ['REASON_CRASH', 'JAVA_CRASH', 'crash'],
      [5, 'NATIVE_CRASH', 'nativeCrash'],
      ['CRASH_NATIVE', 'NATIVE_CRASH', 'nativeCrash'],
      [6, 'ANR', 'anr'],
      [3, 'LOW_MEMORY_KILL', 'lowMemory'],
      [8, 'PERM_KILLED', 'permissionChange'],
      [2, 'UNCLEAN_EXIT', 'signaled'],
      [7, 'UNCLEAN_EXIT', 'initFailure'],
    ];
    for (const [reason, code, bucket] of cases) {
      const r = parseExitInfo(info(reason));
      expect(r.malformed).toBe(0);
      expect(r.events).toHaveLength(1);
      expect(r.events[0].code).toBe(code);
      expect(r.events[0].context).toEqual({ source: 'exitInfo', reason: bucket });
      expect(JSON.stringify(r)).not.toContain('Zoe');
    }
  });

  it('ignores ordinary exits', () => {
    for (const reason of [1, 10, 11, 'EXIT_SELF', 'REASON_USER_REQUESTED', 16]) {
      expect(parseExitInfo(info(reason))).toEqual({ events: [], malformed: 0 });
    }
  });

  it('accepts an array and counts bad entries', () => {
    const r = parseExitInfo(JSON.stringify([{ reason: 6 }, 'x', { reason: 99 }, { reason: 4 }]));
    expect(r.events.map((e) => e.code)).toEqual(['ANR', 'JAVA_CRASH']);
    expect(r.malformed).toBe(2);
  });

  it('drops and counts malformed input without throwing', () => {
    expect(parseExitInfo('{')).toEqual({ events: [], malformed: 1 });
    expect(parseExitInfo('')).toEqual({ events: [], malformed: 1 });
    expect(parseExitInfo('null')).toEqual({ events: [], malformed: 1 });
    expect(parseExitInfo('{"reason":{}}').malformed).toBe(1);
  });
});

describe('parseNativeRecords', () => {
  it('combines records and survives an unknown source', () => {
    const r = parseNativeRecords([
      { source: 'exitInfo', raw: '{"reason":6}' },
      { source: 'metricKit', raw: '{"hangDiagnostics":[{}]}' },
      { source: 'other' as unknown as 'exitInfo', raw: '{}' },
      { source: 'metricKit', raw: 'garbage' },
    ]);
    expect(r.events.map((e) => e.code)).toEqual(['ANR', 'IOS_HANG']);
    expect(r.malformed).toBe(2);
  });
});

// i3-05: the shapes modules/diagnostics actually sends. iOS reduces each MXDiagnosticPayload to
// its kinds and counts; Android reduces each ApplicationExitInfo to its reason number.
describe('records as the native modules reduce them', () => {
  it('iOS: kinds and counts only', () => {
    const r = parseNativeRecords([
      { source: 'metricKit', raw: '{"crashDiagnostics":[{},{}],"hangDiagnostics":[{}],"diskWriteExceptionDiagnostics":[{}]}' },
      { source: 'metricKit', raw: '{"cpuExceptionDiagnostics":[{}],"appLaunchDiagnostics":[{}]}' },
    ]);
    expect(r.malformed).toBe(0);
    expect(r.events.map((e) => e.code)).toEqual(['NATIVE_CRASH', 'NATIVE_CRASH', 'IOS_HANG', 'IOS_DISK_WRITE_EXCEPTION', 'IOS_CPU_EXCEPTION', 'IOS_LAUNCH_DIAGNOSTIC']);
  });

  it('Android: reason numbers only (crash, native crash, ANR, low memory, permission change, and an ordinary exit)', () => {
    const r = parseNativeRecords([{ source: 'exitInfo', raw: '[{"reason":4},{"reason":5},{"reason":6},{"reason":3},{"reason":8},{"reason":10}]' }]);
    expect(r.malformed).toBe(0);
    expect(r.events.map((e) => e.code)).toEqual(['JAVA_CRASH', 'NATIVE_CRASH', 'ANR', 'LOW_MEMORY_KILL', 'PERM_KILLED']);
  });
});
