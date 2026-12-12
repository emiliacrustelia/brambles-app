import { act, render, screen } from '@testing-library/react-native';
import { Text, useColorScheme } from 'react-native';
import { BUILT_THEMES, resolveTheme } from './resolveTheme';
import { ThemeProvider } from './ThemeProvider';
import { themeOrder, type ThemeId } from './themes';
import { useTheme, useThemeControls } from './useTheme';
import type { ColorSchemeName } from './types';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ default: jest.fn(), __esModule: true }));

const schemes: ColorSchemeName[] = ['light', 'dark', null, undefined];
const lights = ['sunnySquares', 'cairn', 'squaredPaper'] as const;

describe('resolveTheme (§9.4, A35)', () => {
  it('all four themes are built', () => {
    expect([...BUILT_THEMES].sort()).toEqual([...themeOrder].sort());
  });

  it('a fixed pick ignores the device and the light look, for every input', () => {
    for (const pref of themeOrder) for (const light of lights) for (const scheme of schemes) {
      expect(resolveTheme(pref, light, scheme, BUILT_THEMES)).toBe(pref);
    }
  });

  it("'auto': dark gives Lantern Hour, light or unknown gives light_theme, for every input", () => {
    for (const light of lights) for (const scheme of schemes) {
      expect(resolveTheme('auto', light, scheme, BUILT_THEMES)).toBe(scheme === 'dark' ? 'lanternHour' : light);
    }
  });

  it('an unavailable theme still falls back to Sunny Squares', () => {
    expect(resolveTheme('cairn', 'cairn', 'light', ['sunnySquares'])).toBe('sunnySquares');
  });

  it('a fixed built theme ignores the device scheme', () => {
    for (const scheme of schemes) expect(resolveTheme('sunnySquares', 'cairn', scheme, BUILT_THEMES)).toBe('sunnySquares');
    const all = themeOrder;
    for (const scheme of schemes) expect(resolveTheme('cairn', 'sunnySquares', scheme, all)).toBe('cairn');
  });

  it("'auto' follows the scheme once themes are built: dark gives Lantern Hour, light or unknown the light theme", () => {
    const all: readonly ThemeId[] = themeOrder;
    expect(resolveTheme('auto', 'cairn', 'dark', all)).toBe('lanternHour');
    expect(resolveTheme('auto', 'cairn', 'light', all)).toBe('cairn');
    expect(resolveTheme('auto', 'squaredPaper', null, all)).toBe('squaredPaper');
    expect(resolveTheme('auto', 'squaredPaper', undefined, all)).toBe('squaredPaper');
  });
});

describe('ThemeProvider', () => {
  function Probe() {
    const theme = useTheme();
    const { locked, lockTheme, unlockTheme } = useThemeControls();
    return (
      <>
        <Text testID="id">{theme.id}</Text>
        <Text testID="locked">{String(locked)}</Text>
        <Text testID="lock" onPress={lockTheme} />
        <Text testID="unlock" onPress={unlockTheme} />
      </>
    );
  }

  it('Automatic follows the device, and a lock holds the theme until unlocked (A35)', async () => {
    const scheme = jest.mocked(useColorScheme as never as jest.Mock);
    scheme.mockReturnValue('light');
    const view = await render(
      <ThemeProvider pref="auto" lightTheme="cairn">
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('id').props.children).toBe('cairn');
    // Locked at the 3-2-1; the device then goes dark mid-game.
    await act(async () => screen.getByTestId('lock').props.onPress());
    expect(screen.getByTestId('locked').props.children).toBe('true');
    scheme.mockReturnValue('dark');
    await view.rerender(
      <ThemeProvider pref="auto" lightTheme="cairn">
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('id').props.children).toBe('cairn');
    // Results: unlocked, so the new appearance applies.
    await act(async () => screen.getByTestId('unlock').props.onPress());
    expect(screen.getByTestId('locked').props.children).toBe('false');
    expect(screen.getByTestId('id').props.children).toBe('lanternHour');
  });

  it('a fixed theme ignores the device in the provider', async () => {
    jest.mocked(useColorScheme as never as jest.Mock).mockReturnValue('dark');
    await render(
      <ThemeProvider pref="squaredPaper" lightTheme="cairn">
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('id').props.children).toBe('squaredPaper');
  });

  it('lockTheme keeps one identity, so a later lock can only freeze the theme on screen (A35)', async () => {
    const scheme = jest.mocked(useColorScheme as never as jest.Mock);
    scheme.mockReturnValue('light');
    const seen: (() => void)[] = [];
    function Capture() {
      const { lockTheme } = useThemeControls();
      seen.push(lockTheme);
      return null;
    }
    const tree = () => (
      <ThemeProvider pref="auto" lightTheme="cairn">
        <Capture />
        <Probe />
      </ThemeProvider>
    );
    const view = await render(tree());
    scheme.mockReturnValue('dark');
    await view.rerender(tree());
    expect(screen.getByTestId('id').props.children).toBe('lanternHour');
    expect(new Set(seen).size).toBe(1);
    await act(async () => screen.getByTestId('lock').props.onPress());
    expect(screen.getByTestId('id').props.children).toBe('lanternHour');
    expect(screen.getByTestId('locked').props.children).toBe('true');
  });
});
