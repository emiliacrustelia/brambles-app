import { FakeWallClock } from '../../../test/fakes/clock';
import { createInMemoryRepos } from '../../../test/fakes/repos';
import { validateConfig } from '@/engine/config';
import type { GameConfig } from '@/engine/game/types';
import { saveCard, startCard } from './saveAndStart';
import {
  COUNTDOWN_MAX,
  COUNTDOWN_MIN,
  DEFAULT_SETUP,
  SPRINT_MAX,
  SPRINT_MIN,
  cardTitle,
  describeCustomNpc,
  slowestSec,
  setupConfigKey,
  stepCountdown,
  stepSprint,
  toConfig,
  toggleOp,
  type SetupState,
  FOCUS_CHOICES,
} from './setupConfig';

describe('setup validation', () => {
  it('defaults: Sprint 3 min, Countdown 5 s, all operations, focus Gentle (§4.5)', () => {
    expect(DEFAULT_SETUP.sprintMinutes).toBe(3);
    expect(DEFAULT_SETUP.countdownSec).toBe(5);
    expect(DEFAULT_SETUP.ops).toEqual(['add', 'sub', 'mul', 'div']);
    expect(toConfig(DEFAULT_SETUP)).toEqual({
      mode: 'sprint',
      durationSec: 180,
      ops: ['add', 'sub', 'mul', 'div'],
      focus: 'gentle',
    });
  });

  it('carries the chosen Practice focus into the config and its key (§2.6 f=)', () => {
    for (const focus of FOCUS_CHOICES) {
      expect(toConfig({ ...DEFAULT_SETUP, focus }).focus).toBe(focus);
      expect(setupConfigKey({ ...DEFAULT_SETUP, focus })).toContain(`|f=${focus}|`);
    }
    expect(FOCUS_CHOICES).toEqual(['off', 'gentle', 'strong']);
  });

  it('Sprint length steps 3-10 min and stops at both ends', () => {
    let s = DEFAULT_SETUP;
    expect(stepSprint(s, -1).sprintMinutes).toBe(SPRINT_MIN);
    for (let i = 0; i < 20; i++) s = stepSprint(s, 1);
    expect(s.sprintMinutes).toBe(SPRINT_MAX);
    expect((toConfig(s) as { durationSec: number }).durationSec).toBe(600);
  });

  it('Countdown seconds step 2-20 and stop at both ends', () => {
    let s: SetupState = { ...DEFAULT_SETUP, mode: 'countdown' };
    for (let i = 0; i < 30; i++) s = stepCountdown(s, -1);
    expect(s.countdownSec).toBe(COUNTDOWN_MIN);
    for (let i = 0; i < 30; i++) s = stepCountdown(s, 1);
    expect(s.countdownSec).toBe(COUNTDOWN_MAX);
    expect(toConfig(s)).toMatchObject({ mode: 'countdown', perProblemSec: 20 });
  });

  it('Versus uses a preset and no custom option', () => {
    for (const npc of ['easy', 'medium', 'hard'] as const) {
      expect(toConfig({ ...DEFAULT_SETUP, mode: 'versus', npc })).toMatchObject({ mode: 'versus', npc: { preset: npc } });
    }
  });

  it('operations are never empty: the last one cannot be turned off', () => {
    let s = DEFAULT_SETUP;
    s = toggleOp(s, 'add');
    s = toggleOp(s, 'sub');
    s = toggleOp(s, 'mul');
    expect(s.ops).toEqual(['div']);
    expect(toggleOp(s, 'div').ops).toEqual(['div']);
    expect(toggleOp(s, 'add').ops).toEqual(['add', 'div']);
  });

  it('identical setups map to the same config key whatever the toggle order', () => {
    const a = toggleOp(toggleOp(DEFAULT_SETUP, 'add'), 'add'); // off then on again
    expect(setupConfigKey(a)).toBe(setupConfigKey(DEFAULT_SETUP));
    expect(setupConfigKey(stepSprint(DEFAULT_SETUP, 1))).not.toBe(setupConfigKey(DEFAULT_SETUP));
  });

  it('card title reads like the child home list', () => {
    expect(cardTitle(toConfig(DEFAULT_SETUP))).toBe('Sprint · 3 min · + − × ÷');
    expect(cardTitle(toConfig({ ...DEFAULT_SETUP, mode: 'countdown', ops: ['mul'] }))).toBe('Countdown · 5 s · ×');
    expect(cardTitle(toConfig({ ...DEFAULT_SETUP, mode: 'versus' }))).toBe('Versus · Medium · + − × ÷');
  });
});

