// Root layout (PLAN §6.3, §8.2 Startup). The splash stays up while AppStartup opens and migrates
// the database, sweeps in-progress games, loads fonts, loads the gate cooldown and reads the last
// profile; a database failure shows safe mode instead of the routes.
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppStartup } from '@/features/startup/AppStartup';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="auto" />
        <AppStartup>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="gate" options={{ presentation: 'modal' }} />
            <Stack.Screen name="play" options={{ headerShown: false, gestureEnabled: false }} />
          </Stack>
        </AppStartup>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
