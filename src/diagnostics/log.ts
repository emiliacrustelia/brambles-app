// The local diagnostics log (PLAN §6.13): events merge by fingerprint into at most 200 rows and
// 256 KB, expire after 30 days, and live in a separate `diagnostics.db` (see sqliteStorage.ts) so a
// corrupt `mathfacts.db` can still be reported. If a write fails the event stays in memory for the
// session and `dropped` goes up. `add` never throws and never blocks play: work runs on an
// internal promise chain. `addSync` writes synchronously, for fatal JS errors that must be on disk
// before the app ends.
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
  /** Optional synchronous path (expo-sqlite `runSync`), used by `addSync`. */
  readAllSync?(): DiagEvent[];
  upsertSync?(event: DiagEvent): void;
  removeSync?(fingerprints: readonly string[]): void;
}

export interface DiagnosticsLogDeps {
  /** Opens storage on first use; a rejection means memory-only for the session. */
  readonly storage: () => Promise<DiagStorage>;
  /** Storage that is already open and has the sync methods; preferred when present. */
  readonly syncStorage?: DiagStorage | null;
  /** Wall-clock epoch ms (for expiry). */
  readonly now: () => number;
}

export interface DiagnosticsLog {
  /** Queues an already-scrubbed event. `scrubbed` is the count of fields the scrubber refused. */
  add(event: DiagEvent, scrubbed?: number): void;
  /**
   * Applies and persists the event before returning (fatal errors). Falls back to `add` when no
   * synchronous storage is available. Never throws.
   */
  addSync(event: DiagEvent, scrubbed?: number): void;
  /** Adds to the scrubbed counter without an event (e.g. malformed native records). */
  countScrubbed(n: number): void;
  /** Waits for queued work, then returns the current rows (newest first) and counters. */
  snapshot(): Promise<{ readonly events: DiagEvent[]; readonly counters: DiagCounters }>;
  /** Empties memory and storage and resets the counters. Never throws. */
  clear(): Promise<void>;
  /** Waits for queued work. */
  flush(): Promise<void>;
}

const severityRank = (s: DiagEvent['severity']) => SEVERITIES.indexOf(s);
const sizeOf = (e: DiagEvent) => JSON.stringify(e).length;

