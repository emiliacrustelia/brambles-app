// Polite screen-reader announcements (PLAN §10.1). One entry point, so tests can spy on it and no
// screen calls the platform API directly. Empty text is ignored.
import { AccessibilityInfo } from 'react-native';

export function announce(text: string): void {
  if (text === '') return;
  AccessibilityInfo.announceForAccessibility(text);
}
