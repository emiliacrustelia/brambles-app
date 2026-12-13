// A32: the frame-rate adapter forwards to the Android module and never throws (§6.9).
import { createFrameRateAdapter, frameRateAdapter } from './frameRate';

describe('createFrameRateAdapter', () => {
  it('is a no-op without the native module (iOS, web, tests)', () => {
    const a = createFrameRateAdapter(null);
    expect(() => {
      a.requestPlayRate();
      a.release();
    }).not.toThrow();
  });

  it('forwards request and release to the module', () => {
    const native = { requestPlayRate: jest.fn(async () => undefined), release: jest.fn(async () => undefined) };
    const a = createFrameRateAdapter(native);
    a.requestPlayRate();
    a.release();
    expect(native.requestPlayRate).toHaveBeenCalledTimes(1);
    expect(native.release).toHaveBeenCalledTimes(1);
  });

  it('swallows a rejecting or throwing module', async () => {
    const native = {
      requestPlayRate: jest.fn(() => Promise.reject(new Error('refused'))),
      release: jest.fn(() => {
        throw new Error('gone');
      }),
    };
    const a = createFrameRateAdapter(native);
    expect(() => a.requestPlayRate()).not.toThrow();
    expect(() => a.release()).not.toThrow();
    await Promise.resolve();
  });

  it('the app adapter loads without the native module in tests', () => {
    expect(() => {
      frameRateAdapter.requestPlayRate();
      frameRateAdapter.release();
    }).not.toThrow();
  });
});
