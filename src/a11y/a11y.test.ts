import { AccessibilityInfo, Platform } from 'react-native';
import { en } from '@/i18n/en';
import { announce } from './announce';
import { minuteCrossed } from './minutes';
import { spokenProblem } from './speech';

describe('spokenProblem (§3.3)', () => {
  it('reads operators as words', () => {
    expect(spokenProblem('sub', 21, 9)).toBe('21 minus 9');
    expect(spokenProblem('div', 56, 8)).toBe('56 divided by 8');
    expect(spokenProblem('mul', 7, 8)).toBe('7 times 8');
    expect(spokenProblem('add', 12, 9)).toBe('12 plus 9');
  });
});

describe('announce', () => {
  const original = Platform.OS;
  afterEach(() => {
    Platform.OS = original;
  });
  it('announces through AccessibilityInfo and ignores empty text (Android)', () => {
    Platform.OS = 'android';
    const spy = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    announce('');
    expect(spy).not.toHaveBeenCalled();
    announce('7 times 8');
    expect(spy).toHaveBeenCalledWith('7 times 8');
    spy.mockRestore();
  });
  it('queues the announcement on iOS so speech in progress is not cut off', () => {
    Platform.OS = 'ios';
    const queued = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => undefined);
    announce('7 times 8');
    expect(queued).toHaveBeenCalledWith('7 times 8', { queue: true });
    queued.mockRestore();
  });
});

describe('minuteCrossed', () => {
  it('fires when the readout reaches a whole minute going down, not at the start, the end or between', () => {
    expect(minuteCrossed(300_000, 299_800)).toBeNull(); // still 5:00
    expect(minuteCrossed(241_000, 240_000)).toBe(4); // 4:01 -> 4:00
    expect(minuteCrossed(239_900, 239_500)).toBeNull(); // 4:00 -> 4:00
    expect(minuteCrossed(240_800, 239_800)).toBe(4);
    expect(minuteCrossed(61_000, 60_000)).toBe(1);
    expect(minuteCrossed(59_000, 58_000)).toBeNull();
    expect(minuteCrossed(1_000, 0)).toBeNull();
  });
  it('announces a skipped mark once and ignores a rising value', () => {
    expect(minuteCrossed(130_000, 50_000)).toBe(2);
    expect(minuteCrossed(50_000, 130_000)).toBeNull();
  });
  it('has singular and plural wording', () => {
    expect(en.a11y.minutesLeft(1)).toBe('1 minute left');
    expect(en.a11y.minutesLeft(4)).toBe('4 minutes left');
  });
});
