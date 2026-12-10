import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { useState } from 'react';
import { StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import type { Digit } from '@/engine/game/types';
import { applyBackspace, applyDigit, canSubmit } from '@/ui/game/entry';
import { SkipButton } from '@/ui/game/PlayButtons';
import { Keypad } from './Keypad';

jest.mock('react-native-reanimated', () => jest.requireActual('../../../../test/mocks/reanimated'));

function Harness({ onSubmit = jest.fn() }: { onSubmit?: () => void }) {
  const [entry, setEntry] = useState('');
  return (
    <>
      <Text testID="entry">{entry}</Text>
      <Keypad
        onDigit={(d: Digit) => setEntry((e) => applyDigit(e, d))}
        onBackspace={() => setEntry((e) => applyBackspace(e))}
        onSubmit={onSubmit}
        submitDisabled={!canSubmit(entry)}
      />
    </>
  );
}

const press = async (label: string) => fireEvent.press(screen.getByLabelText(label));
const entry = () => screen.getByTestId('entry').props.children;

describe('Keypad', () => {
  it('has the fixed 1 2 3 / 4 5 6 / 7 8 9 / Delete 0 Check layout with labels', async () => {
    await render(<Harness />);
    const labels = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
    expect(labels).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Delete', '0', 'Check answer']);
  });

  it('holds at most 3 digits', async () => {
    await render(<Harness />);
    for (const d of ['1', '2', '3', '4']) await press(d);
    expect(entry()).toBe('123');
  });

  it('replaces a leading 0 with the next digit', async () => {
    await render(<Harness />);
    await press('0');
    expect(entry()).toBe('0');
    await press('7');
    expect(entry()).toBe('7');
  });

  it('Delete on an empty entry is a no-op, otherwise removes one digit', async () => {
    await render(<Harness />);
    await press('Delete');
    expect(entry()).toBe('');
    await press('5');
    await press('6');
    await press('Delete');
    expect(entry()).toBe('5');
  });

  it('disables Check answer while empty and enables it after a digit', async () => {
    const onSubmit = jest.fn();
    await render(<Harness onSubmit={onSubmit} />);
    const check = () => screen.getByLabelText('Check answer');
    expect(check().props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(check());
    expect(onSubmit).not.toHaveBeenCalled();
    await press('4');
    expect(check().props.accessibilityState.disabled).toBe(false);
    await fireEvent.press(check());
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('disables every key when the keypad is disabled', async () => {
    await render(<Keypad onDigit={jest.fn()} onBackspace={jest.fn()} onSubmit={jest.fn()} submitDisabled={false} disabled />);
    for (const b of screen.getAllByRole('button')) expect(b.props.accessibilityState.disabled).toBe(true);
  });

  it('Skip is a separate, labelled button outside the keypad', async () => {
    const onSkip = jest.fn();
    await render(<SkipButton onPress={onSkip} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Skip' }));
    expect(onSkip).toHaveBeenCalled();
  });
});

// Playtest 1, finding 1 (step 07): the child found ✓ and Skip only after a hint.
describe('✓ and Skip visibility', () => {
  const faceOf = (testID: string): ViewStyle => {
    // The key's face is the view holding the glyph; its flattened style carries opacity and the border.
    const glyph = within(screen.getByTestId(testID)).getByText('✓');
    let node = glyph.parent;
    while (node && StyleSheet.flatten(node.props.style as StyleProp<ViewStyle>)?.borderStyle === undefined) node = node.parent;
    return StyleSheet.flatten(node?.props.style as StyleProp<ViewStyle>) ?? {};
  };

  it('a disabled ✓ keeps most of its accent so it is still easy to see; disabled shows as a dashed outline', async () => {
    await render(<Keypad onDigit={jest.fn()} onBackspace={jest.fn()} onSubmit={jest.fn()} submitDisabled />);
    const submit = faceOf('key-submit');
    expect(submit.borderStyle).toBe('dashed');
    expect(submit.opacity).toBeGreaterThanOrEqual(0.8);
  });

  it('Skip is a raised button with the ↷ mark, labelled "Skip", and at least three tap targets wide', async () => {
    await render(<SkipButton onPress={jest.fn()} />);
    const skip = screen.getByRole('button', { name: 'Skip' });
    expect(screen.getByText('↷ Skip')).toBeTruthy();
    const style = StyleSheet.flatten(typeof skip.props.style === 'function' ? skip.props.style({ pressed: false }) : skip.props.style);
    expect(style.backgroundColor).not.toBe('transparent');
    expect(style.minWidth).toBeGreaterThanOrEqual(3 * 48);
  });
});
