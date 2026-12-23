// Step 05: results screen, history list and child-home additions, over the real repositories
// (better-sqlite3 with the app's migrations).
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import type Database from 'better-sqlite3';
import { FakeWallClock } from '../../test/fakes/clock';
import { betterSqliteDriver } from '../../test/sql/driver';
import { openMigratedDb } from '../../test/sql/migrate';
import { createRepos } from '@/db/repos';
import { configKey, configKeyAt, RULES_VERSION } from '@/engine/config';
import type { AttemptRecord, GameConfig, Op, Outcome, VersusResult } from '@/engine/game/types';
import { createServices, ServicesProvider, type Services } from '@/features/services';
import ChildHomeScreen from '../child/[profileId]/index';
import History from '../child/[profileId]/progress/index';
import Results from '../child/[profileId]/results/[gameId]';

let mockParams: Record<string, string> = {};
let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 412, height: 915, scale: 2.6, fontScale: mockFontScale }),
}));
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
let wall: FakeWallClock;
let profileId: number;

const sprint: GameConfig = { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['add', 'sub', 'mul', 'div'] };
const countdown: GameConfig = { mode: 'countdown', perProblemSec: 5, focus: 'off', ops: ['mul'] };
const versus: GameConfig = { mode: 'versus', npc: { preset: 'medium' }, focus: 'off', ops: ['add'] };

interface Spec {
  readonly outcome: Outcome;
  readonly op?: Op;
  readonly ms?: number;
}
const pointsOf = (o: Outcome) => (o === 'right' ? 3 : o === 'wrong' ? -1 : 0);

/** Plays one game to completion with the given attempts; returns its id. */
async function play(
  config: GameConfig,
  specs: readonly Spec[],
  npc?: { score: number; result: VersusResult },
  rulesVersion?: number,
): Promise<number> {
  wall.advance(60_000);
  const { repos } = services;
  const key = rulesVersion === undefined ? configKey(config) : configKeyAt(config, rulesVersion);
  const card = await repos.cards.upsert({ profileId, config, configKey: key });
  const started = await repos.games.start({
    profileId,
    cardId: card.id,
    config,
    configKey: key,
    seed: 1,
    rulesVersion: rulesVersion ?? 1,
    appVersion: '0.1.0',
    themeId: 'sunnySquares',
  });
  let seq = 0;
  for (const s of specs) {
    seq += 1;
    const attempt: AttemptRecord = {
      seq,
      op: s.op ?? 'mul',
      factRow: 7,
      factCol: 8,
      leftOperand: 7,
      rightOperand: 8,
      correctAnswer: 56,
      givenAnswer: s.outcome === 'right' ? 56 : s.outcome === 'wrong' ? 54 : null,
      outcome: s.outcome,
      points: pointsOf(s.outcome),
      shownAtMs: seq * 10_000,
      responseMs: s.ms ?? 2000,
      firstKeyMs: null,
      keyPresses: 0,
      afterCountdown: false,
      pick: 'bag',
    } as AttemptRecord;
    await repos.attempts.insert(started.id, profileId, attempt);
  }
  const score = specs.reduce((n, s) => n + pointsOf(s.outcome), 0);
  await repos.games.complete(started.id, {
    score,
    gameMs: 180_000,
    pausedMs: 0,
    npc: npc ? { score: npc.score, right: 1, wrong: 0, skipped: 0 } : null,
    versusResult: npc ? npc.result : null,
  });
  return started.id;
}

const rights = (n: number): Spec[] => Array.from({ length: n }, () => ({ outcome: 'right' }));

function wrap(ui: React.ReactElement) {
  return <ServicesProvider services={services}>{ui}</ServicesProvider>;
}

async function showResults(gameId: number, from?: string) {
  mockParams = { profileId: String(profileId), gameId: String(gameId), ...(from ? { from } : {}) };
  await render(wrap(<Results />));
}

beforeEach(async () => {
  jest.clearAllMocks();
  mockFontScale = 1;
  db = openMigratedDb();
  wall = new FakeWallClock(1_800_000_000_000);
  services = createServices(createRepos(betterSqliteDriver(db), wall), wall);
  const created = await services.repos.profiles.create({ nickname: 'Robin', colour: 'slate', glyph: 'circle' });
  if (!created.ok) throw new Error('fixture');
  profileId = created.profile.id;
});
afterEach(() => db.close());

