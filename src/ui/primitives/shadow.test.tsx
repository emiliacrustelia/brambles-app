// Android 7-8 shadow fallback (PLAN §9.4).
import { render, screen } from '@testing-library/react-native';
import { themes } from '@/theme/themes';
import { OffsetShadow, needsOffsetShadow, shadowStyle, supportsBoxShadow } from './shadow';

describe('supportsBoxShadow', () => {
  it('fails only on Android below API 28', () => {
    expect(supportsBoxShadow('android', 24)).toBe(false);
    expect(supportsBoxShadow('android', 27)).toBe(false);
    expect(supportsBoxShadow('android', 28)).toBe(true);
    expect(supportsBoxShadow('android', '26')).toBe(false);
    expect(supportsBoxShadow('ios', '17.0')).toBe(true);
  });
});

describe('shadowStyle and the offset View', () => {
  const flat = themes.sunnySquares.shadows.raised;
  const soft = themes.cairn.shadows.raised;

  it('uses boxShadow where it works and elevation where it does not', () => {
    expect(shadowStyle(soft, true)).toEqual({ boxShadow: soft.boxShadow });
    expect(shadowStyle(soft, false)).toEqual({ elevation: soft.elevation });
    expect(shadowStyle(themes.squaredPaper.shadows.raised, true)).toEqual({});
  });

  it('draws a flat offset shadow as a View only when boxShadow fails', async () => {
    expect(needsOffsetShadow(flat, true)).toBe(false);
    expect(needsOffsetShadow(flat, false)).toBe(true);
    expect(needsOffsetShadow(soft, false)).toBe(false);
    await render(<OffsetShadow token={flat} radius={{ borderRadius: 16 }} supported={false} />);
    expect(screen.getByTestId('offset-shadow')).toBeTruthy();
    await render(<OffsetShadow token={flat} radius={{ borderRadius: 16 }} supported />);
    expect(screen.queryByTestId('offset-shadow')).toBeNull();
  });
});
