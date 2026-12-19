import '@/global.css';

import * as Sentry from '@sentry/react-native';

import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useColorScheme, View } from 'react-native';

import { SyncBootstrap } from '@/components/sync-bootstrap';
import { AuthProvider } from '@/context/AuthContext';
import { usePalette } from '@/hooks/usePalette';
import { loadThemeMode } from '@/hooks/useThemeMode';
import { useTrashCleanup } from '@/hooks/useTrashCleanup';
import { crashReporting } from '@/utils/monitoring';

SplashScreen.preventAutoHideAsync();

function RootLayout() {
  const colorScheme = useColorScheme();
  const colors = usePalette();
  const splashHidden = useRef(false);
  useTrashCleanup();

  const hideSplash = useCallback(() => {
    if (splashHidden.current) return;
    splashHidden.current = true;
    void SplashScreen.hideAsync().catch((error) => {
      splashHidden.current = false;
      console.error('Failed to hide the native splash screen:', error);
    });
  }, []);

  // The colour behind every screen. Without it the phone's own window shows through for a
  // frame while a screen slides, which is a white flash in the middle of going back.
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.page);
  }, [colors.page]);
  const navigationTheme = useMemo(() => {
    const base = colorScheme === 'dark' ? DarkTheme : DefaultTheme;
    return { ...base, colors: { ...base.colors, background: colors.page, card: colors.card } };
  }, [colorScheme, colors.page, colors.card]);

  useEffect(() => {
    void loadThemeMode();
  }, []);
  return (
    <AuthProvider>
      <SyncBootstrap />
      <ThemeProvider value={navigationTheme}>
        <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
        {/* The tabs are one screen of this stack; every other screen is pushed on top of them.
            Sliding in from the right means "one level deeper", and going back reverses it. */}
        <View onLayout={hideSplash} style={{ flex: 1, backgroundColor: colors.page }}>
          <Stack
            screenOptions={{
              headerShown: false,
              animation: 'slide_from_right',
              contentStyle: { backgroundColor: colors.page },
            }}
          >
            {/* The tabs are the base of the stack, so they have nothing to slide in from */}
            <Stack.Screen name="(tabs)" options={{ animation: 'none' }} />
            {/* A task that interrupts what you were doing: rises from the bottom */}
            <Stack.Screen name="item/create" options={{ animation: 'slide_from_bottom' }} />
            {/* A full-screen takeover, not a deeper level */}
            <Stack.Screen name="graph" options={{ animation: 'fade' }} />
          </Stack>
        </View>
      </ThemeProvider>
    </AuthProvider>
  );
}

export default crashReporting ? Sentry.wrap(RootLayout) : RootLayout;
