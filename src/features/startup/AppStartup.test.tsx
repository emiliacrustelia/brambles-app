// Root startup (PLAN §8.2 Startup): the routes render inside ServicesProvider after the sequence,
// the splash hides once, and a migration failure shows safe mode with the typed code only.
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';
import { FakeWallClock } from '../../../test/fakes/clock';
import { FakeAppState } from '../../../test/fakes/platform';
import { createInMemoryRepos } from '../../../test/fakes/repos';
import { useServices } from '../services';
import { AppStartup } from './AppStartup';
import type { OpenDatabase } from './startup';

jest.mock('@/theme/fonts', () => ({ useAppFonts: () => [true, null] }));

function Child() {
  const { repos } = useServices();
  return <Text testID="routes">{repos ? 'routes' : ''}</Text>;
}

const wallClock = new FakeWallClock();

function renderStartup(openDatabase: OpenDatabase, onReady = jest.fn()) {
  return render(
    <AppStartup openDatabase={openDatabase} appState={new FakeAppState()} wallClock={wallClock} onReady={onReady}>
      <Child />
    </AppStartup>,
  );
}

describe('AppStartup', () => {
  it('renders nothing until startup settles, then the routes with services, and hides the splash once', async () => {
    const onReady = jest.fn();
    let open!: (v: Awaited<ReturnType<OpenDatabase>>) => void;
    const pending = new Promise<Awaited<ReturnType<OpenDatabase>>>((r) => (open = r));
    await renderStartup(() => pending, onReady);
    expect(screen.queryByTestId('routes')).toBeNull();
    expect(onReady).not.toHaveBeenCalled();
    open({ ok: true, repos: createInMemoryRepos({ wallClock }) });
    await waitFor(() => expect(screen.getByTestId('routes')).toBeTruthy());
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it('a migration failure shows safe mode with the code and no routes; Try again reruns startup', async () => {
    const onReady = jest.fn();
    const openDatabase = jest
      .fn<ReturnType<OpenDatabase>, []>()
      .mockResolvedValueOnce({ ok: false, code: 'DB_MIGRATION_FAILED' })
      .mockResolvedValueOnce({ ok: true, repos: createInMemoryRepos({ wallClock }) });
    await renderStartup(openDatabase, onReady);
    await waitFor(() => expect(screen.getByTestId('safe-mode')).toBeTruthy());
    expect(screen.getByText('Something went wrong opening saved games')).toBeTruthy();
    expect(screen.getByTestId('safe-mode-code').props.children).toBe('Code: DB_MIGRATION_FAILED');
    expect(screen.queryByTestId('routes')).toBeNull();
    expect(onReady).toHaveBeenCalledTimes(1);

    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByTestId('routes')).toBeTruthy());
    expect(openDatabase).toHaveBeenCalledTimes(2);
  });

  it('a restore_in_progress marker starts safe mode with RESTORE_INTERRUPTED, no routes; Delete all then starts clean', async () => {
    const repos = createInMemoryRepos({ wallClock });
    await repos.profiles.create({ nickname: 'Maya', colour: 'slate', glyph: 'circle' });
    await repos.settings.set('restore_in_progress', true);
    const openDatabase = jest.fn<ReturnType<OpenDatabase>, []>().mockResolvedValue({ ok: true, repos });
    await renderStartup(openDatabase);
    await waitFor(() => expect(screen.getByTestId('safe-mode')).toBeTruthy());
    expect(screen.getByTestId('safe-mode-code').props.children).toBe('Code: RESTORE_INTERRUPTED');
    expect(screen.queryByTestId('routes')).toBeNull();
    expect(screen.queryByText('Maya')).toBeNull();
    // The data is untouched until the parent chooses.
    expect((await repos.profiles.list()).length).toBe(1);
    await repos.backup.deleteAll(); // what the gated Delete all does; the marker goes with it
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByTestId('routes')).toBeTruthy());
  });
});
