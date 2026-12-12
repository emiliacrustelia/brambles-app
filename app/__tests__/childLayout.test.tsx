// The child area renders inside ThemeProvider with the profile's theme_pref and light_theme (§9.4).
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { notifyProfileThemeSaved } from '@/features/themes/themeSync';
import { FakeWallClock } from '../../test/fakes/clock';
import { createInMemoryRepos } from '../../test/fakes/repos';
import { createServices, ServicesProvider } from '@/features/services';
import ChildLayout from '../child/[profileId]/_layout';

let mockProfileId = '1';
let lastRepos: { repos: ReturnType<typeof createInMemoryRepos>; id: number } | null = null;
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  const { useEffect } = jest.requireActual('react');
  return {
    Stack: () => <Text testID="stack">child stack</Text>,
    useLocalSearchParams: () => ({ profileId: mockProfileId }),
    useFocusEffect: (cb: () => void | (() => void)) => useEffect(cb, [cb]),
  };
});
jest.mock('@/theme/ThemeProvider', () => {
  const { Text, View } = jest.requireActual('react-native');
  return {
    ThemeProvider: ({ pref, lightTheme, children }: { pref: string; lightTheme: string; children: unknown }) => (
      <View>
        <Text testID="theme-props">{`${pref}|${lightTheme}`}</Text>
        {children as never}
      </View>
    ),
  };
});

async function renderFor(update?: { themePref: 'sunnySquares'; lightTheme: 'cairn' }) {
  const wallClock = new FakeWallClock();
  const repos = createInMemoryRepos({ wallClock });
  const created = await repos.profiles.create({ nickname: 'Ada', colour: 'sky', glyph: 'star' });
  if (!created.ok) throw new Error('setup');
  if (update) await repos.profiles.update(created.profile.id, update);
  mockProfileId = String(created.profile.id);
  lastRepos = { repos, id: created.profile.id };
  return render(
    <ServicesProvider services={createServices(repos, wallClock)}>
      <ChildLayout />
    </ServicesProvider>,
  );
}

describe('child layout theme', () => {
  it('new profiles: auto + Sunny Squares (A35)', async () => {
    await renderFor();
    await waitFor(() => expect(screen.getByTestId('theme-props').props.children).toBe('auto|sunnySquares'));
    expect(screen.getByTestId('stack')).toBeTruthy();
  });

  it("passes the profile's stored preference", async () => {
    await renderFor({ themePref: 'sunnySquares', lightTheme: 'cairn' });
    await waitFor(() => expect(screen.getByTestId('theme-props').props.children).toBe('sunnySquares|cairn'));
  });

  it('re-reads the profile when the picker saves a theme, so the context updates at once', async () => {
    await renderFor();
    await waitFor(() => expect(screen.getByTestId('theme-props').props.children).toBe('auto|sunnySquares'));
    await lastRepos!.repos.profiles.update(lastRepos!.id, { themePref: 'lanternHour' });
    await act(async () => notifyProfileThemeSaved());
    await waitFor(() => expect(screen.getByTestId('theme-props').props.children).toBe('lanternHour|sunnySquares'));
  });
});
