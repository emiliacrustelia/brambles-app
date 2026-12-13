// Fact maps (PLAN §8.2, §3.4, §10.1): labels, legend, ÷ row 0 band, every status, detail sheet,
// list order, and an idle screen with no timers.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { attemptRecord } from '../../../test/contracts/repos.contract';
import { trackAppTimers } from '../../../test/play/appTimers';
import { createPlayHarness, type PlayHarness } from '../../../test/play/harness';
import type { Outcome } from '@/engine/game/types';
import { ServicesProvider } from '../services';
import { FactMapsScreen } from './FactMapsScreen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  Redirect: () => null,
  useFocusEffect: (cb: () => void | (() => void)) => {
    const { useEffect } = jest.requireActual('react');
    useEffect(cb, [cb]);
  },
}));

let h: PlayHarness;
afterEach(() => h.close());

let seq = 0;

async function seed() {
  h = await createPlayHarness();
  const gameId = await h.start();
  const { attempts } = h.services.repos;
  const add = (row: number, col: number, outcome: Outcome, ms: number) =>
    attempts.insert(
      gameId,
      h.profile.id,
      attemptRecord(++seq, {
        factRow: row,
        factCol: col,
        leftOperand: row,
        rightOperand: col,
        correctAnswer: row * col,
        outcome,
        responseMs: ms,
        givenAnswer: outcome === 'right' ? row * col : null,
        points: outcome === 'right' ? 3 : 0,
      }),
    );
  for (const ms of [1400, 1500, 1600]) await add(7, 8, 'right', ms); // known, quickest (56: two digits)
  for (const ms of [6000, 6000, 6000]) await add(2, 2, 'right', ms); // known, level 2 (answer 4)
  await add(2, 3, 'right', 1000);
  await add(2, 3, 'right', 1000);
  await add(2, 3, 'wrong', 1000); // 1 of 3 missed: often wrong
  await add(4, 4, 'right', 1000); // 1 try: not tried yet, but has data
}

async function mount(op: 'add' | 'mul' | 'div' = 'mul') {
  await render(
    <ServicesProvider services={h.services}>
      <FactMapsScreen profileId={h.profile.id} initialOp={op} onBack={jest.fn()} />
    </ServicesProvider>,
  );
  await screen.findByTestId('fact-map-grid');
}

