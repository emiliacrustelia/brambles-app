// A44: PRAGMA wal_checkpoint(TRUNCATE) runs when the app goes to the background, and only then.
import { FakeWallClock } from '../../../test/fakes/clock';
import { FakeAppState } from '../../../test/fakes/platform';
import { createInMemoryRepos } from '../../../test/fakes/repos';
import { AppError } from '@/errors/codes';
import { bindCheckpointToAppState } from './checkpointOnBackground';

describe('bindCheckpointToAppState', () => {
  it('checkpoints on background only, and stops after unbind', () => {
    const repos = createInMemoryRepos({ wallClock: new FakeWallClock() });
    const checkpoint = jest.spyOn(repos.backup, 'checkpoint');
    const appState = new FakeAppState();
    const unbind = bindCheckpointToAppState(repos, appState);
    appState.emit('inactive');
    appState.emit('active');
    expect(checkpoint).not.toHaveBeenCalled();
    appState.emit('background');
    expect(checkpoint).toHaveBeenCalledTimes(1);
    unbind();
    appState.emit('background');
    expect(checkpoint).toHaveBeenCalledTimes(1);
  });

  it('a failed checkpoint does not throw into AppState', async () => {
    const repos = createInMemoryRepos({ wallClock: new FakeWallClock() });
    jest.spyOn(repos.backup, 'checkpoint').mockRejectedValue(new AppError('DB_CHECKPOINT_FAILED'));
    const appState = new FakeAppState();
    bindCheckpointToAppState(repos, appState);
    expect(() => appState.emit('background')).not.toThrow();
    await Promise.resolve();
  });
});
