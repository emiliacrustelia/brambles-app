import { assert as assertProperty, constantFrom, oneof, property, string, stringMatching } from 'fast-check';
import { MARKERS } from '../../test/diagnostics/markers';
import { typedFingerprint, untypedFingerprint } from './fingerprint';
import { isValidFrame, isValidRoute, routeTemplate, scrubBuild, scrubDevice, scrubEvent, scrubStack } from './scrubber';
import { MAX_FRAMES, parseUtcMinute, utcMinute } from './schema';

const NOW = Date.UTC(2026, 11, 11, 10, 5, 42);

describe('scrubEvent', () => {
  it('truncates time to the UTC minute', () => {
    const { event } = scrubEvent({ code: 'JS_UNCAUGHT', severity: 'fatal', now: NOW });
    expect(event.firstSeen).toBe('2026-12-11T10:05Z');
    expect(parseUtcMinute(utcMinute(NOW))).toBe(Date.UTC(2026, 11, 11, 10, 5));
  });

  it('drops free text, extra keys and unknown context, and counts them', () => {
    const r = scrubEvent({
      code: 'JS_UNCAUGHT',
      severity: 'error',
      now: NOW,
      message: `Nickname ${MARKERS[0]} failed`,
      nickname: MARKERS[1],
      deviceName: "Ada's iPhone",
      context: { fatal: true, deviceName: "Ada's iPhone", source: MARKERS[2] },
    });
    expect(r.dropped).toBe(5);
    expect(r.event.context).toEqual({ fatal: 'true', errorClass: 'Other' });
    expect(JSON.stringify(r.event)).not.toContain('iPhone');
  });

  it('replaces an invalid code with ASSERTION_FAILED and counts it', () => {
    const r = scrubEvent({ code: 'my nickname', severity: 'bad', now: NOW });
    expect(r.event.code).toBe('ASSERTION_FAILED');
    expect(r.event.severity).toBe('error');
    expect(r.dropped).toBe(2);
  });

  it('typed errors keep code and site only, no frames', () => {
    const r = scrubEvent({ code: 'DB_WRITE_FULL', severity: 'error', now: NOW, typed: true, site: 'storage', stack: 'at f (index.bundle:1:2)' });
    expect(r.event.frames).toEqual([]);
    expect(r.event.fingerprint).toBe(typedFingerprint('io', 'DB_WRITE_FULL', 'storage'));
    expect(r.event.context.site).toBe('storage');
    expect(r.dropped).toBe(1);
  });

  it('warning reasons are kind input', () => {
    expect(scrubEvent({ code: 'RESTORE_BAD_FORMAT', severity: 'warning', now: NOW, typed: true, site: 'restore' }).event.kind).toBe('input');
  });

  it('untyped errors fingerprint on class and the top 5 frames', () => {
    const stack = ['TypeError: boom', ...Array.from({ length: 8 }, (_, i) => `    at f${i} (index.android.bundle:${i + 1}:9)`)].join('\n');
    const r = scrubEvent({ code: 'JS_UNCAUGHT', severity: 'fatal', now: NOW, errorClass: 'TypeError', stack });
    expect(r.event.fingerprint).toBe(untypedFingerprint('js', 'TypeError', r.event.frames));
    // The sixth frame onwards does not change the fingerprint.
    const other = scrubEvent({ code: 'JS_UNCAUGHT', severity: 'fatal', now: NOW, errorClass: 'TypeError', stack: stack.replace('index.android.bundle:8:9', 'index.android.bundle:80:9') });
    expect(other.event.fingerprint).toBe(r.event.fingerprint);
    expect(r.dropped).toBe(1); // the "TypeError: boom" header
  });
});

describe('scrubStack header', () => {
  it('stores no frame from the message, even one that looks like a frame', () => {
    const error = new Error('answer was\n at x (index.bundle:4817263:56)');
    const stack = `${String(error)}\n    at real (index.bundle:10:20)`;
    expect(scrubStack(stack, String(error)).frames).toEqual(['index.bundle:10:20']);
    const r = scrubEvent({ code: 'JS_UNCAUGHT', severity: 'error', now: NOW, stack, header: String(error) });
    expect(r.event.frames).toEqual(['index.bundle:10:20']);
    expect(JSON.stringify(r.event)).not.toContain('4817263');
  });

  it('without a header the first non-frame line is still dropped', () => {
    expect(scrubStack('Error: x\n    at a (index.bundle:1:2)').frames).toEqual(['index.bundle:1:2']);
  });
});

