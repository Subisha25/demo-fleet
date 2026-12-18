import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import { PublicAuthProvider } from '@/context/PublicAuthContext';
import { CompanyAuthProvider } from '@/context/CompanyAuthContext';
import { BookingProvider } from '@/context/BookingContext';
import { THEME } from '@/constants/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  useEffect(() => {
    const timer = setTimeout(() => {
      SplashScreen.hideAsync().catch(() => {});
    }, 200);
    return () => clearTimeout(timer);
  }, []);

  return (
    <SafeAreaProvider>
      <PublicAuthProvider>
        <CompanyAuthProvider>
          <BookingProvider>
            <StatusBar style="light" />
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: THEME.colors.background },
              }}
            >
              <Stack.Screen name="index" options={{ headerShown: false }} />
              <Stack.Screen name="(auth)" options={{ headerShown: false }} />
              <Stack.Screen name="public" options={{ headerShown: false }} />
              <Stack.Screen name="public-flow" options={{ headerShown: false }} />
              <Stack.Screen name="company" options={{ headerShown: false }} />
              <Stack.Screen name="+not-found" options={{ title: 'Not Found' }} />
            </Stack>
          </BookingProvider>
        </CompanyAuthProvider>
      </PublicAuthProvider>
    </SafeAreaProvider>
  );
}
