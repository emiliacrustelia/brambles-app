// Profile edit: Reset progress and Delete profile (PLAN §8.2, A39): step-up, 3 s hold, the named
// consequence ("Deletes Maya's 42 games. ..."), one pass one action, undo snapshot first.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ProfileDanger } from '@/features/profiles/ProfileDanger';
import { createServices, ServicesProvider, type Services } from '@/features/services';
import { en } from '@/i18n/en';
import type { Profile } from '@/db/types';
import { FakeWallClock } from '../../test/fakes/clock';
import { createFakePlatform } from '../../test/fakes/platform';
import { createInMemoryRepos } from '../../test/fakes/repos';

let services: Services;
let platform: ReturnType<typeof createFakePlatform>;
let maya: Profile;
const onDeleted = jest.fn();
const config = { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['mul'] } as const;
const KEY = 'r1|sprint|d=180|f=off|ops=mul';

beforeEach(async () => {
  jest.clearAllMocks();
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  const wallClock = new FakeWallClock();
  platform = createFakePlatform();
  services = createServices(createInMemoryRepos({ wallClock }), wallClock, { ...platform, wallClock });
  const made = await services.repos.profiles.create({ nickname: 'Maya', colour: 'slate', glyph: 'circle' });
  if (!made.ok) throw new Error('fixture');
  maya = made.profile;
  await services.repos.profiles.create({ nickname: 'Noor', colour: 'sky', glyph: 'star' });
  for (const profile of await services.repos.profiles.list()) {
    for (let i = 0; i < 2; i++) {
      const g = await services.repos.games.start({ profileId: profile.id, cardId: null, config, configKey: KEY, seed: i, rulesVersion: 1, appVersion: '1', themeId: 'sunnySquares' });
      await services.repos.games.complete(g.id, { score: 0, gameMs: 1, pausedMs: 0, npc: null, versusResult: null });
    }
  }
});
afterEach(() => jest.useRealTimers());

const renderDanger = () =>
  render(
    <ServicesProvider services={services}>
      <ProfileDanger profile={maya} onDeleted={onDeleted} random={() => 0} />
    </ServicesProvider>,
  );

async function solve() {
  await act(async () => {});
  for (const d of '100000') await fireEvent.press(screen.getByLabelText(d));
  await fireEvent.press(screen.getByLabelText('Check answer'));
}
async function hold(ms = 3000) {
  await fireEvent(screen.getByTestId('danger-hold'), 'pressIn');
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

describe('ProfileDanger', () => {
  it('Delete profile: challenge, then the named consequence, then a 3 s hold; cascades; undo file written', async () => {
    await renderDanger();
    await fireEvent.press(screen.getByLabelText(en.profileDanger.delete));
    expect(screen.getByTestId('challenge-words')).toBeTruthy();
    expect((await services.repos.profiles.list()).length).toBe(2);
    await solve();
    await waitFor(() => expect(screen.getByTestId('danger-consequence')).toBeTruthy());
    expect(screen.getByTestId('danger-consequence').props.children).toBe(en.dataTools.deleteConsequence('Maya', 2));
    expect(screen.getByTestId('danger-consequence').props.children).toContain('Deletes Maya’s 2 games.');
    await hold(2999);
    await fireEvent(screen.getByTestId('danger-hold'), 'pressOut');
    expect((await services.repos.profiles.list()).length).toBe(2);
    await hold();
    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    expect((await services.repos.profiles.list()).map((p) => p.nickname)).toEqual(['Noor']);
    expect(await services.repos.backup.counts(maya.id)).toEqual({ profiles: 0, games: 0, attempts: 0 });
    expect((await services.repos.backup.counts()).games).toBe(2); // Noor's games stay
    expect(platform.undoFiles.files.size).toBe(1);
    expect(services.appStore.getState().stepUp).toBeNull();
  });

  it('Reset progress keeps the profile and removes only its games', async () => {
    await renderDanger();
    await fireEvent.press(screen.getByLabelText(en.profileDanger.reset));
    await solve();
    await waitFor(() => expect(screen.getByTestId('danger-consequence')).toBeTruthy());
    await hold();
    await waitFor(() => expect(screen.getByTestId('danger-done')).toBeTruthy());
    expect(await services.repos.profiles.get(maya.id)).toEqual(maya);
    expect(await services.repos.backup.counts(maya.id)).toEqual({ profiles: 1, games: 0, attempts: 0 });
    expect((await services.repos.backup.counts()).games).toBe(2);
    expect(onDeleted).not.toHaveBeenCalled();
    // One pass, one action: another reset asks again.
    await fireEvent.press(screen.getByLabelText(en.profileDanger.reset));
    expect(screen.getByTestId('challenge-words')).toBeTruthy();
  });

  it('cancelling after the challenge returns the grant and changes nothing', async () => {
    await renderDanger();
    await fireEvent.press(screen.getByLabelText(en.profileDanger.delete));
    await solve();
    await waitFor(() => expect(screen.getByTestId('danger-consequence')).toBeTruthy());
    await fireEvent.press(screen.getByLabelText(en.dataTools.cancel));
    expect(services.appStore.getState().stepUp).toBeNull();
    expect((await services.repos.profiles.list()).length).toBe(2);
    expect(platform.undoFiles.files.size).toBe(0);
  });

  it('a failed undo snapshot stops the delete with everything in place', async () => {
    platform.undoFiles.failNextWrite = true;
    await renderDanger();
    await fireEvent.press(screen.getByLabelText(en.profileDanger.delete));
    await solve();
    await waitFor(() => expect(screen.getByTestId('danger-consequence')).toBeTruthy());
    await hold();
    await waitFor(() => expect(screen.getByTestId('danger-error').props.children).toBe(en.dataTools.undoSaveFailed));
    expect((await services.repos.profiles.list()).length).toBe(2);
    expect(onDeleted).not.toHaveBeenCalled();
  });
});
