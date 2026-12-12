// Polite screen-reader announcements (PLAN §10.1). One entry point, so tests can spy on it and no
// screen calls the platform API directly. Empty text is ignored. On iOS the announcement is queued
// so it does not cut off speech that is already playing; Android has no queue option.
import { AccessibilityInfo, Platform } from 'react-native';

export function announce(text: string): void {
  if (text === '') return;
  if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
  else AccessibilityInfo.announceForAccessibility(text);
}