describe('results', () => {
  it('shows points and a badge for every record state', async () => {
    const first = await play(sprint, rights(3)); // 9
    const record = await play(sprint, rights(5)); // 15
    const matched = await play(sprint, rights(5)); // 15
    const none = await play(sprint, rights(1)); // 3
    const cases: [number, string][] = [
      [first, 'First score for these settings'],
      [record, 'New record · Best was 9'],
      [matched, 'Matched your best'],
      [none, 'Best is 15'],
    ];
    for (const [id, text] of cases) {
      await showResults(id);
      expect(await screen.findByText(text)).toBeTruthy();
      expect(screen.getByTestId('record-badge')).toBeTruthy();
      await screen.unmount();
    }
  });

  it('counts right, skipped, wrong, ran out and accuracy; lists slowest and misses', async () => {
    const id = await play(countdown, [
      { outcome: 'right', ms: 1200 },
      { outcome: 'wrong', ms: 3000 },
      { outcome: 'skipped', ms: 900 },
      { outcome: 'timed_out', ms: 5000 },
      { outcome: 'timed_out', ms: 5000 },
    ]);
    await showResults(id);
    expect(await screen.findByLabelText('Right: 1')).toBeTruthy();
    expect(screen.getByLabelText('Skipped: 3, 2 ran out')).toBeTruthy();
    expect(screen.getByLabelText('Wrong: 1')).toBeTruthy();
    expect(screen.getByLabelText('Accuracy: 20%')).toBeTruthy();
    expect(screen.getByText('2 ran out')).toBeTruthy();
    expect(screen.getByText('7 × 8 = 56 · you wrote 54')).toBeTruthy();
    expect(screen.getByText('7 × 8 = 56 · skipped')).toBeTruthy();
    expect(screen.getAllByText('7 × 8 = 56 · ran out')).toHaveLength(2);
    expect(screen.getByLabelText('7 × 8, 3.0 s, Wrong')).toBeTruthy();
    expect(screen.getAllByLabelText('7 × 8, ran out, Ran out')).toHaveLength(2); expect(1).toBeTruthy();
  });

  it('large text wraps the four counts into two rows instead of breaking "Accuracy" (device row 8)', async () => {
    const id = await play(countdown, [{ outcome: 'right', ms: 1200 }]);
    await showResults(id);
    const counts = await screen.findByTestId('results-counts');
    expect(StyleSheet.flatten(counts.props.style).flexWrap).toBeUndefined();

    mockFontScale = 2;
    await showResults(id);
    const wrapped = StyleSheet.flatten((await screen.findAllByTestId('results-counts')).at(-1)?.props.style);
    expect(wrapped.flexWrap).toBe('wrap');
    expect(screen.getAllByLabelText('Accuracy: 100%').length).toBeGreaterThan(0);
  });

  it('says so when nothing was answered, with accuracy "—"', async () => {
    const id = await play(sprint, []);
    await showResults(id);
    expect(await screen.findByText('No problems answered this time')).toBeTruthy();
    expect(screen.getByLabelText('Accuracy: —')).toBeTruthy();
  });

  it('says so when nothing was skipped or wrong', async () => {
    const id = await play(sprint, rights(2));
    await showResults(id);
    expect(await screen.findByText('Nothing skipped or wrong')).toBeTruthy();
  });

  it('shows the Versus line with the theme opponent, calm for a loss', async () => {
    const win = await play(versus, rights(4), { score: 3, result: 'win' }); // 12 vs 3
    await showResults(win);
    expect(await screen.findByText('You 12 · Computer 3 · You won')).toBeTruthy();
    await screen.unmount();
    const loss = await play(versus, rights(1), { score: 9, result: 'loss' });
    await showResults(loss);
    expect(await screen.findByText('You 3 · Computer 9 · Computer got more points this time')).toBeTruthy();
    expect(screen.queryByText(/lost/i)).toBeNull();
    await screen.unmount();
    const tie = await play(versus, rights(1), { score: 3, result: 'tie' });
    await showResults(tie);
    expect(await screen.findByText('You 3 · Computer 3 · Tie')).toBeTruthy();
  });

  it('explains negative scores once: not on a later negative game', async () => {
    const firstNeg = await play(sprint, [{ outcome: 'wrong' }, { outcome: 'wrong' }]);
    const secondNeg = await play(sprint, [{ outcome: 'wrong' }]);
    await showResults(firstNeg);
    expect(await screen.findByText('−2 points')).toBeTruthy();
    expect(screen.getByText('Wrong answers take away 1 point. Skipping takes away nothing.')).toBeTruthy();
    await screen.unmount();
    await showResults(secondNeg);
    expect(await screen.findByText('−1 point')).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText('Right: 0')).toBeTruthy());
    expect(screen.queryByTestId('negative-note')).toBeNull();
  });

  it('Done goes home; Play again starts the same card', async () => {
    const id = await play(sprint, rights(1));
    await showResults(id);
    await fireEvent.press(await screen.findByLabelText('Done'));
    expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/child/[profileId]', params: { profileId: String(profileId) } });
    expect(screen.getByLabelText('Fact map')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Play again'));
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/play/[gameId]' })));
    const rows = db.prepare('SELECT status FROM game ORDER BY id').all();
    expect(rows).toEqual([{ status: 'completed' }, { status: 'in_progress' }]);
  });

  it('from history shows Back only', async () => {
    const id = await play(sprint, rights(1));
    await showResults(id, 'history');
    await fireEvent.press(await screen.findByLabelText('Back'));
    expect(mockRouter.back).toHaveBeenCalled();
    expect(screen.queryByLabelText('Done')).toBeNull();
    expect(screen.queryByLabelText('Play again')).toBeNull();
  });

  it('an abandoned game is not scored', async () => {
    const card = await services.repos.cards.upsert({ profileId, config: sprint, configKey: configKey(sprint) });
    const started = await services.repos.games.start({
      profileId,
      cardId: card.id,
      config: sprint,
      configKey: configKey(sprint),
      seed: 1,
      rulesVersion: 1,
      appVersion: '0.1.0',
      themeId: 'sunnySquares',
    });
    await services.repos.games.abandon(started.id, 'user');
    await showResults(started.id);
    expect(await screen.findByText('This game was not scored.')).toBeTruthy();
  });
});

