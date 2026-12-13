// Data screen restore, reset, delete all and undo (PLAN §8.2 Data, §7.5, A39, A41): every action is
// behind the six-digit step-up challenge, one pass allows one action, destructive steps need the
// 3 s hold, restore errors change nothing, and Undo needs no step-up. Fake clock, fake platform.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { toBackupFile } from '@/db/backup/snapshot';
import { DataTools } from '@/features/data/DataTools';
import { createServices, ServicesProvider, type Services } from '@/features/services';
import { en } from '@/i18n/en';
import { FakeWallClock } from '../../test/fakes/clock';
import { createFakePlatform } from '../../test/fakes/platform';
import { createInMemoryRepos } from '../../test/fakes/repos';
import { LIMITS } from '@/db/backup/schema-v1';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useFocusEffect: jest.fn(),
}));
const mockRouter = (jest.requireMock('expo-router') as { router: Record<'replace', jest.Mock> }).router;

let services: Services;
let platform: ReturnType<typeof createFakePlatform>;
const NOW = Date.UTC(2026, 11, 12, 9, 0, 0);

async function nicknames() {
  return (await services.repos.profiles.list()).map((p) => p.nickname);
}

beforeEach(async () => {
  jest.clearAllMocks();
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  const wallClock = new FakeWallClock();
  wallClock.set(NOW);
  platform = createFakePlatform();
  services = createServices(createInMemoryRepos({ wallClock }), wallClock, { ...platform, wallClock });
  await services.repos.profiles.create({ nickname: 'Maya', colour: 'slate', glyph: 'circle' });
  await services.repos.settings.set('onboarding_done', true);
});
afterEach(() => jest.useRealTimers());

const renderTools = () =>
  render(
    <ServicesProvider services={services}>
      <DataTools random={() => 0} />
    </ServicesProvider>,
  );

async function solve() {
  await act(async () => {});
  for (const d of '100000') await fireEvent.press(screen.getByLabelText(d));
  await fireEvent.press(screen.getByLabelText('Check answer'));
}

