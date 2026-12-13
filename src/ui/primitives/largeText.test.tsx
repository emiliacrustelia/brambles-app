// Large system text (PLAN §10.1, device test row 8): above 1.3× the parent screens rearrange
// instead of breaking words. Found at 200% on Android: "Countdo / wn" in the game-type control.
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { Segmented } from './Segmented';
import { LARGE_TEXT_FONT_SCALE } from './useLargeText';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 412, height: 915, scale: 2.6, fontScale: mockFontScale }),
}));

const options = [
  { value: 'sprint', label: 'Sprint' },
  { value: 'countdown', label: 'Countdown' },
  { value: 'versus', label: 'Versus' },
] as const;

function direction(): string | undefined {
  return StyleSheet.flatten(screen.getByLabelText('Game type').props.style).flexDirection;
}

describe('Segmented with large text', () => {
  it('keeps the options in a row at normal sizes, up to the 1.3× threshold', async () => {
    mockFontScale = LARGE_TEXT_FONT_SCALE;
    await render(<Segmented label="Game type" options={options} value="sprint" onChange={jest.fn()} />);
    expect(direction()).toBe('row');
  });

  it('stacks the options, full width, above 1.3× so no label breaks mid-word', async () => {
    mockFontScale = 2;
    await render(<Segmented label="Game type" options={options} value="sprint" onChange={jest.fn()} />);
    expect(direction()).toBe('column');
    expect(screen.getAllByRole('radio')).toHaveLength(3);
  });

  it('layout="column" stacks at normal sizes too (theme names in the picker, i3-06)', async () => {
    mockFontScale = 1;
    await render(<Segmented label="Game type" options={options} value="sprint" onChange={jest.fn()} layout="column" />);
    expect(direction()).toBe('column');
  });
});
