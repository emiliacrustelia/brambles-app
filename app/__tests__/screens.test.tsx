import { render, screen, waitFor } from '@testing-library/react-native';
import { FakeWallClock } from '../../test/fakes/clock';
import { createInMemoryRepos } from '../../test/fakes/repos';
import { createServices, setServices } from '@/features/_placeholders/services';
import ParentDashboard from '../parent';
import Welcome from '../welcome';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  Redirect: () => null,
  useFocusEffect: (cb: () => void | (() => void)) => {
    const { useEffect } = jest.requireActual('react');
    useEffect(cb, [cb]);
  },
}));

async function withProfiles(n: number) {
  const wallClock = new FakeWallClock();
  const repos = createInMemoryRepos({ wallClock });
  for (let i = 0; i < n; i++) await repos.profiles.create({ nickname: `Kid${i}`, colour: 'sky', glyph: 'star' });
  setServices(createServices(repos, wallClock));
}

afterEach(() => setServices(null));

describe('parent dashboard', () => {
  it('with no children shows Add your first child and no Add child', async () => {
    await withProfiles(0);
    await render(<ParentDashboard />);
    await waitFor(() => expect(screen.getByLabelText('Add your first child')).toBeTruthy());
    expect(screen.queryByLabelText('Add child')).toBeNull();
  });

  it('shows New game and Edit per child', async () => {
    await withProfiles(2);
    await render(<ParentDashboard />);
    await waitFor(() => expect(screen.getByLabelText('New game, Kid0')).toBeTruthy());
    expect(screen.getByLabelText('Edit, Kid1')).toBeTruthy();
    expect(screen.getByLabelText('Add child').props.accessibilityState.disabled).toBe(false);
  });

  it('at 8 children Add child is disabled and says why', async () => {
    await withProfiles(8);
    await render(<ParentDashboard />);
    await waitFor(() => expect(screen.getByText('You can add up to 8 children.')).toBeTruthy());
    expect(screen.getByLabelText('Add child').props.accessibilityState.disabled).toBe(true);
  });
});

describe('welcome', () => {
  it('has three lines and the set-up button', async () => {
    await render(<Welcome />);
    expect(screen.getByLabelText('Set up (grown-up)')).toBeTruthy();
    expect(screen.getByText('Everything stays on this device.')).toBeTruthy();
  });
});
