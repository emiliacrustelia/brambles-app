// Chip (shapes on Add a child, operations in setup, history filters): selecting must not change the chip's size,
// so the row never shifts (i3-06, found in the iOS Simulator walkthrough), and selection is never colour alone.
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { Chip } from './Chip';

function checkOpacity(): number | undefined {
  return StyleSheet.flatten(screen.getByTestId('chip-check', { includeHiddenElements: true }).props.style)?.opacity;
}

describe('Chip', () => {
  it('always renders the check mark, hidden when not selected, so the width stays the same', async () => {
    const { rerender } = await render(<Chip label="★" accessibilityLabel="Star" selected={false} onPress={jest.fn()} />);
    expect(checkOpacity()).toBe(0);
    await rerender(<Chip label="★" accessibilityLabel="Star" selected onPress={jest.fn()} />);
    expect(checkOpacity()).toBeUndefined();
  });

  it('balances the check with a hidden twin so the label stays centred', async () => {
    await render(<Chip label="★" accessibilityLabel="Star" selected onPress={jest.fn()} />);
    const twin = screen.getByTestId('chip-check-balance', { includeHiddenElements: true });
    expect(StyleSheet.flatten(twin.props.style)?.opacity).toBe(0);
  });

  it('keeps the visible label separate from the check and reports the selected state', async () => {
    await render(<Chip label="★" accessibilityLabel="Star" selected onPress={jest.fn()} />);
    expect(screen.getByText('★')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Star' }).props.accessibilityState).toEqual({ selected: true });
  });
});
