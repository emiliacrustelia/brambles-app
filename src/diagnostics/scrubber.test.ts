import { assert as assertProperty, constantFrom, oneof, property, string } from 'fast-check';
import { typedFingerprint, untypedFingerprint } from './fingerprint';
import { routeTemplate, scrubBuild, scrubDevice, scrubEvent, scrubStack } from './scrubber';
import { MAX_FRAMES, parseUtcMinute, utcMinute } from './schema';

/** Marker strings a child's data could contain: bidi, zero-width, emoji, names. */
export const MARKERS = ['Zo‮ë​', 'Ada⁦Lovelace', '🦊Fox🦊', 'Marker-Nick-77', 'ans=12345'];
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
    const r = scrubEvent({ code: 'DB_WRITE_FULL', severity: 'error', now: NOW, typed: true, site: 'attempts', stack: 'at f (index.bundle:1:2)' });
    expect(r.event.frames).toEqual([]);
    expect(r.event.fingerprint).toBe(typedFingerprint('io', 'DB_WRITE_FULL', 'attempts'));
    expect(r.event.context.site).toBe('attempts');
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
    const other = scrubEvent({ code: 'JS_UNCAUGHT', severity: 'fatal', now: NOW, errorClass: 'TypeError', stack: stack.replace('f7', 'z7') });
    expect(other.event.fingerprint).toBe(r.event.fingerprint);
    expect(r.dropped).toBe(1); // the "TypeError: boom" header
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
      'handler@index.android.bundle:10:20',
      'run@index.bundle:3:4',
      'native@index.android.bundle:1:2345',
      'anonymous@index.bundle:5:6',
    ]);
    expect(dropped).toBeGreaterThanOrEqual(5);
    expect(JSON.stringify(frames)).not.toContain(marker);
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

describe('property: no marker survives the scrubber', () => {
  it('never stores free text, whatever the input', () => {
    const text = oneof(constantFrom(...MARKERS), string({ unit: 'grapheme' }));
    assertProperty(
      property(text, text, text, (a, b, c) => {
        const marked = `${a}${MARKERS[3]}`;
        const { event } = scrubEvent({
          code: 'JS_UNCAUGHT',
          severity: 'error',
          now: NOW,
          errorClass: marked,
          stack: `Error: ${marked}\n    at ${marked} (/x/${b}/index.bundle:1:2)\n    at f (${c}:1:2)\n${marked}`,
          route: `/child/${marked}/results/${b}`,
          context: { source: marked, site: marked, permission: marked, other: marked },
          message: marked,
          nickname: marked,
        });
        const json = JSON.stringify(event);
        for (const m of [...MARKERS, MARKERS[3]]) expect(json).not.toContain(m);
        expect(json).not.toContain(marked);
      }),
      { numRuns: 200 },
    );
  });
});