describe('saving and starting cards', () => {
  async function fixture() {
    const wallClock = new FakeWallClock();
    const repos = createInMemoryRepos({ wallClock });
    const created = await repos.profiles.create({ nickname: 'Maya', colour: 'sky', glyph: 'star' });
    if (!created.ok) throw new Error('setup');
    return { repos, profileId: created.profile.id };
  }

  it('an identical setup reuses its card', async () => {
    const { repos, profileId } = await fixture();
    const a = await saveCard(repos, profileId, toConfig(DEFAULT_SETUP));
    const b = await saveCard(repos, profileId, toConfig(DEFAULT_SETUP));
    expect(b.id).toBe(a.id);
    await saveCard(repos, profileId, toConfig(stepSprint(DEFAULT_SETUP, 1)));
    expect(await repos.cards.listForProfile(profileId)).toHaveLength(2);
  });

  it('an invalid config is refused before anything is written', async () => {
    const { repos, profileId } = await fixture();
    const bad = { ...toConfig(DEFAULT_SETUP), durationSec: 150 } as GameConfig;
    await expect(saveCard(repos, profileId, bad)).rejects.toMatchObject({ code: 'ASSERTION_FAILED' });
    const noOps = { ...toConfig(DEFAULT_SETUP), ops: [] } as GameConfig;
    await expect(saveCard(repos, profileId, noOps)).rejects.toMatchObject({ code: 'ASSERTION_FAILED' });
    expect(await repos.cards.listForProfile(profileId)).toHaveLength(0);
  });

  it('starting a card opens an in_progress game and marks the card played', async () => {
    const { repos, profileId } = await fixture();
    const card = await saveCard(repos, profileId, toConfig(DEFAULT_SETUP));
    const { gameId, seed } = await startCard(repos, card, '0.1.0', 'sunnySquares', 7);
    expect(seed).toBe(7);
    const game = await repos.games.get(gameId);
    expect(game).toMatchObject({ status: 'in_progress', cardId: card.id, seed: 7, configKey: card.configKey, themeId: 'sunnySquares' });
    expect((await repos.cards.get(card.id))?.lastPlayedAt).not.toBeNull();
  });

  it('loads the Q9/Q10 snapshot before play on Gentle, holding only earlier attempts (§4.8)', async () => {
    const { repos, profileId } = await fixture();
    const card = await saveCard(repos, profileId, toConfig({ ...DEFAULT_SETUP, ops: ['mul'] }));
    const first = await startCard(repos, card, '0.1.0', 'sunnySquares', 7);
    expect(first.stats).toEqual({ startedAt: first.startedAt, byOp: { mul: { facts: [], pace: [] } } });
    await repos.attempts.insert(first.gameId, profileId, {
      seq: 1, op: 'mul', factRow: 7, factCol: 8, leftOperand: 7, rightOperand: 8, correctAnswer: 56, givenAnswer: 56,
      outcome: 'right', points: 3, shownAtMs: 0, responseMs: 2100, firstKeyMs: 1200, keyPresses: 3, afterCountdown: true, pick: 'new',
    });
    const second = await startCard(repos, card, '0.1.0', 'sunnySquares', 8);
    expect(second.startedAt).toBe(second.stats.startedAt);
    expect(Object.keys(second.stats.byOp)).toEqual(['mul']);
    expect(second.stats.byOp.mul?.facts).toEqual([
      expect.objectContaining({ fact_row: 7, fact_col: 8, outcome: 'right', response_ms: 2100, first_key_ms: 1200, key_presses: 3, after_countdown: 1 }),
    ]);
    expect(second.stats.byOp.mul?.pace).toHaveLength(1);
  });

  it('runs no queries on Off: the bag ignores the snapshot', async () => {
    const { repos, profileId } = await fixture();
    const factRows = jest.spyOn(repos.queries, 'factRows');
    const card = await saveCard(repos, profileId, toConfig({ ...DEFAULT_SETUP, focus: 'off' }));
    const started = await startCard(repos, card, '0.1.0', 'sunnySquares', 7);
    expect(started.stats).toEqual({ startedAt: started.startedAt, byOp: {} });
    expect(factRows).not.toHaveBeenCalled();
  });
});

