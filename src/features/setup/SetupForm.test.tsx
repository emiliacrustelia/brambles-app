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
  it('shows the summary and the best for the exact setup', async () => {
    await renderForm();
    expect(screen.getByText('Right +3 · Skip 0 · Wrong −1')).toBeTruthy();
    expect(await screen.findByText('Best for this setup: 50')).toBeTruthy();
  });

  it('Start now and Save for later hand back the validated config with focus off', async () => {
    const { onStart, onSave } = await renderForm();
    await fireEvent.press(screen.getByLabelText('More minutes'));
    await fireEvent.press(screen.getByLabelText('Start now'));
    expect(onStart).toHaveBeenCalledWith({
      mode: 'sprint',
      durationSec: 240,
      ops: ['add', 'sub', 'mul', 'div'],
      focus: 'off',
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

  it('Versus offers Easy, Medium, Hard with plain descriptions and no Custom', async () => {
    await renderForm();
    await fireEvent.press(screen.getByLabelText('Versus'));
    expect(screen.getByText('Takes about 4 s. Right about 6 in 10. Sometimes skips.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Hard'));
    expect(screen.getByText(/Rarely skips/)).toBeTruthy();
    expect(screen.queryByLabelText('Custom')).toBeNull();
  });
});
