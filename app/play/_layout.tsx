// Full-screen play stack, gestures off (§6.3). Keep-awake during countdown and play arrives
// with the play loop (step 04, human review).
import { Stack } from 'expo-router';

export default function PlayLayout() {
  return <Stack screenOptions={{ headerShown: false, gestureEnabled: false }} />;
}
