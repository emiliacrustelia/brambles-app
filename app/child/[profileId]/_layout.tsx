// Child area. The ThemeProvider for this profile arrives in step 03c (§9).
import { Stack } from 'expo-router';

export default function ChildLayout() {
  return <Stack screenOptions={{ headerShown: true }} />;
}
