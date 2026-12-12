// Full-screen play stack, gestures off (PLAN §6.3, §6.6): swipe-back never leaves a game; Android
// Back pauses (PlayScreen). Keep-awake and the frame-rate request follow the engine phase inside
// PlayScreen, because they must be released on pause (§2.5, §6.11, A32).
// Changes here need the `human-reviewed` label.
import { Stack } from 'expo-router';
export { RouteErrorBoundary as ErrorBoundary } from '@/diagnostics/RouteErrorBoundary';

export default function PlayLayout() {
  return <Stack screenOptions={{ headerShown: false, gestureEnabled: false, fullScreenGestureEnabled: false }} />;
}
