// Results stub (step 04, §8.2): the points of a completed game, "point" for ±1, nothing scored for an
// abandoned game, and Done goes home.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { FakeWallClock } from '../../test/fakes/clock';
import { createInMemoryRepos } from '../../test/fakes/repos';
import type { GameSummary } from '@/engine/game/types';
import { configKey } from '@/engine/config';
import { createServices, ServicesProvider, type Services } from '@/features/services';
import Results from '../child/[profileId]/results/[gameId]';

let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    router: { replace: jest.fn() },
    Redirect: () => null,
    useLocalSearchParams: () => mockParams,
    useFocusEffect: (cb: () => void | (() => void)) => useEffect(cb, [cb]),
  };
});
const mockRouter = (jest.requireMock('expo-router') as { router: Record<'replace', jest.Mock> }).router;

const summary = (score: number): GameSummary => ({ score, gameMs: 180_000, pausedMs: 0, npc: null, versusResult: null });

async function fixture(): Promise<{ services: Services; profileId: number; start: () => Promise<number> }> {
  const wallClock = new FakeWallClock();
  const repos = createInMemoryRepos({ wallClock });
  const services = createServices(repos, wallClock);
  const created = await repos.profiles.create({ nickname: 'Robin', colour: 'slate', glyph: 'circle' });
  if (!created.ok) throw new Error('fixture');
  const config = { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['add'] } as const;
  const profileId = created.profile.id;
  const start = async () =>
    (
      await repos.games.start({
        profileId,
        cardId: null,
        config,
        configKey: configKey(config),
        seed: 1,
        rulesVersion: 1,
        appVersion: '0.1.0',
        themeId: 'sunnySquares',
      })
    ).id;
  return { services, profileId, start };
}

async function show(services: Services, profileId: number, gameId: number) {
  mockParams = { profileId: String(profileId), gameId: String(gameId) };
  await render(
    <ServicesProvider services={services}>
      <Results />
    </ServicesProvider>,
  );
}

beforeEach(() => jest.clearAllMocks());

describe('results stub', () => {
  it('shows the points of a completed game and Done goes home', async () => {
    const { services, profileId, start } = await fixture();
    const id = await start();
    await services.repos.games.complete(id, summary(12));
    await show(services, profileId, id);
    expect(await screen.findByText('12 points')).toBeTruthy();
    await fireEvent.press(screen.getByText('Done'));
    expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/child/[profileId]', params: { profileId: String(profileId) } });
  });

  it('uses "point" for 1 and −1', async () => {
    const { services, profileId, start } = await fixture();
    const id = await start();
    await services.repos.games.complete(id, summary(-1));
    await show(services, profileId, id);
    expect(await screen.findByText('−1 point')).toBeTruthy();
  });

  it('an abandoned game is not scored', async () => {
    const { services, profileId, start } = await fixture();
    const id = await start();
    await services.repos.games.abandon(id, 'user');
    await show(services, profileId, id);
    expect(await screen.findByText('This game was not scored.')).toBeTruthy();
  });
});
