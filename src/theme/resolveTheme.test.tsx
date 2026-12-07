import { act, render, screen } from '@testing-library/react-native';
import { Text, useColorScheme } from 'react-native';
import { BUILT_THEMES, resolveTheme } from './resolveTheme';
import { ThemeProvider } from './ThemeProvider';
import { themeOrder, type ThemeId } from './themes';
import { useTheme, useThemeControls } from './useTheme';
import type { ColorSchemeName, ThemePref } from './types';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ default: jest.fn(), __esModule: true }));

const prefs: ThemePref[] = ['auto', ...themeOrder];
const schemes: ColorSchemeName[] = ['light', 'dark', null, undefined];
const lights = ['sunnySquares', 'cairn', 'squaredPaper'] as const;

describe('resolveTheme (§9.4, A35)', () => {
  it('returns Sunny Squares for every input while only Sunny Squares is built', () => {
    expect(BUILT_THEMES).toEqual(['sunnySquares']);
    for (const pref of prefs) for (const light of lights) for (const scheme of schemes) {
      expect(resolveTheme(pref, light, scheme, BUILT_THEMES)).toBe('sunnySquares');
    }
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

  it('resolves Sunny Squares and can be locked and unlocked (A35)', async () => {
    jest.mocked(useColorScheme as never as jest.Mock).mockReturnValue('dark');
    await render(
      <ThemeProvider pref="auto" lightTheme="sunnySquares">
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('id').props.children).toBe('sunnySquares');
    await act(async () => screen.getByTestId('lock').props.onPress());
    expect(screen.getByTestId('locked').props.children).toBe('true');
    await act(async () => screen.getByTestId('unlock').props.onPress());
    expect(screen.getByTestId('locked').props.children).toBe('false');
  });
});