describe('scrubStack', () => {
  it('keeps bundle-relative frames and strips directories and URIs, counting them', () => {
    const marker = MARKERS[0];
    const stack = [
      `Error: ${marker}`,
      `    at handler (/data/user/0/com.example/${marker}/index.android.bundle:10:20)`,
      `    at run (http://192.168.1.4:8081/index.bundle?platform=ios&dev=true:3:4)`,
      `    at native (address at index.android.bundle:1:2345)`,
      `    at secret (/Users/${marker}/notes.txt:1:2)`,
      `    at ${marker} (index.bundle:5:6)`,
      `run@main.jsbundle:7:8`,
    ].join('\n');
    const { frames, dropped } = scrubStack(stack);
    expect(frames).toEqual([
      'index.android.bundle:10:20',
      'index.bundle:3:4',
      'index.android.bundle:1:2345',
      'index.bundle:5:6',
      'main.jsbundle:7:8',
    ]);
    expect(dropped).toBeGreaterThanOrEqual(4);
    expect(JSON.stringify(frames)).not.toContain(marker);
  });

  it('keeps no function names, header lines or unlisted file names', () => {
    const stack = [
      'Error: Sam failed\n    at Sam (index.bundle:1:2)',
      '    at Sam Jones (index.bundle:3:4)',
      '    at ok (Sam.js:5:6)',
      '    at ok (sam.bundle:7:8)',
      '    at ok (index.bundle.hbc:9:9)',
      '    at ok (index.bundle:11:12)',
    ].join('\n');
    const { frames } = scrubStack(stack);
    expect(frames).toEqual(['index.bundle:1:2', 'index.bundle:3:4', 'index.bundle:11:12']);
    expect(JSON.stringify(frames)).not.toMatch(/Sam|sam|Jones/);
  });

  it('caps frames at 20', () => {
    const stack = Array.from({ length: 30 }, (_, i) => `at f (index.bundle:${i + 1}:1)`).join('\n');
    expect(scrubStack(stack).frames).toHaveLength(MAX_FRAMES);
  });

  it('handles non-string stacks', () => {
    expect(scrubStack(undefined)).toEqual({ frames: [], dropped: 0 });
    expect(scrubStack({ x: 1 })).toEqual({ frames: [], dropped: 1 });
  });
});

describe('routeTemplate', () => {
  it('strips parameters, queries and unknown segments', () => {
    expect(routeTemplate('/child/12/results?x=1').template).toBe('/child/[param]/results');
    expect(routeTemplate('/child/[profileId]/results').template).toBe('/child/[profileId]/results');
    expect(routeTemplate('/parent/(tabs)/settings').template).toBe('/parent/settings');
    expect(routeTemplate(`/child/${MARKERS[1]}`).template).toBe('/child/[param]');
    expect(routeTemplate(undefined)).toEqual({ template: null, dropped: 0 });
    // Only the real dynamic segments survive; an invented [Sam] does not.
    expect(routeTemplate('/child/[Sam]/results').template).toBe('/child/[param]/results');
    expect(routeTemplate('/child/Sam/sam').template).toBe('/child/[param]/[param]');
  });

  it('isValidRoute and isValidFrame accept only clean values', () => {
    expect(isValidRoute('/child/[profileId]/results')).toBe(true);
    expect(isValidRoute('/child/Sam')).toBe(false);
    expect(isValidFrame('index.bundle:1:2')).toBe(true);
    expect(isValidFrame('Sam.js:1:2')).toBe(false);
    expect(isValidFrame('Sam@index.bundle:1:2')).toBe(false);
  });
});

