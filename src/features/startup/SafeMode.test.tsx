// Safe mode (PLAN §6.7, §8.2 Startup, A41, A43): the gated actions. Export the raw database (WAL
// checkpoint first), restore the saved copy, delete all data (also empties diagnostics). Each asks
// the six-digit challenge inline; none runs without it.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { resetProgress, type RestoreDeps } from '@/db/backup/restoreJson';
import type { RawDatabase } from '@/db/client';
import { en } from '@/i18n/en';
import { FakeWallClock } from '../../../test/fakes/clock';
import { FakeShare, FakeUndoFiles } from '../../../test/fakes/platform';
import { createInMemoryRepos } from '../../../test/fakes/repos';
import { SafeMode } from './SafeMode';
import type { SafeModeDeps } from './safeModeActions';
import { rawExportName } from './safeModeActions';
import type { Recovery } from './startup';

let share: FakeShare;
let undoFiles: FakeUndoFiles;
let wallClock: FakeWallClock;
let repos: ReturnType<typeof createInMemoryRepos>;
let raw: RawDatabase & { checkpoints: number; deleted: number; busy: boolean };
const onRetry = jest.fn();
const clearDiagnostics = jest.fn(async () => undefined);

function makeRaw(): typeof raw {
  const r = {
    checkpoints: 0,
    deleted: 0,
    busy: false,
    fileUri: 'file:///data/SQLite/mathfacts.db',
    async checkpoint() {
      r.checkpoints++;
      return !r.busy;
    },
    async deleteFile() {
      r.deleted++;
    },
  };
  return r;
}

beforeEach(async () => {
  jest.clearAllMocks();
  wallClock = new FakeWallClock();
  wallClock.set(Date.UTC(2026, 11, 12, 9));
  share = new FakeShare();
  share.sources.set('file:///data/SQLite/mathfacts.db', 'RAW-BYTES');
  undoFiles = new FakeUndoFiles();
  repos = createInMemoryRepos({ wallClock });
  raw = makeRaw();
  await repos.profiles.create({ nickname: 'Maya', colour: 'slate', glyph: 'circle' });
});

function deps(recovery: Recovery): SafeModeDeps {
  return { recovery, share, undoFiles, wallClock, appVersion: '0.4.0', clearDiagnostics, openDatabase: async () => ({ ok: true, repos }) };
}
const renderSafe = (recovery: Recovery, code: 'RESTORE_INTERRUPTED' | 'DB_MIGRATION_FAILED' = 'RESTORE_INTERRUPTED') =>
  render(<SafeMode code={code} onRetry={onRetry} actions={deps(recovery)} random={() => 0} />);

async function solve() {
  await act(async () => {});
  for (const d of '100000') await fireEvent.press(screen.getByLabelText(d));
  await fireEvent.press(screen.getByLabelText('Check answer'));
}

