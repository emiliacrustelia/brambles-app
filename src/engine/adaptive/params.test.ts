// The §4.3 / §4.5 default table, pinned: a change here changes the selector's defaults and must
// bump RULES_VERSION (§4.6, A29), so this test fails loudly first.
import { RULES_VERSION } from '../game/types';
import { ADAPTIVE_PARAMS as P, BUCKETS, DAY_MS } from './params';

describe('adaptive parameters (§4.3 "Default parameters", §4.5)', () => {
  it('match the plan exactly at RULES_VERSION 2', () => {
    // 2: paused introduction and the real-introduction coverage floor (developer decision 2026-12-13)
    expect(RULES_VERSION).toBe(2);
    expect([P.lambda, P.alpha0, P.wE, P.wT, P.hardBelow]).toEqual([0.8, 1, 0.6, 0.4, 0.7]);
    expect([P.validFloorMs, P.madK, P.madScale, P.madFloor, P.fullSlowness]).toEqual([400, 3, 1.4826, 0.1, 3]);
    expect([P.keystrokeDefaultMs, P.keystrokeMinMs, P.keystrokeMaxMs, P.paceDefaultMs, P.baselineMin]).toEqual([350, 150, 1000, 3000, 20]);
    expect([P.repeatWindow, P.twinGap, P.retryAfter, P.maxRetriesPerFact]).toEqual([5, 2, 6, 2]);
    expect([P.confidenceAfterMisses, P.confidenceRun, P.warmupStart, P.warmupAfterResume]).toEqual([2, 3, 3, 1]);
    expect(P.rehearsalAfter).toEqual([6, 13]);
    expect([P.mMin, P.mMax, P.mDown, P.mUp, P.mDrift]).toEqual([0.25, 2, 0.8, 1.25, 0.1]);
    expect(P.reviewDays).toEqual([1, 2, 4, 8, 16]);
    expect([P.coverageMinNew, P.coverageFromSeq, P.knownMinShare]).toEqual([2, 15, 0.2]);
    expect(P.pausedIntroWindow).toBe(5);
    expect(P.knownFloorWindow).toBe(10);
    expect(P.tierPrior).toEqual([0.9, 0.85, 0.75, 0.65, 0.55]);
    expect(P.levels.gentle).toEqual({
      target: 0.85,
      band: [0.8, 0.9],
      shares: { struggling: 0.2, learning: 0.25, known: 0.45, new: 0.1 },
      hardCap: 2,
    });
    expect(P.levels.strong).toEqual({
      target: 0.8,
      band: [0.75, 0.85],
      shares: { struggling: 0.3, learning: 0.25, known: 0.35, new: 0.1 },
      hardCap: 3,
    });
    expect(BUCKETS).toEqual(['struggling', 'learning', 'known', 'new']);
    expect(DAY_MS).toBe(86_400_000);
  });

  it('every level mix sums to 1', () => {
    for (const lv of Object.values(P.levels)) {
      const sum = Object.values(lv.shares).reduce((a, b) => a + b, 0);
      expect(sum).toBeCloseTo(1, 12);
    }
  });
});
