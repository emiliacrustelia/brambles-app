// Lantern Hour's ring is also the pause control (PLAN §6.9, §9.2): through the real PlayScreen a tap
// sends PAUSE while answering, and the ring is not a button in the countdown, in feedback or
// while paused.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createPlayHarness, type PlayHarness } from '../../../test/play/harness';
import { ServicesProvider } from '../services';
import { PlayScreen } from './PlayScreen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  Redirect: () => null,
}));

let h: PlayHarness;

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  h.close();
  jest.useRealTimers();
});

async function mountLantern() {
  h = await createPlayHarness();
  await h.services.repos.profiles.update(h.profile.id, { themePref: 'lanternHour' });
  const gameId = await h.start();
  await render(
    <ServicesProvider services={h.services}>
      <PlayScreen gameId={gameId} />
    </ServicesProvider>,
  );
}

const advance = (ms: number) => act(() => h.advance(ms));
const ringRole = () => screen.getByTestId('ring-timer').props.accessibilityRole;

describe('ring timer as the pause control', () => {
  it('is a plain timer in the 3-2-1, a Pause button while answering, and a timer again in feedback and pause', async () => {
    await mountLantern();
    expect(h.state().phase).toBe('countdown');
    expect(ringRole()).toBe('timer');

    await advance(3000);
    expect(h.state().phase).toBe('answering');
    expect(ringRole()).toBe('button');

    // Feedback after an answer.
    const p = h.state().problem;
    if (!p) throw new Error('no problem');
    for (const ch of String(p.fact.answer)) await fireEvent.press(screen.getByTestId(`key-${ch}`));
    await fireEvent.press(screen.getByTestId('key-submit'));
    expect(h.state().phase).toBe('feedback');
    expect(ringRole()).toBe('timer');
  });

  it('a tap while answering sends PAUSE; the ring is no button while paused', async () => {
    await mountLantern();
    await advance(3000);
    await fireEvent.press(screen.getByTestId('ring-timer'));
    expect(h.state().phase).toBe('paused');
    expect(screen.getByTestId('pause-overlay')).toBeTruthy();
    expect(screen.getByTestId('ring-timer', { includeHiddenElements: true }).props.accessibilityRole).toBe('timer');
  });

  it('the ring and the Pause button are told apart by their hints', async () => {
    await mountLantern();
    await advance(3000);
    const ring = screen.getByTestId('ring-timer');
    expect(ring.props.accessibilityLabel).toBe('Pause');
    expect(ring.props.accessibilityHint).toMatch(/^Timer ring/);
    expect(screen.getByTestId('pause-button').props.accessibilityHint ?? '').not.toMatch(/^Timer ring/);
  });
});
