import { createDiagnosticsLog, createMemoryStorage, type DiagStorage } from './log';
import { MAX_EVENTS, MAX_LOG_BYTES, utcMinute, type DiagEvent } from './schema';

const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2026, 11, 11, 10, 0, 0);

function ev(n: number | string, at: number = T0, extra: Partial<DiagEvent> = {}): DiagEvent {
  const fp = typeof n === 'number' ? n.toString(16).padStart(16, '0') : n;
  return {
    fingerprint: fp,
    kind: 'js',
    code: 'JS_UNCAUGHT',
    severity: 'error',
    frames: [],
    route: null,
    context: {},
    count: 1,
    firstSeen: utcMinute(at),
    lastSeen: utcMinute(at),
    ...extra,
  };
}

function setup(storage: DiagStorage = createMemoryStorage(), now = () => T0) {
  return { storage, log: createDiagnosticsLog({ storage: async () => storage, now }) };
}

describe('diagnostics log', () => {
  it('keeps 200 events when 201 are added, dropping the oldest', async () => {
    const { log, storage } = setup();
    for (let i = 0; i < MAX_EVENTS + 1; i++) log.add(ev(i, T0 + i * 60_000));
    const { events } = await log.snapshot();
    expect(events).toHaveLength(MAX_EVENTS);
    expect(events.some((e) => e.fingerprint === ev(0).fingerprint)).toBe(false);
    expect((await storage.readAll()).length).toBe(MAX_EVENTS);
  });

  it('evicts the oldest when over 256 KB', async () => {
    const { log } = setup();
    const big = (i: number) => ev(i, T0 + i * 60_000, { frames: Array.from({ length: 20 }, () => 'x'.repeat(190)) });
    const each = JSON.stringify(big(0)).length;
    const n = Math.ceil(MAX_LOG_BYTES / each) + 3;
    expect(n).toBeLessThan(MAX_EVENTS);
    for (let i = 0; i < n; i++) log.add(big(i));
    const { events } = await log.snapshot();
    expect(events.length).toBeLessThan(n);
    expect(events.reduce((s, e) => s + JSON.stringify(e).length, 0)).toBeLessThanOrEqual(MAX_LOG_BYTES);
    expect(events.some((e) => e.fingerprint === big(n - 1).fingerprint)).toBe(true);
    expect(events.some((e) => e.fingerprint === big(0).fingerprint)).toBe(false);
  });

  it('merges the same fingerprint with a count and first/last seen', async () => {
    const { log, storage } = setup();
    log.add(ev('aaaaaaaaaaaaaaaa', T0 + 5 * 60_000));
    log.add(ev('aaaaaaaaaaaaaaaa', T0, { severity: 'fatal' }));
    log.add(ev('aaaaaaaaaaaaaaaa', T0 + 9 * 60_000));
    const { events } = await log.snapshot();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ count: 3, severity: 'fatal', firstSeen: utcMinute(T0), lastSeen: utcMinute(T0 + 9 * 60_000) });
    expect((await storage.readAll())[0].count).toBe(3);
  });

  it('expires events after 30 days (fake clock)', async () => {
    let now = T0;
    const { log, storage } = setup(createMemoryStorage(), () => now);
    log.add(ev(1, T0));
    await log.flush();
    now = T0 + 29 * DAY;
    log.add(ev(2, now));
    expect((await log.snapshot()).events).toHaveLength(2);
    now = T0 + 60 * DAY;
    log.add(ev(3, now));
    const { events } = await log.snapshot();
    expect(events.map((e) => e.fingerprint)).toEqual([ev(3).fingerprint]);
    expect((await storage.readAll()).map((e) => e.fingerprint)).toEqual([ev(3).fingerprint]);
  });

  it('a failing write keeps the event in memory and counts it dropped', async () => {
    const storage = createMemoryStorage();
    storage.upsert = async () => {
      throw new Error('disk full');
    };
    const { log } = setup(storage);
    log.add(ev(1));
    const { events, counters } = await log.snapshot();
    expect(events).toHaveLength(1);
    expect(counters.dropped).toBe(1);
  });

  it('works in memory when storage cannot be opened or read', async () => {
    const log = createDiagnosticsLog({
      storage: async () => {
        throw new Error('open failed');
      },
      now: () => T0,
    });
    log.add(ev(1));
    const { events, counters } = await log.snapshot();
    expect(events).toHaveLength(1);
    expect(counters.dropped).toBe(1);
  });

  it('loads what an earlier session stored', async () => {
    const storage = createMemoryStorage();
    await storage.upsert(ev(7));
    const { log } = setup(storage);
    expect((await log.snapshot()).events).toHaveLength(1);
  });

  it('clear empties memory and storage, and counts scrubbed fields', async () => {
    const { log, storage } = setup();
    log.add(ev(1), 3);
    log.countScrubbed(2);
    expect((await log.snapshot()).counters.scrubbed).toBe(5);
    await log.clear();
    expect((await log.snapshot()).events).toEqual([]);
    expect(await storage.readAll()).toEqual([]);
  });

  it('clear never throws when storage fails', async () => {
    const storage = createMemoryStorage();
    storage.clear = async () => {
      throw new Error('x');
    };
    const { log } = setup(storage);
    log.add(ev(1));
    await expect(log.clear()).resolves.toBeUndefined();
    expect((await log.snapshot()).events).toEqual([]);
  });

  it('a report never contains events older than 30 days, even if the app kept running', async () => {
    let now = T0;
    const { log } = setup(createMemoryStorage(), () => now);
    log.add(ev(1, T0));
    expect((await log.snapshot()).events).toHaveLength(1);
    now = T0 + 31 * DAY;
    expect((await log.snapshot()).events).toEqual([]);
  });

  it('expires stale rows loaded from an earlier session', async () => {
    const storage = createMemoryStorage();
    await storage.upsert(ev(1, T0 - 40 * DAY));
    await storage.upsert(ev(2, T0));
    const { log } = setup(storage);
    expect((await log.snapshot()).events.map((e) => e.fingerprint)).toEqual([ev(2).fingerprint]);
    expect([...storage.rows.keys()]).toEqual([ev(2).fingerprint]);
  });

  it('clear resets the dropped and scrubbed counters', async () => {
    const storage = createMemoryStorage();
    storage.upsert = async () => {
      throw new Error('x');
    };
    const { log } = setup(storage);
    log.add(ev(1), 4);
    expect((await log.snapshot()).counters).toEqual({ dropped: 1, scrubbed: 4 });
    await log.clear();
    expect((await log.snapshot()).counters).toEqual({ dropped: 0, scrubbed: 0 });
  });

  it('evicts in a stable order when last-seen times tie', async () => {
    const { log } = setup();
    for (let i = 0; i < MAX_EVENTS + 3; i++) log.add(ev(i, T0));
    const fps = (await log.snapshot()).events.map((e) => e.fingerprint);
    expect(fps).toHaveLength(MAX_EVENTS);
    // The three earliest-added rows go first.
    for (let i = 0; i < 3; i++) expect(fps).not.toContain(ev(i).fingerprint);
    expect(fps).toContain(ev(3).fingerprint);
  });
});
