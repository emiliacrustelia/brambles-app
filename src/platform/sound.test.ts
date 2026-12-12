// The sound adapter (PLAN §6.10, A18, C8 v3): ambient session on the first preload, only the
// active set loaded, idempotent preload, set swap releases the old players, no-ops when nothing
// is loaded or the volume is 0, and it never throws.
import { createSoundAdapter, expoAudioPort, SOUND_SOURCES, type AudioPort, type ClipPlayer } from './sound';

jest.mock('expo-audio', () => ({ createAudioPlayer: jest.fn(), setAudioModeAsync: jest.fn() }));

class FakePlayer implements ClipPlayer {
  volume = 1;
  plays = 0;
  seeks: number[] = [];
  removed = false;
  constructor(readonly source: number) {}
  async seekTo(s: number) {
    this.seeks.push(s);
  }
  play() {
    this.plays++;
  }
  remove() {
    this.removed = true;
  }
}

function setup() {
  const players: FakePlayer[] = [];
  const port: AudioPort = {
    setAudioMode: jest.fn().mockResolvedValue(undefined),
    createPlayer: jest.fn((source: number) => {
      const p = new FakePlayer(source);
      players.push(p);
      return p;
    }),
  };
  const sources = {
    pencil: { key: 1, correct: 2, timeUp: 3 },
    stone: { key: 4, correct: 5, timeUp: 6 },
    chime: { key: 7, correct: 8, timeUp: 9 },
    pop: { key: 10, correct: 11, timeUp: 12 },
  };
  return { port, players, adapter: createSoundAdapter(port, sources) };
}

describe('sound adapter', () => {
  it('has three clips for each of the four sets', () => {
    for (const set of ['pencil', 'stone', 'chime', 'pop'] as const) {
      expect(Object.keys(SOUND_SOURCES[set]).sort()).toEqual(['correct', 'key', 'timeUp']);
    }
  });

  it('configures the session once, on the first preload', async () => {
    const { adapter, port } = setup();
    await adapter.preload('pencil');
    await adapter.preload('stone');
    expect(port.setAudioMode).toHaveBeenCalledTimes(1);
  });

  it('the real audio mode is ambient: mixes, respects silent mode, no recording, no background', async () => {
    const audio = jest.requireMock('expo-audio') as { setAudioModeAsync: jest.Mock };
    audio.setAudioModeAsync.mockResolvedValue(undefined);
    await expoAudioPort.setAudioMode();
    expect(audio.setAudioModeAsync).toHaveBeenCalledWith({
      playsInSilentMode: false,
      interruptionMode: 'mixWithOthers',
      allowsRecording: false,
      shouldPlayInBackground: false,
    });
  });

  it('loads only the one set, and preloading the same set again does nothing', async () => {
    const { adapter, players } = setup();
    await adapter.preload('chime');
    await adapter.preload('chime');
    expect(players.map((p) => p.source)).toEqual([7, 8, 9]);
  });

  it('switching theme swaps the set and releases the old players', async () => {
    const { adapter, players } = setup();
    await adapter.preload('pencil');
    await adapter.preload('pop');
    expect(players.slice(0, 3).every((p) => p.removed)).toBe(true);
    adapter.play('correct', 0.4);
    expect(players[4]?.source).toBe(11);
    expect(players[4]?.plays).toBe(1);
    expect(players[1]?.plays).toBe(0);
  });

  it('plays the clip at the given volume, from the start', async () => {
    const { adapter, players } = setup();
    await adapter.preload('stone');
    adapter.play('key', 0.4);
    adapter.play('key', 0.4);
    expect(players[0]?.volume).toBe(0.4);
    expect(players[0]?.plays).toBe(2);
    expect(players[0]?.seeks).toEqual([0, 0]);
  });

  it('is a no-op with no set loaded, at volume 0, and after unload', async () => {
    const { adapter, players } = setup();
    adapter.play('correct', 0.4);
    await adapter.preload('stone');
    adapter.play('correct', 0);
    expect(players.every((p) => p.plays === 0)).toBe(true);
    await adapter.unload();
    adapter.play('correct', 0.4);
    expect(players.every((p) => p.plays === 0 && p.removed)).toBe(true);
    await adapter.preload('stone');
    adapter.play('correct', 0.4);
    expect(players[4]?.plays).toBe(1);
  });

  it('retries a partly loaded set on the next preload', async () => {
    const { port, adapter, players } = setup();
    (port.createPlayer as jest.Mock).mockImplementationOnce(() => {
      throw new Error('x');
    });
    await adapter.preload('pop');
    await adapter.preload('pop');
    expect(players.map((p) => p.source)).toEqual([11, 12, 10, 11, 12]);
  });

  it('never throws when the session or a clip fails', async () => {
    const { port, adapter } = setup();
    (port.setAudioMode as jest.Mock).mockRejectedValueOnce(new Error('x'));
    await expect(adapter.preload('pop')).resolves.toBeUndefined();
    (port.createPlayer as jest.Mock).mockImplementationOnce(() => {
      throw new Error('x');
    });
    await expect(adapter.preload('pop')).resolves.toBeUndefined();
    expect(() => adapter.play('key', 0.4)).not.toThrow();
  });
});