describe('custom opponent', () => {
  const custom = (c: Partial<SetupState['customNpc']> = {}): SetupState => ({
    ...DEFAULT_SETUP,
    mode: 'versus',
    npc: 'custom',
    customNpc: { ...DEFAULT_SETUP.customNpc, ...c },
  });

  it('formats the config key as in section 2.6 (one decimal)', () => {
    expect(setupConfigKey(custom({ accuracyPct: 90, skipPct: 20, avgSec: 2.5 }))).toMatch(
      /^r\d+\|versus\|d=300\|npc=custom:acc=90,skip=20,avg=2\.5\|f=gentle\|ops=add\+sub\+mul\+div$/,
    );
    expect(setupConfigKey(custom({ avgSec: 10 }))).toContain('avg=10.0');
    expect(setupConfigKey(custom({ avgSec: 1 }))).toContain('avg=1.0');
  });

  it('validates at every edge of the A12 grid', () => {
    for (const accuracyPct of [0, 5, 95, 100])
      for (const skipPct of [0, 5, 95, 100])
        for (const avgSec of [1, 1.5, 9.5, 10])
          expect(validateConfig(toConfig(custom({ accuracyPct, skipPct, avgSec }))).ok).toBe(true);
  });

  it('every step of every stepper is valid', () => {
    for (let a = 0; a <= 100; a += 5) expect(validateConfig(toConfig(custom({ accuracyPct: a, skipPct: a }))).ok).toBe(true);
    for (let a = 1; a <= 10; a += 0.5) expect(validateConfig(toConfig(custom({ avgSec: a }))).ok).toBe(true);
  });

  it('slowest is four times the average; the description is plain', () => {
    expect(slowestSec(2.5)).toBe(10);
    expect(describeCustomNpc({ accuracyPct: 60, skipPct: 10, avgSec: 2.5 })).toBe(
      'Takes about 2.5 s. Right about 60 % of the ones it tries. Skips about 10 %.',
    );
  });

  it('the card title carries the custom values', () => {
    expect(cardTitle(toConfig(custom({ accuracyPct: 90, skipPct: 20, avgSec: 2.5 })))).toBe(
      'Versus · Custom 90 % right, 20 % skips, 2.5 s · + − × ÷',
    );
  });

  it('different values give different cards and records; identical values reuse the card', async () => {
    const repos = createInMemoryRepos({ wallClock: new FakeWallClock() });
    const created = await repos.profiles.create({ nickname: 'Maya', colour: 'sky', glyph: 'star' });
    if (!created.ok) throw new Error('setup');
    const profileId = created.profile.id;
    const a = await saveCard(repos, profileId, toConfig(custom({ accuracyPct: 70 })));
    const b = await saveCard(repos, profileId, toConfig(custom({ accuracyPct: 75 })));
    const again = await saveCard(repos, profileId, toConfig(custom({ accuracyPct: 70 })));
    expect(b.id).not.toBe(a.id);
    expect(b.configKey).not.toBe(a.configKey);
    expect(again.id).toBe(a.id);
  });
});
