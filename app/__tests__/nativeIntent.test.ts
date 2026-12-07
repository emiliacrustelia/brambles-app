import { redirectSystemPath } from '../+native-intent';

const g = globalThis as unknown as { __DEV__: boolean };

describe('native intent (A40)', () => {
  const original = g.__DEV__;
  afterEach(() => {
    g.__DEV__ = original;
  });

  it.each(['/parent', '/parent/settings', '/gate?returnTo=/parent', '/play/1', 'mathfacts://parent/data', '//x'])(
    'production rewrites %s to /',
    (path) => {
      g.__DEV__ = false;
      expect(redirectSystemPath({ path, initial: true })).toBe('/');
      expect(redirectSystemPath({ path, initial: false })).toBe('/');
    },
  );

  it('development passes the path through for the dev client', () => {
    g.__DEV__ = true;
    expect(redirectSystemPath({ path: '/parent', initial: false })).toBe('/parent');
  });
});
