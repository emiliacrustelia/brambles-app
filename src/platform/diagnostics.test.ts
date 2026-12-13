// C8 v3 diagnostics reader (§6.13): the no-op reader, and the validating reader over the native module.
import { createNativeDiagnosticsReader, noopDiagnosticsReader } from './diagnostics';
import { playPlatform } from './index';

jest.mock('./share', () => ({ shareAdapter: {} }));
jest.mock('./haptics', () => ({ hapticsAdapter: {} }));
jest.mock('./keepAwake', () => ({ keepAwakeAdapter: {} }));
jest.mock('./appState', () => ({ appStateAdapter: {} }));

describe('noopDiagnosticsReader', () => {
  it('resolves null on every read', async () => {
    await expect(noopDiagnosticsReader.readNextLaunch()).resolves.toBeNull();
    await expect(noopDiagnosticsReader.readNextLaunch()).resolves.toBeNull();
  });

  it('is the diagnostics adapter the app wires in', () => {
    expect(playPlatform.diagnostics).toBe(noopDiagnosticsReader);
  });
});

// The real reader over the local `modules/diagnostics` module: the native result is untrusted.
describe('createNativeDiagnosticsReader', () => {
  const good = {
    records: [
      { source: 'metricKit', raw: '{"crashDiagnostics":[{}]}' },
      { source: 'exitInfo', raw: '[{"reason":6}]' },
    ],
    previousExitClean: false,
    permissionDrift: ['android.permission.RECORD_AUDIO'],
    provenance: { bundleId: 'com.example.mathfacts', gitSha: 'abcdef1', buildNumber: '12', easBuildId: null, debuggable: false, embeddedProvision: false },
  };
  const reader = (result: unknown) => createNativeDiagnosticsReader({ readNextLaunch: jest.fn(async () => result) });

  it('is the no-op reader when the module is missing', () => {
    expect(createNativeDiagnosticsReader(null)).toBe(noopDiagnosticsReader);
  });

  it('passes a well-formed snapshot through', async () => {
    await expect(reader(good).readNextLaunch()).resolves.toEqual(good);
  });

  it('resolves null when the flag is off (native null) or the core shape is wrong', async () => {
    await expect(reader(null).readNextLaunch()).resolves.toBeNull();
    await expect(reader('x').readNextLaunch()).resolves.toBeNull();
    await expect(reader({ ...good, provenance: undefined }).readNextLaunch()).resolves.toBeNull();
    await expect(reader({ ...good, provenance: { ...good.provenance, debuggable: 'no' } }).readNextLaunch()).resolves.toBeNull();
    await expect(reader({ ...good, provenance: { ...good.provenance, gitSha: 7 } }).readNextLaunch()).resolves.toBeNull();
  });

  it('drops malformed records and drift names, and caps them', async () => {
    const snap = await reader({
      ...good,
      records: [{ source: 'other', raw: '{}' }, { source: 'exitInfo', raw: 5 }, 'x', ...Array.from({ length: 30 }, () => ({ source: 'exitInfo', raw: '[]' }))],
      permissionDrift: [3, '', 'x'.repeat(500), 'UIBackgroundModes', ...Array.from({ length: 80 }, () => 'NSCameraUsageDescription')],
    }).readNextLaunch();
    expect(snap?.records.every((r) => r.source === 'exitInfo' && r.raw === '[]')).toBe(true);
    expect(snap?.records.length).toBeLessThanOrEqual(20);
    expect(snap?.permissionDrift[0]).toBe('UIBackgroundModes');
    expect(snap?.permissionDrift.length).toBeLessThanOrEqual(50);
  });

  it('treats an unknown marker as null and empty provenance strings as null', async () => {
    const snap = await reader({ ...good, previousExitClean: 'no', provenance: { ...good.provenance, gitSha: '', easBuildId: undefined } }).readNextLaunch();
    expect(snap?.previousExitClean).toBeNull();
    expect(snap?.provenance.gitSha).toBeNull();
    expect(snap?.provenance.easBuildId).toBeNull();
  });

  it('never throws: a rejecting or throwing module resolves null', async () => {
    await expect(createNativeDiagnosticsReader({ readNextLaunch: () => Promise.reject(new Error('boom')) }).readNextLaunch()).resolves.toBeNull();
    await expect(
      createNativeDiagnosticsReader({
        readNextLaunch: () => {
          throw new Error('boom');
        },
      }).readNextLaunch(),
    ).resolves.toBeNull();
  });
});
