// Keeps the `engine` Jest project running until the first engine module lands (step 03a).
// Delete this file once src/engine has real modules and tests.
describe('engine project', () => {
  it('runs in a plain Node environment (no DOM, no React Native globals)', () => {
    const g = globalThis as { window?: unknown; nativeFabricUIManager?: unknown };
    expect(g.window).toBeUndefined();
    expect(g.nativeFabricUIManager).toBeUndefined();
  });
});
