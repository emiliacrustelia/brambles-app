// The non-repository fakes behave like their contracts (C3, C8).
import { FakeClock, FakeWallClock } from './clock';
import { ScriptedNpcModel } from './npc';
import { createFakePlatform } from './platform';

describe('FakeClock and FakeWallClock', () => {
  it('advances monotonic time and refuses to go back', () => {
    const c = new FakeClock();
    expect(c.now()).toBe(0);
    c.advance(3000);
    c.set(3500);
    expect(c.now()).toBe(3500);
    expect(() => c.advance(-1)).toThrow(RangeError);
    expect(() => c.set(10)).toThrow(RangeError);
  });

  it('lets wall time jump backwards like a device clock change (§2.5)', () => {
    const w = new FakeWallClock(1000);
    w.advance(-500);
    expect(w.now()).toBe(500);
  });
});

describe('ScriptedNpcModel', () => {
  it('plays its script by problem index, repeats the last sample and leaves the RNG state alone', () => {
    const npc = new ScriptedNpcModel([
      { timeMs: 3000, outcome: 'right' },
      { timeMs: 5000, outcome: 'skipped' },
    ]);
    const params = npc.calibrate({ preset: 'easy' });
    const rng = { a: 1, b: 2, c: 3, d: 4 };
    expect(npc.sample(params, 0, rng)).toEqual({ sample: { timeMs: 3000, outcome: 'right' }, rng });
    expect(npc.sample(params, 1, rng).sample.outcome).toBe('skipped');
    expect(npc.sample(params, 7, rng).sample.timeMs).toBe(5000);
    expect(npc.sampled).toEqual([0, 1, 7]);
    expect(npc.calibrated).toEqual([{ preset: 'easy' }]);
    expect(() => new ScriptedNpcModel([])).toThrow(RangeError);
  });
});

describe('fake platform adapters', () => {
  it('record calls', async () => {
    const p = createFakePlatform();
    const seen: string[] = [];
    const off = p.appState.subscribe((s) => seen.push(s));
    p.appState.emit('inactive');
    off();
    p.appState.emit('active');
    expect(seen).toEqual(['inactive']);
    expect(p.appState.current()).toBe('active');
    expect(p.appState.listenerCount).toBe(0);

    await p.haptics.play('impactLight');
    await p.keepAwake.activate();
    await p.keepAwake.deactivate();
    p.frameRate.requestPlayRate();
    p.frameRate.release();
    await p.sound.preload('pencil');
    p.sound.play('correct', 0.4);
    await p.sound.unload();
    await p.share.shareFile('file:///cache/x.json', { mimeType: 'application/json' });
    p.documentPicker.next.push({ uri: 'file:///picked.json', size: 10 });
    expect(await p.documentPicker.pickJson()).toEqual({ uri: 'file:///picked.json', size: 10 });
    expect(await p.documentPicker.pickJson()).toBeNull();

    expect(p.haptics.played).toEqual(['impactLight']);
    expect(p.keepAwake.calls).toEqual(['activate', 'deactivate']);
    expect(p.keepAwake.active).toBe(false);
    expect(p.frameRate.calls).toEqual(['request', 'release']);
    expect(p.sound.preloaded).toEqual(['pencil']);
    expect(p.sound.played).toEqual([{ clip: 'correct', volume: 0.4 }]);
    expect(p.sound.unloads).toBe(1);
    expect(p.share.shared).toEqual([{ uri: 'file:///cache/x.json', mimeType: 'application/json' }]);
    expect(await p.share.isAvailable()).toBe(true);
    expect(p.documentPicker.picks).toBe(2);
  });
});

describe('FakeDiagnosticsReader', () => {
  it('resolves queued snapshots in order, then null', async () => {
    const p = createFakePlatform();
    expect(await p.diagnostics.readNextLaunch()).toBeNull();
    const snapshot = {
      records: [{ source: 'exitInfo' as const, raw: '{"reason":6,"importance":100,"timestamp":1765400000000}' }],
      previousExitClean: false,
      permissionDrift: [],
      provenance: {
        bundleId: 'app.example',
        buildNumber: '12',
        gitSha: null,
        easBuildId: null,
        debuggable: false,
        embeddedProvision: false,
      },
    };
    p.diagnostics.next.push(snapshot);
    expect(await p.diagnostics.readNextLaunch()).toBe(snapshot);
    expect(await p.diagnostics.readNextLaunch()).toBeNull();
    expect(p.diagnostics.reads).toBe(3);
  });
});
