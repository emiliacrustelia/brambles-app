import { typedFingerprint, untypedFingerprint } from './fingerprint';

describe('fingerprints', () => {
  it('are 16 lowercase hex characters', () => {
    expect(typedFingerprint('io', 'DB_OPEN_FAILED', 'startup')).toMatch(/^[0-9a-f]{16}$/);
    expect(untypedFingerprint('js', 'Error', ['f@a.bundle:1:2'])).toMatch(/^[0-9a-f]{16}$/);
  });

  it('are stable and differ by kind, code and site', () => {
    const a = typedFingerprint('io', 'DB_OPEN_FAILED', 'startup');
    expect(typedFingerprint('io', 'DB_OPEN_FAILED', 'startup')).toBe(a);
    expect(typedFingerprint('io', 'DB_OPEN_FAILED', 'other')).not.toBe(a);
    expect(typedFingerprint('io', 'DB_WRITE_FULL', 'startup')).not.toBe(a);
    expect(typedFingerprint('native', 'DB_OPEN_FAILED', 'startup')).not.toBe(a);
  });

  it('untyped ones use the class and only the top 5 frames', () => {
    const frames = ['a', 'b', 'c', 'd', 'e', 'f'];
    const base = untypedFingerprint('js', 'TypeError', frames);
    expect(untypedFingerprint('js', 'TypeError', [...frames.slice(0, 5), 'zzz'])).toBe(base);
    expect(untypedFingerprint('js', 'RangeError', frames)).not.toBe(base);
    expect(untypedFingerprint('js', 'TypeError', ['x', ...frames.slice(1)])).not.toBe(base);
  });
});
