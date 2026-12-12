// C8 v3: the no-op diagnostics reader resolves null and never throws (§6.13).
import { noopDiagnosticsReader } from './diagnostics';
import { playPlatform } from './index';

jest.mock('./share', () => ({ shareAdapter: {} }));
jest.mock('./haptics', () => ({ hapticsAdapter: {} }));
jest.mock('./keepAwake', () => ({ keepAwakeAdapter: {} }));
jest.mock('./appState', () => ({ appStateAdapter: {} }));

describe('noopDiagnosticsReader', () => {
  it('resolves null on every read', async () => {
    await expect(noopDiagnosticsReader.readNextLaunch()).resolves.toBeNull();
    await expect(noopDiagnosticsReader.readNextLaunch()).resolves.toBeNull();
  });

  it('is the diagnostics adapter the app wires in', () => {
    expect(playPlatform.diagnostics).toBe(noopDiagnosticsReader);
  });
});
