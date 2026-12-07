import { FakeWallClock } from '../../../test/fakes/clock';
import { createInMemoryRepos } from '../../../test/fakes/repos';
import type { GameConfig } from '@/engine/game/types';
import { saveCard, startCard } from './saveAndStart';
import {
  COUNTDOWN_MAX,
  COUNTDOWN_MIN,
  DEFAULT_SETUP,
  SPRINT_MAX,
  SPRINT_MIN,
  cardTitle,
  setupConfigKey,
  stepCountdown,
  stepSprint,
  toConfig,
  toggleOp,
  type SetupState,
} from './setupConfig';

describe('setup validation', () => {
  it('defaults: Sprint 3 min, Countdown 5 s, all operations, focus off', () => {
    expect(DEFAULT_SETUP.sprintMinutes).toBe(3);
    expect(DEFAULT_SETUP.countdownSec).toBe(5);
    expect(DEFAULT_SETUP.ops).toEqual(['add', 'sub', 'mul', 'div']);
    expect(toConfig(DEFAULT_SETUP)).toEqual({
      mode: 'sprint',
      durationSec: 180,
      ops: ['add', 'sub', 'mul', 'div'],
      focus: 'off',
    });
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
});
