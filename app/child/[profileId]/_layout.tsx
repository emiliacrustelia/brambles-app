// Child area. 03c's ThemeProvider for this profile wraps the Stack at merge (§9.4); until then
// the placeholder theme (Sunny Squares) applies everywhere.
import { Stack } from 'expo-router';

export default function ChildLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
