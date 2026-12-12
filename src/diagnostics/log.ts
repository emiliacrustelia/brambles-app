// The local diagnostics log (PLAN §6.13): events merge by fingerprint into at most 200 rows and
// 256 KB, expire after 30 days, and live in a separate `diagnostics.db` (see sqliteStorage.ts) so a
// corrupt `mathfacts.db` can still be reported. If a write fails the event stays in memory for the
// session and `dropped` goes up. `add` never throws and never blocks play: work runs on an
// internal promise chain.
import {
  MAX_AGE_MS,
  MAX_EVENTS,
  MAX_LOG_BYTES,
  parseUtcMinute,
  SEVERITIES,
  type DiagCounters,
  type DiagEvent,
} from './schema';

/** Persistence port. The real one is SQLite in the cache directory; tests use a fake. */
export interface DiagStorage {
  readAll(): Promise<DiagEvent[]>;
  upsert(event: DiagEvent): Promise<void>;
  remove(fingerprints: readonly string[]): Promise<void>;
  clear(): Promise<void>;
}

export interface DiagnosticsLogDeps {
  /** Opens storage on first use; a rejection means memory-only for the session. */
  readonly storage: () => Promise<DiagStorage>;
  /** Wall-clock epoch ms (for expiry). */
  readonly now: () => number;
}

export interface DiagnosticsLog {
  /** Queues an already-scrubbed event. `scrubbed` is the count of fields the scrubber refused. */
  add(event: DiagEvent, scrubbed?: number): void;
  /** Adds to the scrubbed counter without an event (e.g. malformed native records). */
  countScrubbed(n: number): void;
  /** Waits for queued work, then returns the current rows (newest first) and counters. */
  snapshot(): Promise<{ readonly events: DiagEvent[]; readonly counters: DiagCounters }>;
  /** Empties memory and storage ("Clear diagnostics", Delete all). Never throws. */
  clear(): Promise<void>;
  /** Waits for queued work. */
  flush(): Promise<void>;
}

const severityRank = (s: DiagEvent['severity']) => SEVERITIES.indexOf(s);
const sizeOf = (e: DiagEvent) => JSON.stringify(e).length;

export function createDiagnosticsLog(deps: DiagnosticsLogDeps): DiagnosticsLog {
  const rows = new Map<string, DiagEvent>();
  let storage: DiagStorage | null = null;
  let loaded = false;
  let dropped = 0;
  let scrubbed = 0;
  let chain: Promise<void> = Promise.resolve();

  const enqueue = (task: () => Promise<void>) => {
    chain = chain.then(task).catch(() => undefined);
    return chain;
  };

  async function ensureLoaded(): Promise<void> {
    if (loaded) return;
    loaded = true;
    try {
      storage = await deps.storage();
      for (const e of await storage.readAll()) if (!rows.has(e.fingerprint)) rows.set(e.fingerprint, e);
    } catch {
      // Unreadable or unopenable: memory only for this session.
    }
  }

  async function persist(op: (s: DiagStorage) => Promise<void>): Promise<boolean> {
    if (storage === null) return false;
    try {
      await op(storage);
      return true;
    } catch {
      return false;
    }
  }

  async function expire(): Promise<void> {
    const cutoff = deps.now() - MAX_AGE_MS;
    const old: string[] = [];
    for (const e of rows.values()) {
      const t = parseUtcMinute(e.lastSeen);
      if (Number.isNaN(t) || t < cutoff) old.push(e.fingerprint);
    }
    if (old.length === 0) return;
    for (const fp of old) rows.delete(fp);
    await persist((s) => s.remove(old));
  }

  async function enforceCaps(keep: string): Promise<string[]> {
    const evicted: string[] = [];
    let bytes = 0;
    for (const e of rows.values()) bytes += sizeOf(e);
    if (rows.size <= MAX_EVENTS && bytes <= MAX_LOG_BYTES) return evicted;
    const oldestFirst = [...rows.values()]
      .filter((e) => e.fingerprint !== keep)
      .sort((a, b) => (a.lastSeen < b.lastSeen ? -1 : a.lastSeen > b.lastSeen ? 1 : a.firstSeen < b.firstSeen ? -1 : 1));
    for (const e of oldestFirst) {
      if (rows.size <= MAX_EVENTS && bytes <= MAX_LOG_BYTES) break;
      rows.delete(e.fingerprint);
      bytes -= sizeOf(e);
      evicted.push(e.fingerprint);
    }
    return evicted;
  }

  async function apply(event: DiagEvent, scrubbedFields: number): Promise<void> {
    await ensureLoaded();
    scrubbed += scrubbedFields;
    await expire();
    const prev = rows.get(event.fingerprint);
    const merged: DiagEvent = prev
      ? {
          ...prev,
          count: prev.count + event.count,
          firstSeen: prev.firstSeen < event.firstSeen ? prev.firstSeen : event.firstSeen,
          lastSeen: prev.lastSeen > event.lastSeen ? prev.lastSeen : event.lastSeen,
          severity: severityRank(event.severity) > severityRank(prev.severity) ? event.severity : prev.severity,
        }
      : event;
    rows.set(event.fingerprint, merged);
    const evicted = await enforceCaps(event.fingerprint);
    const ok = await persist(async (s) => {
      if (evicted.length > 0) await s.remove(evicted);
      await s.upsert(merged);
    });
    if (!ok) dropped += 1;
  }

  return {
    add(event, scrubbedFields = 0) {
      void enqueue(() => apply(event, scrubbedFields));
    },
    countScrubbed(n) {
      void enqueue(async () => {
        scrubbed += n;
      });
    },
    async snapshot() {
      await chain;
      await enqueue(ensureLoaded);
      const events = [...rows.values()].sort((a, b) => (a.lastSeen < b.lastSeen ? 1 : a.lastSeen > b.lastSeen ? -1 : 0));
      return { events, counters: { dropped, scrubbed } };
    },
    async clear() {
      await enqueue(async () => {
        await ensureLoaded();
        rows.clear();
        await persist((s) => s.clear());
      });
    },
    async flush() {
      await chain;
    },
  };
}

/** In-memory storage for tests and as the fallback shape. */
export function createMemoryStorage(): DiagStorage & { readonly rows: Map<string, DiagEvent> } {
  const rows = new Map<string, DiagEvent>();
  return {
    rows,
    readAll: async () => [...rows.values()],
    upsert: async (e) => {
      rows.set(e.fingerprint, e);
    },
    remove: async (fps) => {
      for (const fp of fps) rows.delete(fp);
    },
    clear: async () => {
      rows.clear();
    },
  };
}
