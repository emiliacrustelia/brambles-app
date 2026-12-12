import { FakeDiagnosticsReader } from '../../test/fakes/platform';
import { ingestNextLaunch } from './ingest';
import { createDiagnosticsLog, createMemoryStorage } from './log';
import { createDiagnostics } from './recorder';
import type { Expected } from './selfCheck';
import type { NativeDiagnosticsSnapshot } from '@/platform/types';

const NOW = Date.UTC(2026, 11, 11, 10, 0, 0);
const expected: Expected = { bundleId: 'com.example.mathfacts', buildNumber: '7', gitSha: null, easBuildId: null };
const snapshot = (over: Partial<NativeDiagnosticsSnapshot> = {}): NativeDiagnosticsSnapshot => ({
  records: [],
  previousExitClean: true,
  permissionDrift: [],
  provenance: { bundleId: 'com.example.mathfacts', gitSha: 'abc1234', buildNumber: '7', easBuildId: null, debuggable: false, embeddedProvision: false },
  ...over,
});

function setup() {
  const diag = createDiagnostics({ log: createDiagnosticsLog({ storage: async () => createMemoryStorage(), now: () => NOW }), now: () => NOW });
  const reader = new FakeDiagnosticsReader();
  return { diag, reader, events: async () => (await diag.log.snapshot()).events, counters: async () => (await diag.log.snapshot()).counters };
}

describe('ingestNextLaunch', () => {
  it('records nothing when the module is absent', async () => {
    const { diag, reader, events } = setup();
    expect(await ingestNextLaunch(reader, diag, { expectProduction: true, expected })).toBe(0);
    expect(await events()).toEqual([]);
  });

  it('turns raw records, the clean-exit marker and permission drift into C9 events', async () => {
    const { diag, reader, events, counters } = setup();
    reader.next.push(
      snapshot({
        records: [
          { source: 'exitInfo', raw: '{"reason":6,"description":"Zoe"}' },
          { source: 'metricKit', raw: '{"crashDiagnostics":[{}]}' },
          { source: 'metricKit', raw: 'garbage' },
        ],
        previousExitClean: false,
        permissionDrift: ['android.permission.CAMERA'],
      }),
    );
    expect(await ingestNextLaunch(reader, diag, { expectProduction: true, expected })).toBe(4);
    const list = await events();
    expect(list.map((e) => e.code).sort()).toEqual(['ANR', 'NATIVE_CRASH', 'PERM_DRIFT', 'UNCLEAN_EXIT']);
    expect(list.find((e) => e.code === 'PERM_DRIFT')?.context.permission).toBe('android.permission.CAMERA');
    expect((await counters()).scrubbed).toBe(1);
    expect(JSON.stringify(list)).not.toContain('Zoe');
  });

  it('records provenance findings only for shipping builds', async () => {
    const bad = snapshot({ provenance: { ...snapshot().provenance, debuggable: true } });
    const a = setup();
    a.reader.next.push(bad);
    await ingestNextLaunch(a.reader, a.diag, { expectProduction: true, expected });
    expect((await a.events()).map((e) => e.code)).toEqual(['DEBUGGABLE_IN_PROD']);
    const b = setup();
    b.reader.next.push(bad);
    await ingestNextLaunch(b.reader, b.diag, { expectProduction: false, expected });
    expect(await b.events()).toEqual([]);
  });

  it('never throws when the reader does', async () => {
    const { diag } = setup();
    const broken = { readNextLaunch: async () => { throw new Error('native'); } };
    await expect(ingestNextLaunch(broken, diag, { expectProduction: true, expected })).resolves.toBe(0);
  });

  it('keeps different permissions and different provenance mismatches as separate rows', async () => {
    const { diag, reader, events } = setup();
    reader.next.push(
      snapshot({
        permissionDrift: ['android.permission.CAMERA', 'android.permission.RECORD_AUDIO'],
        provenance: { ...snapshot().provenance, bundleId: 'other.app', buildNumber: '9' },
      }),
    );
    await ingestNextLaunch(reader, diag, { expectProduction: true, expected });
    const list = await events();
    expect(list.filter((e) => e.code === 'PERM_DRIFT')).toHaveLength(2);
    expect(list.filter((e) => e.code === 'PROVENANCE_MISMATCH').map((e) => e.context.mismatch).sort()).toEqual(['buildNumber', 'bundleId']);
  });
});
