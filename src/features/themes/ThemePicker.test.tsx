// Theme picker (PLAN §8.2, §9.4, A35): previews, Automatic and the Light look row, what a choice
// writes, and that scores and records are not touched.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { createPlayHarness, type PlayHarness } from '../../../test/play/harness';
import { themeOrder, themes } from '@/theme/themes';
import type { ThemePref } from '@/theme/types';
import { LIGHT_LOOKS, ThemePicker } from './ThemePicker';
import { saveThemeChoice } from './saveTheme';
import { notifyProfileThemeSaved, onProfileThemeSaved } from './themeSync';

jest.mock('react-native-reanimated', () => jest.requireActual('../../../test/mocks/reanimated'));

async function picker(props: Partial<React.ComponentProps<typeof ThemePicker>> = {}) {
  const onPick = jest.fn();
  const onPickLight = jest.fn();
  const onBack = jest.fn();
  const utils = await render(
    <ThemePicker pref="auto" lightTheme="sunnySquares" colorScheme="light" onPick={onPick} onPickLight={onPickLight} onBack={onBack} {...props} />,
  );
  return { onPick, onPickLight, onBack, ...utils };
}

describe('ThemePicker', () => {
  it('shows four previews with name and description, and Automatic', async () => {
    await picker();
    for (const id of themeOrder) {
      expect(screen.getByRole('radio', { name: `${themes[id].name}. ${themes[id].description}` })).toBeTruthy();
      expect(screen.getByTestId(`preview-${id}`, { includeHiddenElements: true })).toBeTruthy();
    }
    expect(screen.getByRole('radio', { name: /^Automatic/ })).toBeTruthy();
    expect(screen.getByText('Themes change the look, not the scores')).toBeTruthy();
  });

  it('Automatic is selected for a new profile and names the active theme', async () => {
    await picker();
    expect(screen.getByRole('radio', { name: /^Automatic/ })).toHaveProp('accessibilityState', { checked: true, selected: true });
    expect(screen.getByTestId('theme-active-now')).toHaveTextContent('Right now: Sunny Squares');
  });

  it('Automatic shows Lantern Hour in dark and the light look otherwise', async () => {
    await picker({ colorScheme: 'dark' });
    expect(screen.getByTestId('theme-active-now')).toHaveTextContent('Right now: Lantern Hour');
  });

  it('the Light look row shows only while Automatic is selected, with the three daytime themes', async () => {
    await picker();
    const group = screen.getByLabelText('Light look');
    expect(group).toBeTruthy();
    expect(LIGHT_LOOKS).toEqual(['sunnySquares', 'squaredPaper', 'cairn']);
    expect(screen.getByRole('radio', { name: 'Cairn' })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'Lantern Hour' })).toBeNull();
  });

  it('the Light look row is hidden once a fixed theme is selected', async () => {
    await picker({ pref: 'cairn' });
    expect(screen.queryByLabelText('Light look')).toBeNull();
  });

  it('choosing a tile, Automatic or a light look calls the right handler', async () => {
    const { onPick, onPickLight } = await picker({ pref: 'cairn' });
    await fireEvent.press(screen.getByTestId('theme-lanternHour'));
    expect(onPick).toHaveBeenCalledWith('lanternHour');
    await fireEvent.press(screen.getByTestId('theme-auto'));
    expect(onPick).toHaveBeenCalledWith('auto');
    expect(onPickLight).not.toHaveBeenCalled();
  });

  it('the selected tile is marked with text and state, not colour alone', async () => {
    await picker({ pref: 'lanternHour' });
    expect(screen.getByTestId('theme-lanternHour')).toHaveProp('accessibilityState', { checked: true, selected: true });
    expect(screen.getByText('✓ Selected')).toBeTruthy();
  });

  it('the Light look row calls onPickLight', async () => {
    const { onPickLight, onPick } = await picker();
    await fireEvent.press(screen.getByRole('radio', { name: 'Squared Paper' }));
    expect(onPickLight).toHaveBeenCalledWith('squaredPaper');
    expect(onPick).not.toHaveBeenCalled();
  });
});

describe('saveThemeChoice', () => {
  let h: PlayHarness;
  afterEach(() => h.close());

  const counts = () => ({
    games: (h.db.prepare('SELECT COUNT(*) AS n FROM game').get() as { n: number }).n,
    attempts: (h.db.prepare('SELECT COUNT(*) AS n FROM attempt').get() as { n: number }).n,
  });

  it('the Light look row writes light_theme and leaves theme_pref; a fixed pick leaves light_theme', async () => {
    h = await createPlayHarness();
    const p = h.profile;
    expect(p.themePref).toBe('auto');
    expect(p.lightTheme).toBe('sunnySquares');

    const next = await saveThemeChoice(h.services, p, { kind: 'light', light: 'cairn' }, 'light');
    expect(next).toEqual({ themePref: 'auto', lightTheme: 'cairn' });
    const afterLight = await h.services.repos.profiles.get(p.id);
    expect(afterLight).toMatchObject({ themePref: 'auto', lightTheme: 'cairn' });

    await saveThemeChoice(h.services, afterLight!, { kind: 'pref', pref: 'squaredPaper' }, 'light');
    const afterFixed = await h.services.repos.profiles.get(p.id);
    expect(afterFixed).toMatchObject({ themePref: 'squaredPaper', lightTheme: 'cairn' });

    await saveThemeChoice(h.services, afterFixed!, { kind: 'pref', pref: 'auto' as ThemePref }, 'light');
    expect(await h.services.repos.profiles.get(p.id)).toMatchObject({ themePref: 'auto', lightTheme: 'cairn' });
  });

  it("swaps the preloaded sound set to the resolved theme's set", async () => {
    h = await createPlayHarness();
    await saveThemeChoice(h.services, h.profile, { kind: 'pref', pref: 'cairn' }, 'light');
    await saveThemeChoice(h.services, { ...h.profile, themePref: 'auto' }, { kind: 'pref', pref: 'auto' }, 'dark');
    await saveThemeChoice(h.services, { ...h.profile, themePref: 'auto' }, { kind: 'light', light: 'squaredPaper' }, 'light');
    expect(h.platform.sound.preloaded).toEqual(['stone', 'chime', 'pencil']);
  });

  it('notifies the child layout and touches no game or attempt rows', async () => {
    h = await createPlayHarness();
    await h.start();
    const before = counts();
    const seen = jest.fn();
    const off = onProfileThemeSaved(seen);
    await saveThemeChoice(h.services, h.profile, { kind: 'pref', pref: 'lanternHour' }, 'light');
    off();
    notifyProfileThemeSaved();
    expect(seen).toHaveBeenCalledTimes(1);
    expect(counts()).toEqual(before);
  });
});