describe('SafeMode', () => {
  it('shows only the code and calm text, never data', async () => {
    await renderSafe({ repos, raw });
    expect(screen.getByText(en.safeActions.restoreInterrupted)).toBeTruthy();
    expect(screen.getByTestId('safe-mode-code').props.children).toBe('Code: RESTORE_INTERRUPTED');
    expect(screen.queryByText('Maya')).toBeNull();
  });

  it('Export data: nothing runs before the challenge; then checkpoint, copy, share, delete the copy', async () => {
    await renderSafe({ repos, raw });
    await fireEvent.press(screen.getByLabelText(en.safeActions.export));
    expect(screen.getByTestId('challenge-words')).toBeTruthy();
    expect(raw.checkpoints).toBe(0);
    await solve();
    await waitFor(() => expect(share.shared).toHaveLength(1));
    expect(raw.checkpoints).toBe(1);
    expect(share.shared[0].uri).toBe(`file:///cache/exports/${rawExportName(wallClock.now())}`);
    expect(share.files.size).toBe(0); // the cache copy is deleted
    expect(onRetry).not.toHaveBeenCalled();
  });

  it('a busy WAL checkpoint copies nothing and says so', async () => {
    raw.busy = true;
    await renderSafe({ repos, raw });
    await fireEvent.press(screen.getByLabelText(en.safeActions.export));
    await solve();
    await waitFor(() => expect(screen.getByTestId('safe-busy')).toBeTruthy());
    expect(share.shared).toHaveLength(0);
    expect(share.files.size).toBe(0);
  });

  it('Delete all data: challenge, then every table emptied, diagnostics cleared, startup again', async () => {
    await renderSafe({ repos, raw });
    await fireEvent.press(screen.getByLabelText(en.safeActions.deleteAll));
    expect((await repos.profiles.list()).length).toBe(1);
    await solve();
    await waitFor(() => expect(onRetry).toHaveBeenCalledTimes(1));
    expect(await repos.profiles.list()).toEqual([]);
    expect(clearDiagnostics).toHaveBeenCalledTimes(1);
  });

  it('Restore the saved copy only appears when a snapshot exists, and puts it back whatever its age', async () => {
    const restoreDeps: RestoreDeps = { repos, undoFiles, wallClock, appVersion: '0.4.0' };
    await renderSafe({ repos, raw });
    await act(async () => {});
    expect(screen.queryByLabelText(en.safeActions.restoreSaved)).toBeNull();
    await screen.unmount();

    const [maya] = await repos.profiles.list();
    await resetProgress(restoreDeps, maya.id);
    await repos.backup.deleteAll();
    await repos.settings.set('restore_in_progress', true);
    wallClock.set(wallClock.now() + 5 * 24 * 3600 * 1000);
    await renderSafe({ repos, raw });
    await waitFor(() => expect(screen.getByLabelText(en.safeActions.restoreSaved)).toBeTruthy());
    await fireEvent.press(screen.getByLabelText(en.safeActions.restoreSaved));
    expect((await repos.profiles.list()).length).toBe(0); // not before the challenge
    await solve();
    await waitFor(() => expect(onRetry).toHaveBeenCalledTimes(1));
    expect((await repos.profiles.list()).map((p) => p.nickname)).toEqual(['Maya']);
    expect(await repos.settings.get('restore_in_progress')).toBeNull(); // marker cleared
  });

  it('after a migration failure (no repositories) delete all deletes the database file', async () => {
    await renderSafe({ repos: null, raw }, 'DB_MIGRATION_FAILED');
    await fireEvent.press(screen.getByLabelText(en.safeActions.deleteAll));
    await solve();
    await waitFor(() => expect(onRetry).toHaveBeenCalledTimes(1));
    expect(raw.deleted).toBe(1);
    expect(clearDiagnostics).toHaveBeenCalled();
  });

  it('after a migration failure the saved copy is restored into a recreated database', async () => {
    const restoreDeps: RestoreDeps = { repos, undoFiles, wallClock, appVersion: '0.4.0' };
    const [maya] = await repos.profiles.list();
    await resetProgress(restoreDeps, maya.id);
    await repos.backup.deleteAll(); // the fresh database after deleteFile
    await renderSafe({ repos: null, raw }, 'DB_MIGRATION_FAILED');
    await waitFor(() => expect(screen.getByLabelText(en.safeActions.restoreSaved)).toBeTruthy());
    await fireEvent.press(screen.getByLabelText(en.safeActions.restoreSaved));
    await solve();
    await waitFor(() => expect(onRetry).toHaveBeenCalledTimes(1));
    expect(raw.deleted).toBe(1);
    expect((await repos.profiles.list()).map((p) => p.nickname)).toEqual(['Maya']);
  });

  it('a failure shows a calm line and does not retry', async () => {
    share.failNextWrite = true;
    await renderSafe({ repos, raw });
    await fireEvent.press(screen.getByLabelText(en.safeActions.export));
    await solve();
    await waitFor(() => expect(screen.getByTestId('safe-failed')).toBeTruthy());
    expect(onRetry).not.toHaveBeenCalled();
  });

  it('Try again is always there', async () => {
    await renderSafe({ repos, raw });
    await fireEvent.press(screen.getByLabelText(en.startup.tryAgain));
    expect(onRetry).toHaveBeenCalled();
  });
});
