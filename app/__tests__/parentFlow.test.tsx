// Integration (03z): the parent flow writes through the real repositories (src/db/repos) over
// better-sqlite3 with the app's migration SQL, not the in-memory fakes: add a child, save a card,
// start a game, and see the card on the child's home.
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type Database from 'better-sqlite3';
import type { ReactElement } from 'react';
import { FakeWallClock } from '../../test/fakes/clock';
import { betterSqliteDriver } from '../../test/sql/driver';
import { openMigratedDb } from '../../test/sql/migrate';
import { createRepos } from '@/db/repos';
import { createServices, ServicesProvider, type Services } from '@/features/services';
import ChildHomeScreen from '../child/[profileId]/index';
import NewProfile from '../parent/profiles/new';
import Setup from '../parent/setup/[profileId]';

let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
    Redirect: () => null,
    useLocalSearchParams: () => mockParams,
    useFocusEffect: (cb: () => void | (() => void)) => useEffect(cb, [cb]),
  };
});

const mockRouter = (jest.requireMock('expo-router') as { router: Record<'push' | 'replace' | 'back', jest.Mock> }).router;

let db: Database.Database;
let services: Services;

beforeEach(() => {
  jest.clearAllMocks();
  db = openMigratedDb();
  const wallClock = new FakeWallClock();
  wallClock.set(1_800_000_000_000);
  services = createServices(createRepos(betterSqliteDriver(db), wallClock), wallClock);
});

afterEach(() => db.close());

const renderWith = (ui: ReactElement) => render(<ServicesProvider services={services}>{ui}</ServicesProvider>);

async function addChild(nickname: string): Promise<number> {
  await renderWith(<NewProfile />);
  await fireEvent.changeText(screen.getByTestId('nickname-input'), nickname);
  await fireEvent.press(screen.getByLabelText('Save'));
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalled());
  const row = db.prepare('SELECT id FROM profile WHERE nickname = ?').get(nickname) as { id: number };
  await screen.unmount();
  return row.id;
}

describe('parent flow through the real repositories', () => {
  it('the first child is stored in SQLite, ends onboarding and opens setup', async () => {
    const id = await addChild('Maya');
    expect(db.prepare('SELECT nickname, theme_pref, light_theme FROM profile').all()).toEqual([
      { nickname: 'Maya', theme_pref: 'auto', light_theme: 'sunnySquares' },
    ]);
    expect(await services.repos.settings.get('onboarding_done')).toBe(true);
    expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/parent/setup/[profileId]', params: { profileId: String(id) } });
  });

  it('Save for later stores a validated card; Start now opens an in_progress game; the child home lists it', async () => {
    const id = await addChild('Maya');
    mockParams = { profileId: String(id) };
    mockRouter.replace.mockClear();

    await renderWith(<Setup />);
    expect(await screen.findByText('Best for this setup: —')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('More minutes'));
    await waitFor(() => expect(screen.getByText('4 min')).toBeTruthy());
    await fireEvent.press(screen.getByLabelText('Save for later'));
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/parent'));
    expect(db.prepare('SELECT profile_id, config_key FROM game_card').all()).toEqual([
      { profile_id: id, config_key: 'r1|sprint|d=240|f=gentle|ops=add+sub+mul+div' },
    ]);

    await fireEvent.press(screen.getByLabelText('Start now'));
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/play/[gameId]' })));
    // The same setup reuses its card (A2); the game row is in_progress for that card.
    expect(db.prepare('SELECT COUNT(*) AS n FROM game_card').get()).toEqual({ n: 1 });
    const game = db.prepare('SELECT status, profile_id, config_key FROM game').get();
    expect(game).toEqual({ status: 'in_progress', profile_id: id, config_key: 'r1|sprint|d=240|f=gentle|ops=add+sub+mul+div' });
    await screen.unmount();

    await renderWith(<ChildHomeScreen />);
    expect(await screen.findByText('Hi, Maya')).toBeTruthy();
    expect(screen.getByLabelText('Play again: Sprint · 4 min · + − × ÷')).toBeTruthy();
  });
});