describe('FactMapsScreen', () => {
  beforeEach(() => jest.clearAllMocks());

  it('labels every status in words and never relies on colour', async () => {
    await seed();
    await mount();
    expect(screen.getByLabelText('7 times 8, Quickest, usually 1.5 s')).toBeTruthy();
    expect(screen.getByLabelText('2 times 2, Slow, usually 6.0 s')).toBeTruthy();
    expect(screen.getByLabelText('2 times 3, Often wrong')).toBeTruthy();
    expect(screen.getByLabelText('4 times 4, Not tried yet')).toBeTruthy();
    expect(screen.getByLabelText('1 times 1, Not tried yet')).toBeTruthy();
  });

  it('has one tap target per cell for 13 x 13 on a normal tab', async () => {
    await seed();
    await mount();
    expect(screen.getAllByRole('button', { name: /times/ })).toHaveLength(169);
  });

  it('shows the key with levels, often wrong and not tried; ÷ adds the ÷ 0 entry', async () => {
    await seed();
    await mount();
    const legend = screen.getByLabelText(/^Fact map key/);
    expect(legend.props.accessibilityLabel).toContain('Slowest, Slow, Middle, Quick, Quickest, Often wrong, Not tried yet');
    expect(legend.props.accessibilityLabel).not.toContain('÷ 0 not used');
    await fireEvent.press(screen.getByRole('radio', { name: '÷' }));
    expect(screen.getByLabelText(/^Fact map key/).props.accessibilityLabel).toContain('÷ 0 not used');
  });

  it('draws ÷ row 0 as one band with no cells and no screen-reader stop', async () => {
    await seed();
    await mount('div');
    expect(screen.getAllByRole('button', { name: /divided by/ })).toHaveLength(156);
    const band = screen.getByTestId('div-zero-band', { hidden: true });
    expect(band.props.accessibilityElementsHidden).toBe(true);
    expect(band.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(screen.queryByLabelText(/divided by 0,/, { hidden: true })).toBeNull();
  });

  it('shows the empty message for a map with no attempts, and the axis titles', async () => {
    await seed();
    await mount('add');
    expect(screen.getByTestId('fact-map-empty')).toBeTruthy();
    expect(screen.getByText('Rows: first number')).toBeTruthy();
    expect(screen.getByText('Columns: second number')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: '−' }));
    expect(screen.getByText('Rows: number taken away')).toBeTruthy();
    expect(screen.getByText('Columns: the answer')).toBeTruthy();
  });

  it('opens a detail sheet with the fact, status, tries and last outcomes, and marks the cell selected', async () => {
    await seed();
    await mount();
    await fireEvent.press(screen.getByLabelText('2 times 3, Often wrong'));
    expect(screen.getByText('2 × 3 = 6')).toBeTruthy();
    expect(screen.getByText('Often wrong')).toBeTruthy();
    expect(screen.getByText('Right 2 of the last 3 tries')).toBeTruthy();
    expect(screen.getByTestId('cell-strip').props.accessibilityLabel).toBe('Last tries, oldest first: right, right, wrong');
    expect(screen.getByLabelText('2 times 3, Often wrong', { hidden: true }).props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByLabelText('7 times 8, Quickest, usually 1.5 s', { hidden: true }).props.accessibilityState).toMatchObject({ selected: false });
  });

  it('detail for a fact with fewer than 3 tries says how many more it needs, not "of the last"', async () => {
    await seed();
    await mount();
    await fireEvent.press(screen.getByLabelText('4 times 4, Not tried yet'));
    expect(screen.getByText('4 × 4 = 16')).toBeTruthy();
    expect(screen.getByText('Right 1 of 1 try so far. Needs 2 more tries to show on the map.')).toBeTruthy();
    expect(screen.queryByText(/of the last/)).toBeNull();
  });

  it('detail for a shaded cell says "usually"', async () => {
    await seed();
    await mount();
    await fireEvent.press(screen.getByLabelText('7 times 8, Quickest, usually 1.5 s'));
    expect(screen.getByText('usually 1.5 s')).toBeTruthy();
    expect(screen.getByText('7 × 8 = 56')).toBeTruthy();
  });

  it('shows the map summary and puts Show as list before the first cell', async () => {
    await seed();
    await mount();
    // 4 × 4 has 1 try, so it is "Not tried yet" on the map and not counted as tried.
    expect(screen.getByTestId('fact-map-summary')).toHaveTextContent('Multiplication fact map. 3 facts tried, 1 often wrong.');
    const buttons = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel ?? '');
    const toggle = buttons.indexOf('Show as list');
    const firstCell = buttons.findIndex((l: string) => / times /.test(l));
    expect(toggle).toBeGreaterThanOrEqual(0);
    expect(firstCell).toBeGreaterThan(toggle);
  });

  it('lists often wrong first, then slowest, then not tried', async () => {
    await seed();
    await mount();
    await fireEvent.press(screen.getByRole('button', { name: 'Show as list' }));
    const rows = screen.getByTestId('fact-map-list').children as unknown as { props: { accessibilityLabel: string } }[];
    const labels = rows.map((r) => r.props.accessibilityLabel);
    expect(labels).toHaveLength(169);
    expect(labels.slice(0, 3)).toEqual([
      '2 times 3: Often wrong',
      '2 times 2: Slow',
      '7 times 8: Quickest',
    ]);
    expect(labels[3]).toBe('4 times 4: Not tried yet'); // some data first
    expect(screen.queryByTestId('fact-map-grid')).toBeNull();
  });

  it('holds no timer or interval when idle', async () => {
    jest.useFakeTimers();
    try {
      await seed();
      h.services.session.getState().end();
      const timers = trackAppTimers(); // the app's own timeouts; library mocks are not counted
      try {
        await mount();
        await act(async () => {});
        expect(timers.count()).toBe(0);
      } finally {
        timers.restore();
      }
    } finally {
      jest.useRealTimers();
    }
  });
});
