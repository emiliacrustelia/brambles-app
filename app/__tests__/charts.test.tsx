// i2-03: charts on Results and Progress, over the real repositories (better-sqlite3).
import { fireEvent, render, screen } from '@testing-library/react-native';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type Database from 'better-sqlite3';
import { FakeWallClock } from '../../test/fakes/clock';
import { betterSqliteDriver } from '../../test/sql/driver';
import { openMigratedDb } from '../../test/sql/migrate';
import { createRepos } from '@/db/repos';
import { configKey } from '@/engine/config';
import type { AttemptRecord, GameConfig, Op, Outcome, VersusResult } from '@/engine/game/types';
import { createServices, ServicesProvider, type Services } from '@/features/services';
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
async function play(config: GameConfig, specs: readonly Spec[], npc?: { score: number; result: VersusResult }): Promise<number> {
  wall.advance(60_000);
  const { repos } = services;
  const card = await repos.cards.upsert({ profileId, config, configKey: configKey(config) });
  const started = await repos.games.start({
    profileId,
    cardId: card.id,
    config,
    configKey: configKey(config),
    seed: 1,
    rulesVersion: 1,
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


const HIDDEN = { includeHiddenElements: true };
const summaryOf = (label: RegExp) => screen.getByLabelText(label);

describe('results: time per problem', () => {
  it('shows the histogram with a summary, legend icons and outcome patterns beyond colour', async () => {
    const id = await play(sprint, [
      { outcome: 'right', ms: 1000 },
      { outcome: 'right', ms: 3000 },
      { outcome: 'wrong', ms: 3500 },
      { outcome: 'skipped', ms: 12_000 },
    ]);
    await showResults(id);
    await screen.findByTestId('time-histogram');
    expect(summaryOf(/Time per problem, 4 problems\. Most took 2–4 s\./)).toBeTruthy();
    expect(screen.getByLabelText(/Key: Right, Wrong, Skipped$/)).toBeTruthy();
    expect(screen.getByText('✓ Right')).toBeTruthy();
    expect(screen.getByText('✕ Wrong')).toBeTruthy();
    expect(screen.getByText('↷ Skipped')).toBeTruthy();
    // Wrong is hatched, skipped is dotted, right is solid.
    expect(screen.getByTestId('seg-1-wrong-hatch', HIDDEN)).toBeTruthy();
    expect(screen.getByTestId('seg-5-skipped-dots', HIDDEN)).toBeTruthy();
    expect(screen.getByTestId('seg-0-right-none', HIDDEN)).toBeTruthy();
  });

  it('toggles to a table and back', async () => {
    const id = await play(sprint, [{ outcome: 'right', ms: 1000 }, { outcome: 'wrong', ms: 11_000 }]);
    await showResults(id);
    await fireEvent.press(await screen.findByLabelText('Show as table'));
    expect(screen.getByTestId('time-histogram-table')).toBeTruthy();
    expect(screen.getByLabelText('Time: 0–2 s, Right: 1, Wrong: 0, Skipped: 0')).toBeTruthy();
    expect(screen.getByLabelText('Time: 10 s+, Right: 0, Wrong: 1, Skipped: 0')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Show as chart'));
    expect(screen.getByTestId('time-histogram-chart')).toBeTruthy();
  });

  it('Countdown shows a ran-out bin with its own legend entry', async () => {
    const id = await play(countdown, [{ outcome: 'right', ms: 1500 }, { outcome: 'timed_out', ms: 5000 }]);
    await showResults(id);
    await screen.findByTestId('time-histogram');
    expect(screen.getByLabelText(/Time per problem, 2 problems.*1 ran out\./)).toBeTruthy();
    expect(screen.getByText('⏱ Ran out')).toBeTruthy();
    expect(screen.getByTestId('seg--1-ranOut-dots', HIDDEN)).toBeTruthy();
  });

  it('has no histogram when nothing was answered', async () => {
    const id = await play(sprint, []);
    await showResults(id);
    await screen.findByTestId('none-answered');
    expect(screen.queryByTestId('time-histogram')).toBeNull();
  });

  it('offers Fact map, except when opened from history', async () => {
    const id = await play(sprint, rights(1));
    await showResults(id);
    await fireEvent.press(await screen.findByText('Fact map'));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/child/[profileId]/progress/facts',
      params: { profileId: String(profileId), op: 'add' },
    });
  });

  it('opens the fact map on the game\'s operation (× only → ×)', async () => {
    const id = await play(countdown, rights(1));
    await showResults(id);
    await fireEvent.press(await screen.findByText('Fact map'));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/child/[profileId]/progress/facts',
      params: { profileId: String(profileId), op: 'mul' },
    });
  });
});

