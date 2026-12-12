// Shadow fallback (PLAN §9.4): the designer's `boxShadow` strings need the New Architecture and
// are not reliable on Android 7-8 (API 24-27). There, a flat offset shadow is drawn with an offset
// View and a soft shadow falls back to the token's `elevation`; an inset hollow has no shadow
// fallback, so callers add a hairline border instead.
import { Platform, View, type ViewStyle } from 'react-native';
import type { ShadowToken } from '@/theme/themes';

/** Pure, so it is testable: boxShadow is trusted everywhere except Android below API 28. */
export function supportsBoxShadow(os: string, version: string | number): boolean {
  if (os !== 'android') return true;
  const api = typeof version === 'number' ? version : Number(version);
  return !Number.isFinite(api) || api >= 28;
}

export const boxShadowSupported = (): boolean => supportsBoxShadow(Platform.OS, Platform.Version);

/** Style for a soft or flat shadow token: `boxShadow` where it works, `elevation` otherwise. */
export function shadowStyle(token: ShadowToken, supported: boolean = boxShadowSupported()): ViewStyle {
  if (supported) return token.boxShadow === 'none' ? {} : { boxShadow: token.boxShadow };
  return { elevation: token.elevation };
}

/** True when a flat offset shadow (no blur) has to be drawn as a View. */
export function needsOffsetShadow(token: ShadowToken, supported: boolean = boxShadowSupported()): boolean {
  return !supported && token.shadowRadius === 0 && token.shadowOffset.height > 0 && token.shadowOpacity > 0;
}

export interface OffsetShadowProps {
  token: ShadowToken;
  /** Corner radii of the shape it sits under. */
  radius: ViewStyle;
  supported?: boolean;
}

/** Renders nothing where `boxShadow` works. Place it first inside a positioned parent. */
export function OffsetShadow({ token, radius, supported }: OffsetShadowProps) {
  if (!needsOffsetShadow(token, supported)) return null;
  return (
    <View
      pointerEvents="none"
      testID="offset-shadow"
      style={[
        { position: 'absolute', left: 0, right: 0, top: token.shadowOffset.height, bottom: -token.shadowOffset.height },
        { backgroundColor: token.shadowColor, opacity: token.shadowOpacity },
        radius,
      ]}
    />
  );
}
