// Startup order (PLAN §8.2 Startup, §6.7, §6.11): migrate, sweep, fonts, gate cooldown + AppState,
// last profile. A failure at any database step is safe mode with a typed code.
import { FakeWallClock } from '../../../test/fakes/clock';
import { FakeAppState, FakeUndoFiles } from '../../../test/fakes/platform';
import { createInMemoryRepos } from '../../../test/fakes/repos';
import { UNDO_TTL_MS } from '@/db/backup/restoreJson';
import type { Repos } from '@/db/types';
import { AppError } from '@/errors/codes';
import { runStartup, type StartupDeps } from './startup';

function setup(over: Partial<StartupDeps> = {}) {
  const calls: string[] = [];
  const wallClock = new FakeWallClock();
  wallClock.set(1_000_000);
  const repos = createInMemoryRepos({ wallClock });
  const appState = new FakeAppState();
  const sweep = repos.games.sweepInProgress.bind(repos.games);
  const getSetting = repos.settings.get.bind(repos.settings);
  const tracked: Repos = {
    ...repos,
    games: { ...repos.games, sweepInProgress: async () => (calls.push('sweep'), sweep()) },
    settings: {
      ...repos.settings,
      get: (async (key: Parameters<Repos['settings']['get']>[0]) => {
        calls.push(`get:${key}`);
        return getSetting(key);
      }) as Repos['settings']['get'],
    },
  };
  const subscribe = appState.subscribe.bind(appState);
  appState.subscribe = (l) => (calls.push('bindAppState'), subscribe(l));
  const deps: StartupDeps = {
    openDatabase: async () => (calls.push('migrate'), { ok: true, repos: tracked }),
    waitForFonts: async () => void calls.push('fonts'),
    wallClock,
    appState,
    ...over,
  };
  return { calls, repos, tracked, appState, deps, wallClock };
}

describe('runStartup, interrupted restore (A41)', () => {
  it('a set restore_in_progress marker starts safe mode with RESTORE_INTERRUPTED before anything else runs', async () => {
    const { calls, deps, repos } = setup();
    await repos.settings.set('restore_in_progress', true);
    calls.length = 0;
    const r = await runStartup(deps);
    expect(r).toMatchObject({ ok: false, code: 'RESTORE_INTERRUPTED' });
    expect(!r.ok && r.recovery.repos).not.toBeNull();
    expect(calls).not.toContain('sweep');
    expect(calls).not.toContain('fonts');
    expect(calls).not.toContain('bindAppState');
  });

  it('a marker that is false or absent starts normally', async () => {
    const { deps, repos } = setup();
    expect((await runStartup(deps)).ok).toBe(true);
    await repos.settings.set('restore_in_progress', false);
    expect((await runStartup(deps)).ok).toBe(true);
  });

  it('an unreadable settings table is safe mode with its code, not a crash', async () => {
    const { deps, tracked } = setup();
    const broken: Repos = { ...tracked, settings: { ...tracked.settings, get: async () => { throw new AppError('DB_OPEN_FAILED'); } } };
    const r = await runStartup({ ...deps, openDatabase: async () => ({ ok: true, repos: broken }) });
    expect(r).toMatchObject({ ok: false, code: 'DB_OPEN_FAILED' });
  });

  it('expires an undo snapshot older than 24 h at launch', async () => {
    const { deps, wallClock } = setup();
    const undoFiles = new FakeUndoFiles();
    wallClock.set(3 * UNDO_TTL_MS);
    await undoFiles.write(wallClock.now() - UNDO_TTL_MS - 1, '{}');
    await runStartup({ ...deps, undoFiles });
    expect(undoFiles.files.size).toBe(0);
    await undoFiles.write(wallClock.now() - 1000, '{}');
    await runStartup({ ...deps, undoFiles });
    expect(undoFiles.files.size).toBe(1);
  });
});