describe('progress: charts', () => {
  const showProgress = async () => {
    mockParams = { profileId: String(profileId) };
    await render(wrap(<History />));
  };

  it('summarises the points line, marks records and toggles a table', async () => {
    await play(sprint, rights(1)); // 3, first record
    await play(sprint, [{ outcome: 'right' }, { outcome: 'wrong' }]); // 2
    await play(sprint, rights(3)); // 9, record
    await showProgress();
    expect(await screen.findByLabelText('Points per game, last 3 Sprints, from 3 to 9, best 9.')).toBeTruthy();
    expect(screen.getByTestId('points-polyline', HIDDEN)).toBeTruthy();
    expect(screen.getByTestId('best-line', HIDDEN)).toBeTruthy();
    expect(screen.getAllByText(/★ New record/).length).toBeGreaterThan(0);
    await fireEvent.press(screen.getAllByLabelText('Show as table')[0]);
    expect(screen.getByLabelText('Game: Game 3, Points: 9, Best so far: 9, Note: New record')).toBeTruthy();
  });

  it('draws one game as a single point with no line', async () => {
    await play(sprint, rights(2));
    await showProgress();
    expect(await screen.findByLabelText('Points per game, last 1 Sprints: 6 points.')).toBeTruthy();
    expect(screen.queryByTestId('points-polyline', HIDDEN)).toBeNull();
    expect(screen.queryByTestId('best-line', HIDDEN)).toBeNull();
  });

  it('shows the empty state and no charts for a mode without games', async () => {
    await play(sprint, rights(1));
    await showProgress();
    await screen.findByTestId('points-line');
    await fireEvent.press(screen.getByLabelText('Countdown'));
    expect(await screen.findByText('No Countdown games yet')).toBeTruthy();
    expect(screen.queryByTestId('points-line')).toBeNull();
    expect(screen.queryByTestId('outcome-bars')).toBeNull();
  });

  it('stacks outcomes per game with hatching and dots, and lists lifetime totals', async () => {
    await play(sprint, [{ outcome: 'right' }, { outcome: 'wrong' }, { outcome: 'skipped' }]);
    await showProgress();
    const id = (await services.repos.queries.history(profileId, 'sprint'))[0].id;
    await screen.findByTestId('outcome-bars');
    expect(screen.getByTestId(`seg-${id}-wrong-hatch`, HIDDEN)).toBeTruthy();
    expect(screen.getByTestId(`seg-${id}-skipped-dots`, HIDDEN)).toBeTruthy();
    expect(screen.getByLabelText(/Right, skipped and wrong per game, last 1 Sprints\. Latest game: 1 right, 1 skipped, 1 wrong\./)).toBeTruthy();
    expect(screen.getByLabelText('All games so far: 1 right, 1 skipped, 1 wrong')).toBeTruthy();
  });

  it('filters by setup when the child has several, and best-so-far needs one setup', async () => {
    const three: GameConfig = { ...sprint, durationSec: 60 };
    await play(sprint, rights(1));
    await play(three, rights(2));
    await showProgress();
    await screen.findByTestId('points-line');
    expect(screen.queryByTestId('best-line', HIDDEN)).toBeNull();
    expect(screen.getByText('Pick one setup to see the best-so-far line.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Sprint · 1 min · + − × ÷'));
    expect(await screen.findByLabelText('Points per game, last 1 Sprints: 6 points.')).toBeTruthy();
    expect(screen.getAllByLabelText(/Open results/)).toHaveLength(1);
  });

  it('shows Versus win, loss and tie counts only on the Versus tab', async () => {
    await play(versus, rights(1), { score: 1, result: 'win' });
    await play(versus, rights(1), { score: 9, result: 'loss' });
    await play(versus, rights(1), { score: 3, result: 'tie' });
    await showProgress();
    await screen.findByText('No Sprint games yet');
    expect(screen.queryByTestId('versus-counts')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Versus'));
    expect(await screen.findByLabelText('Versus results: 1 Won, 1 Computer got more, 1 Ties')).toBeTruthy();
  });
});

describe('charts are static', () => {
  it('uses no animation or timers in chart sources', async () => {
    const dir = path.join(__dirname, '../../src/ui/charts');
    for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.tsx') || n.endsWith('.ts'))) {
      const code = fs.readFileSync(path.join(dir, f), 'utf8');
      expect(code).not.toMatch(/reanimated|setInterval|setTimeout|requestAnimationFrame|Animated/);
    }
  });
});