describe('history', () => {
  it('lists completed games of the mode, newest first, and opens results with Back only', async () => {
    const a = await play(sprint, rights(1));
    const b = await play(sprint, rights(2));
    await play(countdown, rights(1));
    // An abandoned game never appears.
    const card = await services.repos.cards.upsert({ profileId, config: sprint, configKey: configKey(sprint) });
    const ab = await services.repos.games.start({
      profileId,
      cardId: card.id,
      config: sprint,
      configKey: configKey(sprint),
      seed: 1,
      rulesVersion: 1,
      appVersion: '0.1.0',
      themeId: 'sunnySquares',
    });
    await services.repos.games.abandon(ab.id, 'user');

    mockParams = { profileId: String(profileId) };
    await render(wrap(<History />));
    const rows = await screen.findAllByLabelText(/Open results/);
    expect(rows).toHaveLength(2);
    expect(rows[0].props.accessibilityLabel).toContain('6 points');
    expect(rows[1].props.accessibilityLabel).toContain('3 points');
    expect(screen.getAllByText('Sprint · 3 min · + − × ÷').length).toBe(2);

    await fireEvent.press(rows[0]);
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/child/[profileId]/results/[gameId]',
      params: { profileId: String(profileId), gameId: String(b), from: 'history' },
    });
    expect(a).toBeLessThan(b);
  });

  it('marks the setup chip for games played under earlier rules', async () => {
    await play(sprint, rights(2), undefined, RULES_VERSION - 1);
    await play(sprint, rights(3));
    mockParams = { profileId: String(profileId) };
    await render(wrap(<History />));
    await screen.findAllByLabelText(/Open results/);
    const title = 'Sprint · 3 min · + − × ÷';
    const current = screen.getByRole('button', { name: title });
    const earlier = screen.getByRole('button', { name: `${title} (earlier rules)` });

    await fireEvent.press(earlier);
    expect(screen.getAllByLabelText(/Open results/)).toHaveLength(1);
    expect(screen.getByLabelText(/Open results/).props.accessibilityLabel).toContain('6 points');
    await fireEvent.press(current);
    expect(screen.getByLabelText(/Open results/).props.accessibilityLabel).toContain('9 points');
  });

  it('shows a per-mode empty state', async () => {
    await play(sprint, rights(1));
    mockParams = { profileId: String(profileId) };
    await render(wrap(<History />));
    await screen.findAllByLabelText(/Open results/);
    await fireEvent.press(screen.getByLabelText('Countdown'));
    expect(await screen.findByText('No Countdown games yet')).toBeTruthy();
  });
});

describe('child home', () => {
  it('has a Progress button', async () => {
    mockParams = { profileId: String(profileId) };
    await render(wrap(<ChildHomeScreen />));
    await fireEvent.press(await screen.findByLabelText('Progress'));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/child/[profileId]/progress', params: { profileId: String(profileId) } });
  });

  it('shows the abandoned-game notice once', async () => {
    services.appStore.getState().pushNotice({ kind: 'game_abandoned', profileId });
    mockParams = { profileId: String(profileId) };
    await render(wrap(<ChildHomeScreen />));
    expect(await screen.findByText("Your last game wasn't finished, so it wasn't scored.")).toBeTruthy();
    // Leaving the screen without tapping OK also dismisses it.
    await screen.unmount();
    expect(services.appStore.getState().notices).toHaveLength(0);
    await render(wrap(<ChildHomeScreen />));
    await screen.findByText('Hi, Robin');
    expect(screen.queryByTestId('notice')).toBeNull();
    await act(async () => {});
  });

  it('OK dismisses the notice', async () => {
    services.appStore.getState().pushNotice({ kind: 'game_abandoned', profileId });
    mockParams = { profileId: String(profileId) };
    await render(wrap(<ChildHomeScreen />));
    await fireEvent.press(await screen.findByLabelText('OK'));
    expect(screen.queryByTestId('notice')).toBeNull();
  });
});
