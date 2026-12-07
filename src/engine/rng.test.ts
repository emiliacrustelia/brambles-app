import * as fc from 'fast-check';

import { intBelow, labelHash, nextUint32, rng, seedStream, sfc32, splitmix32, uniform } from './rng';

describe('splitmix32 and sfc32', () => {
  it('splitmix32 matches the reference closure implementation', () => {
    // Reference: the widely used JS splitmix32 closure (0x9e3779b9, 0x21f0aaad, 0x735a2d97).
    function reference(a: number): () => number {
      return () => {
        a |= 0;
        a = (a + 0x9e3779b9) | 0;
        let t = a ^ (a >>> 16);
        t = Math.imul(t, 0x21f0aaad);
        t = t ^ (t >>> 15);
        t = Math.imul(t, 0x735a2d97);
        return (t ^ (t >>> 15)) >>> 0;
      };
    }
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 ** 32 - 1 }), (seed) => {
        const ref = reference(seed);
        let x = seed;
        for (let i = 0; i < 5; i++) {
          const r = splitmix32(x);
          expect(r.value).toBe(ref());
          x = r.next;
        }
      }),
    );
  });

  it('sfc32 matches the reference implementation', () => {
    // Reference sfc32 written the textbook way, mutating local variables.
    function reference(a: number, b: number, c: number, d: number, n: number): number[] {
      const out: number[] = [];
      for (let i = 0; i < n; i++) {
        a |= 0; b |= 0; c |= 0; d |= 0;
        let t = (a + b) | 0;
        a = b ^ (b >>> 9);
        b = (c + (c << 3)) | 0;
        c = (c << 21) | (c >>> 11);
        d = (d + 1) | 0;
        t = (t + d) | 0;
        c = (c + t) | 0;
        out.push(t >>> 0);
      }
      return out;
    }
    let s = { a: 0xdeadbeef, b: 0x12345678, c: 0x9abcdef0, d: 1 };
    const ours: number[] = [];
    for (let i = 0; i < 20; i++) {
      const r = sfc32(s);
      ours.push(r.value);
      s = r.state;
    }
    expect(ours).toEqual(reference(0xdeadbeef, 0x12345678, 0x9abcdef0, 1, 20));
  });

  it('never mutates its input state', () => {
    const s = Object.freeze({ a: 1, b: 2, c: 3, d: 4 });
    expect(() => sfc32(s)).not.toThrow();
    expect(s).toEqual({ a: 1, b: 2, c: 3, d: 4 });
  });
});

describe('stream seeding (§3.2, A11)', () => {
  it('the same (seed, label) gives the same state; different labels differ', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 ** 32 - 1 }), (seed) => {
        expect(seedStream(seed, 'child')).toEqual(seedStream(seed, 'child'));
        expect(seedStream(seed, 'child')).not.toEqual(seedStream(seed, 'npc'));
      }),
    );
  });

  it('state words are unsigned 32-bit integers (plain serialisable data)', () => {
    fc.assert(
      fc.property(fc.integer(), fc.constantFrom('child', 'npc'), (seed, label) => {
        const s = seedStream(seed, label as 'child' | 'npc');
        for (const w of [s.a, s.b, s.c, s.d]) {
          expect(Number.isInteger(w) && w >= 0 && w < 2 ** 32).toBe(true);
        }
        expect(JSON.parse(JSON.stringify(s))).toEqual(s);
      }),
    );
  });

  it('labelHash is FNV-1a', () => {
    expect(labelHash('')).toBe(0x811c9dc5);
    expect(labelHash('a')).toBe(0xe40c292c);
  });

  it('the Rng port exposes seed, nextUint32 and uniform', () => {
    const s = rng.seed(42, 'child');
    expect(rng.nextUint32(s)).toEqual(nextUint32(s));
    expect(rng.uniform(s)).toEqual(uniform(s));
  });
});

describe('uniform and intBelow', () => {
  it('uniform is in [0, 1) and consumes exactly one output', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 ** 32 - 1 }), (seed) => {
        const s = seedStream(seed, 'npc');
        const u = uniform(s);
        expect(u.value).toBeGreaterThanOrEqual(0);
        expect(u.value).toBeLessThan(1);
        expect(u.state).toEqual(nextUint32(s).state);
      }),
    );
  });

  it('intBelow is an integer in [0, n)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 ** 32 - 1 }), fc.integer({ min: 1, max: 1000 }), (seed, n) => {
        const r = intBelow(seedStream(seed, 'child'), n);
        expect(Number.isInteger(r.value)).toBe(true);
        expect(r.value).toBeGreaterThanOrEqual(0);
        expect(r.value).toBeLessThan(n);
      }),
    );
  });

  it('intBelow rejects n < 1 and non-integers', () => {
    const s = seedStream(1, 'child');
    expect(() => intBelow(s, 0)).toThrow(RangeError);
    expect(() => intBelow(s, 2.5)).toThrow(RangeError);
  });

  it('is roughly uniform (chi-square over 10 bins, 10 000 draws)', () => {
    let s = seedStream(7, 'child');
    const bins = new Array<number>(10).fill(0);
    for (let i = 0; i < 10000; i++) {
      const r = intBelow(s, 10);
      bins[r.value]++;
      s = r.state;
    }
    const chi = bins.reduce((acc, o) => acc + (o - 1000) ** 2 / 1000, 0);
    expect(chi).toBeLessThan(27.88); // p = 0.001, 9 degrees of freedom
  });
});