describe('runStartup', () => {
  it('runs migrate, sweep, fonts, cooldown, AppState binding, then reads last_profile_id', async () => {
    const { calls, deps } = setup();
    const r = await runStartup(deps);
    expect(r.ok).toBe(true);
    expect(calls).toEqual([
      'migrate',
      'get:restore_in_progress',
      'sweep',
      'fonts',
      'get:gate_failures',
      'get:gate_locked_until',
      'bindAppState',
      'bindAppState',
      'get:last_profile_id',
    ]);
  });

  it('sweeps an in_progress game to abandoned before anything reads data', async () => {
    const { repos, deps } = setup();
    const p = await repos.profiles.create({ nickname: 'Ada', colour: 'sky', glyph: 'star' });
    if (!p.ok) throw new Error('setup');
    const config = { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['add'] } as const;
    const card = await repos.cards.upsert({ profileId: p.profile.id, config, configKey: 'k' });
    await repos.games.start({
      profileId: p.profile.id, cardId: card.id, config, configKey: 'k', seed: 1, rulesVersion: 1, appVersion: '0', themeId: 'sunnySquares',
    });
    expect(repos.tables.games.filter((g) => g.status === 'in_progress')).toHaveLength(1);
    await runStartup(deps);
    expect(repos.tables.games.filter((g) => g.status === 'in_progress')).toHaveLength(0);
  });

  it('sets the active profile from last_profile_id and loads a saved cooldown', async () => {
    const { repos, deps } = setup();
    await repos.settings.set('last_profile_id', 7);
    await repos.settings.set('gate_failures', { misses: 0, lockouts: 1 });
    await repos.settings.set('gate_locked_until', 1_020_000);
    const r = await runStartup(deps);
    if (!r.ok) throw new Error('expected ok');
    expect(r.lastProfileId).toBe(7);
    expect(r.services.appStore.getState().activeProfileId).toBe(7);
    expect(r.services.appStore.getState().cooldownRemainingMs()).toBe(20_000);
  });

  it('binds the gate to AppState: background locks an unlocked gate', async () => {
    const { appState, deps } = setup();
    const r = await runStartup(deps);
    if (!r.ok) throw new Error('expected ok');
    await r.services.appStore.getState().unlockGate();
    expect(r.services.appStore.getState().isUnlocked()).toBe(true);
    appState.emit('background');
    expect(r.services.appStore.getState().isUnlocked()).toBe(false);
    r.unbind();
  });

  it('Android (sheetsLeaveForeground): a background inside the app\'s own share sheet or picker does not lock (2026-12-13)', async () => {
    const { appState, deps } = setup({ sheetsLeaveForeground: true });
    const r = await runStartup(deps);
    if (!r.ok) throw new Error('expected ok');
    const store = r.services.appStore;
    await store.getState().unlockGate();
    await store.getState().withExternalSheet(async () => {
      appState.emit('background');
      appState.emit('active');
    });
    expect(store.getState().isUnlocked()).toBe(true);
    appState.emit('background');
    expect(store.getState().isUnlocked()).toBe(false);
    r.unbind();
  });

  it('a migration failure stops before the sweep and returns the typed code', async () => {
    const { calls, deps } = setup();
    const r = await runStartup({
      ...deps,
      openDatabase: async () => (calls.push('migrate'), { ok: false, code: 'DB_MIGRATION_FAILED' }),
    });
    expect(r).toMatchObject({ ok: false, code: 'DB_MIGRATION_FAILED' });
    expect(calls).toEqual(['migrate']);
  });

  it('a failing sweep is safe mode with the repository code, and nothing stays bound', async () => {
    const { tracked, appState, deps } = setup();
    const listen = jest.spyOn(appState, 'subscribe');
    const r = await runStartup({
      ...deps,
      openDatabase: async () => ({
        ok: true,
        repos: { ...tracked, games: { ...tracked.games, sweepInProgress: () => Promise.reject(new AppError('DB_WRITE_FAILED')) } },
      }),
    });
    expect(r).toMatchObject({ ok: false, code: 'DB_WRITE_FAILED' });
    expect(listen).not.toHaveBeenCalled();
  });

  it('a non-AppError is reported as DB_OPEN_FAILED, never with its message', async () => {
    const { deps } = setup();
    const r = await runStartup({ ...deps, waitForFonts: () => Promise.reject(new Error('Maya secret')) });
    expect(r).toMatchObject({ ok: false, code: 'DB_OPEN_FAILED' });
  });

  it('sweeps leftover export files at launch, after the game sweep, and survives a failing sweep (A43)', async () => {
    const { calls, deps } = setup({ sweepExports: async () => (calls.push('sweepExports'), 2) });
    expect((await runStartup(deps)).ok).toBe(true);
    expect(calls.filter((c) => c !== 'get:restore_in_progress').slice(0, 3)).toEqual(['migrate', 'sweep', 'sweepExports']);
    const failing = setup({ sweepExports: () => Promise.reject(new Error('x')) });
    expect((await runStartup(failing.deps)).ok).toBe(true);
  });
});