export function createDiagnosticsLog(deps: DiagnosticsLogDeps): DiagnosticsLog {
  const rows = new Map<string, DiagEvent>();
  /** Insertion/touch order, the final eviction tie-breaker. */
  const seq = new Map<string, number>();
  let counter = 0;
  let storage: DiagStorage | null = deps.syncStorage ?? null;
  let loaded = false;
  let dropped = 0;
  let scrubbed = 0;
  let chain: Promise<void> = Promise.resolve();

  const enqueue = (task: () => Promise<void>) => {
    chain = chain.then(task).catch(() => undefined);
    return chain;
  };

  function merge(into: DiagEvent[]): void {
    for (const e of into) if (!rows.has(e.fingerprint)) rows.set(e.fingerprint, e);
    for (const e of into) if (!seq.has(e.fingerprint)) seq.set(e.fingerprint, counter++);
  }

  /** Drops rows older than 30 days from memory; returns their fingerprints. */
  function expireRows(): string[] {
    const cutoff = deps.now() - MAX_AGE_MS;
    const old: string[] = [];
    for (const e of rows.values()) {
      const t = parseUtcMinute(e.lastSeen);
      if (Number.isNaN(t) || t < cutoff) old.push(e.fingerprint);
    }
    for (const fp of old) {
      rows.delete(fp);
      seq.delete(fp);
    }
    return old;
  }

  async function ensureLoaded(): Promise<void> {
    if (loaded) return;
    loaded = true;
    try {
      if (!storage) storage = await deps.storage();
      merge(storage.readAllSync ? storage.readAllSync() : await storage.readAll());
    } catch {
      // Unreadable or unopenable: memory only for this session.
    }
    const old = expireRows();
    if (old.length > 0) await persist((s) => s.remove(old));
  }

  function ensureLoadedSync(): boolean {
    if (loaded) return true;
    if (!storage?.readAllSync) return false;
    loaded = true;
    try {
      merge(storage.readAllSync());
    } catch {
      // Memory only.
    }
    const old = expireRows();
    try {
      storage.removeSync?.(old);
    } catch {
      // Ignored; expired rows are filtered again on the next read.
    }
    return true;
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

  /** Merges the event into memory and enforces the caps; returns what to persist. */
  function mutate(event: DiagEvent, scrubbedFields: number): { merged: DiagEvent; gone: string[] } {
    scrubbed += scrubbedFields;
    const gone = expireRows();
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
    seq.set(event.fingerprint, counter++);

    let bytes = 0;
    for (const e of rows.values()) bytes += sizeOf(e);
    if (rows.size > MAX_EVENTS || bytes > MAX_LOG_BYTES) {
      const oldestFirst = [...rows.values()]
        .filter((e) => e.fingerprint !== event.fingerprint)
        .sort(
          (a, b) =>
            (a.lastSeen < b.lastSeen ? -1 : a.lastSeen > b.lastSeen ? 1 : 0) ||
            (a.firstSeen < b.firstSeen ? -1 : a.firstSeen > b.firstSeen ? 1 : 0) ||
            (seq.get(a.fingerprint) ?? 0) - (seq.get(b.fingerprint) ?? 0),
        );
      for (const e of oldestFirst) {
        if (rows.size <= MAX_EVENTS && bytes <= MAX_LOG_BYTES) break;
        rows.delete(e.fingerprint);
        seq.delete(e.fingerprint);
        bytes -= sizeOf(e);
        gone.push(e.fingerprint);
      }
    }
    return { merged, gone };
  }

  async function apply(event: DiagEvent, scrubbedFields: number): Promise<void> {
    await ensureLoaded();
    const { merged, gone } = mutate(event, scrubbedFields);
    const ok = await persist(async (s) => {
      if (gone.length > 0) await s.remove(gone);
      await s.upsert(merged);
    });
    if (!ok) dropped += 1;
  }

  return {
    add(event, scrubbedFields = 0) {
      void enqueue(() => apply(event, scrubbedFields));
    },
    addSync(event, scrubbedFields = 0) {
      try {
        if (!ensureLoadedSync() || !storage?.upsertSync) {
          void enqueue(() => apply(event, scrubbedFields));
          return;
        }
        const { merged, gone } = mutate(event, scrubbedFields);
        try {
          if (gone.length > 0) storage.removeSync?.(gone);
          storage.upsertSync(merged);
        } catch {
          dropped += 1;
        }
      } catch {
        // Never throws into the error handler.
      }
    },
    countScrubbed(n) {
      void enqueue(async () => {
        scrubbed += n;
      });
    },
    async snapshot() {
      await chain;
      await enqueue(async () => {
        await ensureLoaded();
        const old = expireRows();
        if (old.length > 0) await persist((s) => s.remove(old));
      });
      const events = [...rows.values()].sort((a, b) => (a.lastSeen < b.lastSeen ? 1 : a.lastSeen > b.lastSeen ? -1 : 0));
      return { events, counters: { dropped, scrubbed } };
    },
    async clear() {
      await enqueue(async () => {
        await ensureLoaded();
        rows.clear();
        seq.clear();
        dropped = 0;
        scrubbed = 0;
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

/** Memory storage with the synchronous methods, for tests of the fatal path. */
export function createSyncMemoryStorage(): DiagStorage & { readonly rows: Map<string, DiagEvent> } {
  const base = createMemoryStorage();
  return {
    ...base,
    readAllSync: () => [...base.rows.values()],
    upsertSync: (e) => {
      base.rows.set(e.fingerprint, e);
    },
    removeSync: (fps) => {
      for (const fp of fps) base.rows.delete(fp);
    },
  };
}
