// Every stub route renders its own name (step 01). Replaced by real screen tests from step 03.
import { render, screen } from '@testing-library/react-native';
import ProfilePicker, { STUB_HREFS } from '../index';
import Welcome from '../welcome';

jest.mock('expo-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text>{children}</Text>;
  },
}));

describe('route stubs', () => {
  it('the start screen lists every stub route', async () => {
    await render(<ProfilePicker />);
    for (const href of STUB_HREFS) expect(screen.getByText(href)).toBeTruthy();
  });

  it('a stub shows its route name', async () => {
    await render(<Welcome />);
    expect(screen.getByRole('header').props.children).toBe('/welcome');
  });
});
