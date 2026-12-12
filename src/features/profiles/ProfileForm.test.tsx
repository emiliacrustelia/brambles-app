import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { FakeWallClock } from '../../../test/fakes/clock';
import { createInMemoryRepos } from '../../../test/fakes/repos';
import { ProfileForm } from './ProfileForm';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  Redirect: () => null,
  useFocusEffect: (cb: () => void | (() => void)) => {
    const { useEffect } = jest.requireActual('react');
    useEffect(cb, [cb]);
  },
}));

function setup() {
  const repos = createInMemoryRepos({ wallClock: new FakeWallClock() });
  const onDone = jest.fn();
  const submit = (v: { nickname: string; colour: string; glyph: string }) =>
    repos.profiles.create({ nickname: v.nickname, colour: v.colour, glyph: v.glyph });
  return { repos, onDone, submit };
}

async function save(text: string) {
  await fireEvent.changeText(screen.getByTestId('nickname-input'), text);
  await fireEvent.press(screen.getByLabelText('Save'));
}

describe('profile form validation', () => {
  it('shows the hint', async () => {
    const { submit, onDone } = setup();
    await render(<ProfileForm onSubmit={submit} onDone={onDone} onCancel={jest.fn()} />);
    expect(screen.getAllByText('Use a nickname, not a full name').length).toBeGreaterThan(0);
  });

  it.each([
    ['', 'Type a nickname.'],
    ['   ', 'Type a nickname.'],
    ['A'.repeat(17), 'Use 16 characters or fewer.'],
    ['Ma‮ya', 'Use letters, numbers or emoji only.'],
    ['Ma​ya', 'Use letters, numbers or emoji only.'],
  ])('%j gives an error and saves nothing', async (text, message) => {
    const { submit, onDone, repos } = setup();
    await render(<ProfileForm onSubmit={submit} onDone={onDone} onCancel={jest.fn()} />);
    await save(text);
    expect(screen.getByTestId('nickname-error').props.children).toContain(message);
    expect(onDone).not.toHaveBeenCalled();
    expect(await repos.profiles.list()).toHaveLength(0);
  });

  it('a duplicate nickname is refused ignoring case', async () => {
    const { submit, onDone, repos } = setup();
    await repos.profiles.create({ nickname: 'Maya', colour: 'sky', glyph: 'star' });
    await render(<ProfileForm onSubmit={submit} onDone={onDone} onCancel={jest.fn()} />);
    await save('maya');
    await waitFor(() =>
      expect(screen.getByTestId('nickname-error').props.children).toContain('Another child already has this nickname.'),
    );
    expect(onDone).not.toHaveBeenCalled();
  });

  it('a valid nickname saves with the chosen colour and shape', async () => {
    const { submit, onDone, repos } = setup();
    await render(<ProfileForm onSubmit={submit} onDone={onDone} onCancel={jest.fn()} />);
    await fireEvent.press(screen.getByLabelText('green'));
    await fireEvent.press(screen.getByLabelText('heart'));
    await save('  Maya ');
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const [p] = await repos.profiles.list();
    expect(p).toMatchObject({ nickname: 'Maya', colour: 'green', glyph: 'heart' });
  });

  it('offers 8 colours and 8 shapes with labels', async () => {
    const { submit, onDone } = setup();
    await render(<ProfileForm onSubmit={submit} onDone={onDone} onCancel={jest.fn()} />);
    for (const l of ['slate', 'sky blue', 'teal', 'green', 'gold', 'orange', 'purple', 'pink']) {
      expect(screen.getAllByLabelText(new RegExp(`^${l}`)).length).toBe(1);
    }
    for (const l of ['circle', 'square', 'triangle', 'star', 'diamond', 'heart', 'moon', 'hexagon']) {
      expect(screen.getByLabelText(l)).toBeTruthy();
    }
  });
});

describe('profile limit (A22)', () => {
  it('the repository refuses a ninth child with the reason', async () => {
    const { submit, onDone, repos } = setup();
    for (let i = 0; i < 8; i++) await repos.profiles.create({ nickname: `Kid${i}`, colour: 'sky', glyph: 'star' });
    await render(<ProfileForm onSubmit={submit} onDone={onDone} onCancel={jest.fn()} />);
    await save('Ninth');
    await waitFor(() =>
      expect(screen.getByTestId('nickname-error').props.children).toContain('You can add up to 8 children.'),
    );
  });
});

describe('theme row (§8.2, edit only)', () => {
  it('shows the current look and opens the picker', async () => {
    const { repos, onDone, submit } = setup();
    const created = await repos.profiles.create({ nickname: 'Ada', colour: 'sky', glyph: 'star' });
    if (!created.ok) throw new Error('setup');
    const onChangeTheme = jest.fn();
    await render(<ProfileForm initial={created.profile} onSubmit={submit} onDone={onDone} onCancel={jest.fn()} onChangeTheme={onChangeTheme} />);
    expect(screen.getByText('Look: Automatic')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Change look'));
    expect(onChangeTheme).toHaveBeenCalledTimes(1);
  });

  it('names a fixed theme', async () => {
    const { repos, onDone, submit } = setup();
    const created = await repos.profiles.create({ nickname: 'Ada', colour: 'sky', glyph: 'star' });
    if (!created.ok) throw new Error('setup');
    await render(
      <ProfileForm initial={{ ...created.profile, themePref: 'cairn' }} onSubmit={submit} onDone={onDone} onCancel={jest.fn()} onChangeTheme={jest.fn()} />,
    );
    expect(screen.getByText('Look: Cairn')).toBeTruthy();
  });

  it('a new child has no theme row', async () => {
    const { onDone, submit } = setup();
    await render(<ProfileForm onSubmit={submit} onDone={onDone} onCancel={jest.fn()} onChangeTheme={jest.fn()} />);
    expect(screen.queryByTestId('theme-row')).toBeNull();
  });
});
