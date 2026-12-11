import { fireEvent, render, screen } from '@testing-library/react-native';
import { SetupForm } from './SetupForm';

const loadBest = jest.fn(async () => 50);

async function renderForm(extra: Partial<React.ComponentProps<typeof SetupForm>> = {}) {
  const onStart = jest.fn();
  const onSave = jest.fn();
  await render(
    <SetupForm nickname="Maya" screenReaderOn={false} loadBest={loadBest} onStart={onStart} onSave={onSave} {...extra} />,
  );
  return { onStart, onSave };
}

describe('setup form', () => {
  it('Practice focus: Gentle by default with its line; Off and Strong show theirs and reach the config (§4.5)', async () => {
    const { onStart } = await renderForm();
    expect(screen.getByText('Practice focus')).toBeTruthy();
    expect(screen.getByText('More practice on tricky facts; most answers stay right')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Strong'));
    expect(screen.getByText('Even more tricky facts; expect more misses')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Off'));
    expect(screen.getByText('Every fact equally often')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Start now'));
    expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ focus: 'off' }));
  });

  it('shows the summary and the best for the exact setup', async () => {
    await renderForm();
    expect(screen.getByText('Right +3 · Skip 0 · Wrong −1')).toBeTruthy();
    expect(await screen.findByText('Best for this setup: 50')).toBeTruthy();
  });

  it('Start now and Save for later hand back the validated config with focus Gentle (the default)', async () => {
    const { onStart, onSave } = await renderForm();
    await fireEvent.press(screen.getByLabelText('More minutes'));
    await fireEvent.press(screen.getByLabelText('Start now'));
    expect(onStart).toHaveBeenCalledWith({
      mode: 'sprint',
      durationSec: 240,
      ops: ['add', 'sub', 'mul', 'div'],
      focus: 'gentle',
    });
    await fireEvent.press(screen.getByLabelText('Save for later'));
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('the last operation stays on and "Pick at least one" appears', async () => {
    const { onStart } = await renderForm();
    for (const n of ['Add', 'Subtract', 'Multiply', 'Divide']) await fireEvent.press(screen.getByLabelText(n));
    expect(screen.getByText('Pick at least one')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Start now'));
    expect(onStart.mock.calls[0][0].ops).toEqual(['div']);
  });

  it('Countdown shows 20 problems; the screen reader hint appears only with a screen reader', async () => {
    await renderForm();
    await fireEvent.press(screen.getByLabelText('Countdown'));
    expect(screen.getByText('20 problems')).toBeTruthy();
    expect(screen.queryByText(/10 seconds or more/)).toBeNull();
  });

  it('Countdown with a screen reader shows the 10 s hint', async () => {
    await renderForm({ screenReaderOn: true });
    await fireEvent.press(screen.getByLabelText('Countdown'));
    expect(screen.getByText(/10 seconds or more/)).toBeTruthy();
  });

  it('Versus offers Easy, Medium, Hard with plain descriptions and Custom', async () => {
    await renderForm();
    await fireEvent.press(screen.getByLabelText('Versus'));
    expect(screen.getByText('Takes about 4 s. Right about 6 in 10. Sometimes skips.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Hard'));
    expect(screen.getByText(/Rarely skips/)).toBeTruthy();
    expect(screen.getByLabelText('Custom')).toBeTruthy();
  });

  it('Custom shows three steppers, the slowest line and hands back exactly those values', async () => {
    const { onStart } = await renderForm();
    await fireEvent.press(screen.getByLabelText('Versus'));
    await fireEvent.press(screen.getByLabelText('Custom'));
    expect(screen.getByText('Slowest: 16 s')).toBeTruthy();
    expect(screen.getByText('Takes about 4 s. Right about 60 % of the ones it tries. Skips about 10 %.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('More accuracy'));
    await fireEvent.press(screen.getByLabelText('Fewer skips'));
    await fireEvent.press(screen.getByLabelText('Less time'));
    expect(screen.getByText('Slowest: 14 s')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Start now'));
    expect(onStart).toHaveBeenCalledWith({
      mode: 'versus',
      npc: { preset: 'custom', accuracyPct: 65, skipPct: 5, avgSec: 3.5 },
      ops: ['add', 'sub', 'mul', 'div'],
      focus: 'gentle',
    });
  });

  it('the steppers stop at the ends of the range', async () => {
    await renderForm();
    await fireEvent.press(screen.getByLabelText('Versus'));
    await fireEvent.press(screen.getByLabelText('Custom'));
    for (let i = 0; i < 25; i++) await fireEvent.press(screen.getByLabelText('More accuracy'));
    expect(screen.getByText('100 %')).toBeTruthy();
  });
});
