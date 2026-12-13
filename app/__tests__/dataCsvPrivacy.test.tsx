// Data screen CSV action and the Privacy screen (PLAN §8.2, A39, A43): the challenge gates the CSV,
// one pass allows one export, the file is shared from the cache and deleted; the dashboard has a
// Privacy row; the policy screen shows every section.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { FakeWallClock } from '../../test/fakes/clock';
import { createFakePlatform } from '../../test/fakes/platform';
import { createInMemoryRepos } from '../../test/fakes/repos';
import { createServices, ServicesProvider, type Services } from '@/features/services';
import { CsvSection } from '@/features/data/CsvSection';
import { en } from '@/i18n/en';
import ParentDashboard from '../parent/index';
import Privacy from '../parent/privacy';

jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
    useFocusEffect: (cb: () => void | (() => void)) => useEffect(cb, [cb]),
  };
});
const mockRouter = (jest.requireMock('expo-router') as { router: Record<'push', jest.Mock> }).router;

let services: Services;
let platform: ReturnType<typeof createFakePlatform>;

beforeEach(() => {
  jest.clearAllMocks();
  const wallClock = new FakeWallClock();
  wallClock.set(Date.UTC(2026, 11, 11, 9, 0, 0));
  platform = createFakePlatform();
  services = createServices(createInMemoryRepos({ wallClock }), wallClock, { ...platform, wallClock });
});

const renderWith = (ui: React.ReactElement) => render(<ServicesProvider services={services}>{ui}</ServicesProvider>);

function sequence() {
  let n = 0;
  return () => (n++ * 0.1) % 1;
}

async function solve(digits: string) {
  await act(async () => {});
  for (const d of digits) await fireEvent.press(screen.getByLabelText(d));
  await fireEvent.press(screen.getByLabelText('Check answer'));
}

describe('CSV export section', () => {
  it('shows the notice and shares nothing until the challenge is solved', async () => {
    await renderWith(<CsvSection random={sequence()} />);
    expect(screen.getByText(en.backup.csvNotice)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(en.backup.exportCsv));
    expect(screen.getByTestId('challenge-words')).toBeTruthy();
    await solve('123456');
    expect(platform.share.shared).toHaveLength(0);
  });

  it('a correct challenge shares a CSV from the cache once and deletes the file', async () => {
    await renderWith(<CsvSection random={sequence()} />);
    await fireEvent.press(screen.getByLabelText(en.backup.exportCsv));
    await solve('100000');
    await waitFor(() => expect(screen.getByTestId('csv-export-done')).toBeTruthy());
    expect(platform.share.shared).toHaveLength(1);
    expect(platform.share.shared[0].uri).toBe('file:///cache/exports/mathfacts-attempts-2026-12-11.csv');
    expect(platform.share.shared[0].mimeType).toBe('text/csv');
    expect(platform.share.files.size).toBe(0);
    expect(services.appStore.getState().stepUp).toBeNull();
  });

  it('shows a calm failure when the write fails', async () => {
    platform.share.failNextWrite = true;
    await renderWith(<CsvSection random={sequence()} />);
    await fireEvent.press(screen.getByLabelText(en.backup.exportCsv));
    await solve('100000');
    await waitFor(() => expect(screen.getByTestId('csv-export-failed')).toBeTruthy());
    expect(platform.share.shared).toHaveLength(0);
  });
});

describe('Privacy', () => {
  it('the dashboard has a Privacy row that opens the policy route', async () => {
    await renderWith(<ParentDashboard />);
    await waitFor(() => expect(screen.getByLabelText(en.parent.privacy)).toBeTruthy());
    await fireEvent.press(screen.getByLabelText(en.parent.privacy));
    expect(mockRouter.push).toHaveBeenCalledWith('/parent/privacy');
  });

  it('the screen shows every section and keeps the placeholders and the counsel wording', async () => {
    await renderWith(<Privacy />);
    for (const s of en.privacy.sections) expect(screen.getByText(s.heading)).toBeTruthy();
    expect(screen.getByText(en.privacy.effective)).toBeTruthy();
    const all = JSON.stringify(en.privacy);
    expect(all).toContain('[contact email]');
    expect(all).toContain('[App name]');
    expect(all).toContain('[Publisher name]');
    expect(all).toMatch(/confirm with counsel/);
    expect(all).not.toMatch(/\S+@\S+\.\S+/);
    expect(all).not.toMatch(/compl(y|iant|iance)/i);
  });
});
