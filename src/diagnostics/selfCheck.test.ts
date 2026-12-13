import { detectDevInProd, type Expected, type JsFlags, type Provenance } from './selfCheck';

const clean: JsFlags = { expectProduction: true, expectStoreBuild: true, isDev: false, e2eFlag: false, devClientPresent: false, expoUpdatesPresent: false };
const prov: Provenance = { bundleId: 'com.example.mathfacts', gitSha: 'abc1234', buildNumber: '7', easBuildId: 'build-1234', debuggable: false, embeddedProvision: false };
const expected: Expected = { bundleId: 'com.example.mathfacts', buildNumber: '7', gitSha: 'abc1234', easBuildId: 'build-1234' };

const codes = (f: JsFlags, p: Provenance | null, e: Expected = expected) => detectDevInProd(f, p, e).map((x) => x.code);

describe('dev-in-production detectors', () => {
  it('stay silent on a clean production build', () => {
    expect(codes(clean, prov)).toEqual([]);
    expect(codes(clean, null)).toEqual([]);
  });

  it('fire on each JS-side fixture', () => {
    expect(codes({ ...clean, isDev: true }, null)).toEqual(['DEV_FLAG_IN_PROD']);
    expect(codes({ ...clean, e2eFlag: true }, null)).toEqual(['E2E_FLAG_IN_PROD']);
    expect(codes({ ...clean, devClientPresent: true }, null)).toEqual(['DEV_CLIENT_IN_PROD']);
    expect(codes({ ...clean, expoUpdatesPresent: true }, null)).toEqual(['EXPO_UPDATES_IN_PROD']);
  });

  it('fire on provenance fixtures', () => {
    expect(codes(clean, { ...prov, debuggable: true })).toEqual(['DEBUGGABLE_IN_PROD']);
    expect(detectDevInProd(clean, { ...prov, embeddedProvision: true }, expected)).toEqual([
      { code: 'PROVENANCE_MISMATCH', context: { mismatch: 'embeddedProvision' } },
    ]);
    const mism = detectDevInProd(clean, { ...prov, bundleId: 'x.y', buildNumber: '8', gitSha: 'def5678', easBuildId: 'build-9999' }, expected);
    expect(mism.map((m) => m.context?.mismatch)).toEqual(['bundleId', 'buildNumber', 'gitSha', 'easBuildId']);
  });

  it('skip a comparison when either side is unknown', () => {
    expect(codes(clean, { ...prov, gitSha: null })).toEqual([]);
    expect(codes(clean, prov, { ...expected, gitSha: null })).toEqual([]);
  });

  it('an internal (ad hoc) preview build may carry embedded.mobileprovision; only store builds are checked', () => {
    const preview: JsFlags = { ...clean, expectStoreBuild: false };
    expect(codes(preview, { ...prov, embeddedProvision: true })).toEqual([]);
    expect(codes(preview, { ...prov, debuggable: true })).toEqual(['DEBUGGABLE_IN_PROD']);
  });

  it('stay silent in development and E2E builds, whatever is set', () => {
    const dev: JsFlags = { expectProduction: false, expectStoreBuild: false, isDev: true, e2eFlag: true, devClientPresent: true, expoUpdatesPresent: true };
    expect(codes(dev, { ...prov, debuggable: true, embeddedProvision: true, bundleId: 'other' })).toEqual([]);
  });
});