describe('scrubBuild and scrubDevice', () => {
  it('keeps only well-formed values', () => {
    expect(scrubBuild({ environment: 'production', appVersion: '0.3.0', buildNumber: '12', gitSha: 'abc1234', easBuildId: 'not a build id!' })).toMatchObject({
      appVersion: '0.3.0',
      gitSha: 'abc1234',
      easBuildId: null,
    });
    expect(scrubBuild({ environment: 'x', appVersion: MARKERS[0] }).appVersion).toBe('0.0.0');
  });

  it('reduces the device to platform, major.minor and a class', () => {
    expect(scrubDevice({ platform: 'ios', osVersion: '18.2.1 (22C161)', formFactor: 'phone', ramBytes: 4 * 1024 ** 3 })).toEqual({
      platform: 'ios',
      osVersion: '18.2',
      deviceClass: { formFactor: 'phone', ramBucket: '3to6gb' },
    });
    expect(scrubDevice({ platform: "Ada's phone" })).toEqual({
      platform: 'other',
      osVersion: null,
      deviceClass: { formFactor: 'other', ramBucket: 'unknown' },
    });
  });
});

describe('context allowlist', () => {
  it('stores only closed vocabularies for every key', () => {
    for (const m of MARKERS) {
      const context = Object.fromEntries(['fatal', 'site', 'source', 'errorClass', 'reason', 'mismatch', 'permission', 'other'].map((k) => [k, m]));
      const r = scrubEvent({ code: 'JS_UNCAUGHT', severity: 'error', now: NOW, site: m, context });
      expect(JSON.stringify(r.event)).not.toContain(m);
      expect(r.event.context).toEqual({ errorClass: 'Other' });
    }
  });

  it('accepts the A38 vocabulary for permission and the site list', () => {
    const r = scrubEvent({
      code: 'PERM_DRIFT', severity: 'error', now: NOW, typed: true, site: 'drift',
      context: { permission: 'android.permission.CAMERA' },
    });
    expect(r.event.context).toEqual({ permission: 'android.permission.CAMERA', site: 'drift' });
    for (const ok of ['NSCameraUsageDescription', 'UIBackgroundModes', 'com.example.mathfacts.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION']) {
      expect(scrubEvent({ code: 'PERM_DRIFT', severity: 'error', now: NOW, typed: true, site: 'drift', context: { permission: ok } }).event.context.permission).toBe(ok);
    }
  });

  it('typed events that differ by permission or mismatch field get different fingerprints', () => {
    const f = (permission: string) =>
      scrubEvent({ code: 'PERM_DRIFT', severity: 'error', now: NOW, typed: true, site: 'drift', context: { permission } }).event.fingerprint;
    expect(f('android.permission.CAMERA')).not.toBe(f('android.permission.RECORD_AUDIO'));
    const g = (mismatch: string) =>
      scrubEvent({ code: 'PROVENANCE_MISMATCH', severity: 'error', now: NOW, typed: true, site: 'provenance', context: { mismatch } }).event.fingerprint;
    expect(g('gitSha')).not.toBe(g('bundleId'));
  });
});

describe('property: no marker survives the scrubber', () => {
  it('never stores free text, whatever the input', () => {
    // Long lowercase words would pass a loosened `site` or `permission` pattern, and cannot occur in JSON by chance.
    const text = oneof(constantFrom(...MARKERS), string({ unit: 'grapheme' }), stringMatching(/^[a-z][a-z0-9]{11,20}$/));
    assertProperty(
      property(text, text, text, (a, b, c) => {
        const marked = a;
        const { event } = scrubEvent({
          code: 'JS_UNCAUGHT',
          severity: 'error',
          now: NOW,
          errorClass: marked,
          stack: `Error: ${marked}\n    at ${marked} (/x/${b}/index.bundle:1:2)\n    at f (${c}:1:2)\n    at ${marked} (${marked}.js:1:2)\n${marked}`,
          route: `/child/${marked}/results/${b}`,
          context: { source: marked, site: marked, permission: marked, reason: marked, mismatch: marked, fatal: marked, errorClass: marked, other: marked },
          message: marked,
          nickname: marked,
        });
        const json = JSON.stringify(event);
        for (const m of MARKERS) expect(json).not.toContain(m);
        if (marked.length >= 6) expect(json).not.toContain(marked);
      }),
      { numRuns: 200 },
    );
  });
});