async function hold(testID: string, ms = 3000) {
  await fireEvent(screen.getByTestId(testID), 'pressIn');
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

/** A backup of three children, as a picked file. */
function stageBackup(names: string[] = ['Ana', 'Ben', 'Cy'], uri = 'file:///cache/picked.json') {
  const rows = {
    profiles: names.map((nickname, i) => ({
      id: i + 1,
      nickname,
      colour: 'sky',
      glyph: 'star',
      themePref: 'auto' as const,
      lightTheme: 'sunnySquares' as const,
      soundOn: false,
      hapticsOn: true,
      sortOrder: i,
      createdAt: NOW,
    })),
    gameCards: [],
    games: [],
    attempts: [],
    settings: { onboarding_done: true },
  };
  platform.documentPicker.next.push({ uri, size: null });
  platform.documentPicker.contents.set(uri, JSON.stringify(toBackupFile(rows, NOW, '0.4.0')));
  return uri;
}

describe('Restore', () => {
  it('does nothing until the step-up challenge is solved; a wrong entry grants nothing', async () => {
    stageBackup();
    await renderTools();
    await fireEvent.press(screen.getByLabelText(en.dataTools.restore));
    expect(screen.getByTestId('challenge-words')).toBeTruthy();
    expect(platform.documentPicker.picks).toBe(0);
    for (const d of '123456') await fireEvent.press(screen.getByLabelText(d));
    await fireEvent.press(screen.getByLabelText('Check answer'));
    expect(platform.documentPicker.picks).toBe(0);
    expect(services.appStore.getState().stepUp).toBeNull();
    expect(await nicknames()).toEqual(['Maya']);
  });

  it('shows the preview, needs the 3 s hold, replaces everything, then offers Undo and needs a new pass', async () => {
    const uri = stageBackup();
    await renderTools();
    await fireEvent.press(screen.getByLabelText(en.dataTools.restore));
    await solve();
    await waitFor(() => expect(screen.getByTestId('restore-preview')).toBeTruthy());
    expect(screen.getByTestId('restore-counts').props.children).toBe(
      '3 children, 0 games, 0 answers. This replaces everything on this device.',
    );
    expect(platform.documentPicker.discarded).toContain(uri); // the cached copy is deleted after reading
    // Nothing has changed yet, and a short press does not confirm.
    expect(await nicknames()).toEqual(['Maya']);
    await hold('hold-restore', 2900);
    await fireEvent(screen.getByTestId('hold-restore'), 'pressOut');
    expect(await nicknames()).toEqual(['Maya']);
    await hold('hold-restore', 3000);
    await waitFor(() => expect(screen.getByTestId('data-done')).toBeTruthy());
    expect(await nicknames()).toEqual(['Ana', 'Ben', 'Cy']);
    expect(platform.undoFiles.files.size).toBe(1);
    expect(services.appStore.getState().stepUp).toBeNull(); // one pass, one action
    expect(await services.repos.settings.get('restore_in_progress')).toBeNull();
    // Undo needs no challenge.
    await fireEvent.press(screen.getByLabelText(en.dataTools.undo));
    await waitFor(() => expect(screen.getByText(en.dataTools.undone)).toBeTruthy());
    expect(await nicknames()).toEqual(['Maya']);
    expect(screen.queryByLabelText(en.dataTools.undo)).toBeNull(); // gone once used
    // A second restore asks again.
    await fireEvent.press(screen.getByLabelText(en.dataTools.restore));
    expect(screen.getByTestId('challenge-words')).toBeTruthy();
  });

  it.each([
    ['not JSON', 'hello', 'RESTORE_BAD_FORMAT'],
    ['a newer schema', JSON.stringify({ format: 'mathfacts-backup', schemaVersion: 9 }), 'RESTORE_NEWER_SCHEMA'],
    ['damaged rows', JSON.stringify({ format: 'mathfacts-backup', schemaVersion: 1, exportedAt: '2026-12-12T09:00:00Z', appVersion: '1', profiles: [{ id: 1 }], gameCards: [], games: [], attempts: [], settings: {} }), 'RESTORE_INVALID_ROWS'],
  ] as const)('%s: a calm error, nothing changed, no snapshot, grant returned', async (_n, text, reason) => {
    platform.documentPicker.next.push({ uri: 'file:///cache/bad.json', size: null });
    platform.documentPicker.contents.set('file:///cache/bad.json', text);
    await renderTools();
    await fireEvent.press(screen.getByLabelText(en.dataTools.restore));
    await solve();
    await waitFor(() => expect(screen.getByTestId('data-error')).toBeTruthy());
    expect(screen.getByTestId('data-error').props.children).toBe(en.dataTools.restoreErrors[reason]);
    expect(await nicknames()).toEqual(['Maya']);
    expect(platform.undoFiles.files.size).toBe(0);
    expect(services.appStore.getState().stepUp).toBeNull();
    expect(platform.documentPicker.discarded).toContain('file:///cache/bad.json');
  });

  it('a file over 64 MB is refused before it is read', async () => {
    platform.documentPicker.next.push({ uri: 'file:///cache/big.json', size: LIMITS.maxFileBytes + 1 });
    platform.documentPicker.contents.set('file:///cache/big.json', '{}');
    await renderTools();
    await fireEvent.press(screen.getByLabelText(en.dataTools.restore));
    await solve();
    await waitFor(() => expect(screen.getByTestId('data-error')).toBeTruthy());
    expect(screen.getByTestId('data-error').props.children).toBe(en.dataTools.restoreErrors.RESTORE_TOO_LARGE);
    expect(platform.documentPicker.reads).toHaveLength(0);
    expect(await nicknames()).toEqual(['Maya']);
  });

  it('a lapsed file grant and an unreadable file are calm errors', async () => {
    stageBackup();
    platform.documentPicker.failNextRead = 'PERM_URI_REVOKED';
    await renderTools();
    await fireEvent.press(screen.getByLabelText(en.dataTools.restore));
    await solve();
    await waitFor(() => expect(screen.getByTestId('data-error').props.children).toBe(en.dataTools.restoreErrors.PERM_URI_REVOKED));
    expect(await nicknames()).toEqual(['Maya']);
  });

  it('cancelling the picker returns the grant and changes nothing', async () => {
    await renderTools();
    await fireEvent.press(screen.getByLabelText(en.dataTools.restore));
    await solve();
    await waitFor(() => expect(platform.documentPicker.picks).toBe(1));
    expect(services.appStore.getState().stepUp).toBeNull();
    expect(await nicknames()).toEqual(['Maya']);
  });

  it('a failed undo snapshot stops the restore with the data untouched', async () => {
    stageBackup();
    platform.undoFiles.failNextWrite = true;
    await renderTools();
    await fireEvent.press(screen.getByLabelText(en.dataTools.restore));
    await solve();
    await waitFor(() => expect(screen.getByTestId('hold-restore')).toBeTruthy());
    await hold('hold-restore');
    await waitFor(() => expect(screen.getByTestId('data-error').props.children).toBe(en.dataTools.undoSaveFailed));
    expect(await nicknames()).toEqual(['Maya']);
  });
});

describe('Reset a child’s progress', () => {
  it('needs the challenge, names the consequence, needs the hold, keeps the child and cards', async () => {
    const { repos } = services;
    const [maya] = await repos.profiles.list();
    const config = { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['mul'] } as const;
    const key = 'r1|sprint|d=180|f=off|ops=mul';
    const card = await repos.cards.upsert({ profileId: maya.id, config, configKey: key });
    await repos.cards.touch(card.id);
    const g = await repos.games.start({ profileId: maya.id, cardId: card.id, config, configKey: key, seed: 1, rulesVersion: 1, appVersion: '1', themeId: 'sunnySquares' });
    await repos.games.complete(g.id, { score: 0, gameMs: 1, pausedMs: 0, npc: null, versusResult: null });
    const cardBefore = (await repos.cards.listForProfile(maya.id))[0];

    await renderTools();
    await fireEvent.press(screen.getByLabelText(en.dataTools.reset));
    expect(screen.getByTestId('challenge-words')).toBeTruthy();
    expect(await repos.backup.counts(maya.id)).toMatchObject({ games: 1 });
    await solve();
    await waitFor(() => expect(screen.getByLabelText('Maya')).toBeTruthy());
    await fireEvent.press(screen.getByLabelText('Maya'));
    await waitFor(() => expect(screen.getByTestId('reset-consequence')).toBeTruthy());
    expect(screen.getByTestId('reset-consequence').props.children).toBe(en.dataTools.resetConsequence('Maya', 1));
    await hold('hold-reset', 1000);
    await fireEvent(screen.getByTestId('hold-reset'), 'pressOut');
    expect(await repos.backup.counts(maya.id)).toMatchObject({ games: 1 });
    await hold('hold-reset');
    await waitFor(() => expect(screen.getByTestId('data-done')).toBeTruthy());
    expect(await repos.backup.counts(maya.id)).toEqual({ profiles: 1, games: 0, attempts: 0 });
    expect(await repos.cards.listForProfile(maya.id)).toEqual([cardBefore]);
    expect(await repos.profiles.get(maya.id)).toEqual(maya);
    expect(platform.undoFiles.files.size).toBe(1);
    // Undo brings the game back.
    await fireEvent.press(screen.getByLabelText(en.dataTools.undo));
    await waitFor(() => expect(screen.getByText(en.dataTools.undone)).toBeTruthy());
    expect(await repos.backup.counts(maya.id)).toMatchObject({ games: 1 });
  });
});

describe('Delete all data', () => {
  it('needs the challenge and the hold, empties everything, clears diagnostics, returns to Welcome', async () => {
    await renderTools();
    await fireEvent.press(screen.getByLabelText(en.dataTools.deleteAll));
    expect(screen.getByTestId('challenge-words')).toBeTruthy();
    await solve();
    await waitFor(() => expect(screen.getByTestId('delete-consequence')).toBeTruthy());
    expect(await nicknames()).toEqual(['Maya']);
    await hold('hold-delete-all');
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/'));
    expect(await nicknames()).toEqual([]);
    expect(await services.repos.settings.get('onboarding_done')).toBeNull();
    expect(platform.undoFiles.files.size).toBe(1);
    expect(services.appStore.getState().stepUp).toBeNull();
  });

  it('the undo snapshot from before the delete brings everything back', async () => {
    await renderTools();
    await fireEvent.press(screen.getByLabelText(en.dataTools.deleteAll));
    await solve();
    await waitFor(() => expect(screen.getByTestId('hold-delete-all')).toBeTruthy());
    await hold('hold-delete-all');
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalled());
    await screen.unmount();
    await renderTools();
    await waitFor(() => expect(screen.getByLabelText(en.dataTools.undo)).toBeTruthy());
    await fireEvent.press(screen.getByLabelText(en.dataTools.undo));
    await waitFor(() => expect(screen.getByText(en.dataTools.undone)).toBeTruthy());
    expect(await nicknames()).toEqual(['Maya']);
    expect(await services.repos.settings.get('onboarding_done')).toBe(true);
  });
});

describe('Undo last change', () => {
  it('is not offered with no snapshot, nor after 24 hours (fake clock)', async () => {
    await renderTools();
    expect(screen.queryByLabelText(en.dataTools.undo)).toBeNull();
    await screen.unmount();
    await platform.undoFiles.write(NOW, '{}');
    (services.wallClock as FakeWallClock).set(NOW + 24 * 3600 * 1000 + 1);
    await renderTools();
    await act(async () => {});
    expect(screen.queryByLabelText(en.dataTools.undo)).toBeNull();
    expect(platform.undoFiles.files.size).toBe(0);
  });
});
