import '@/global.css';

import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { SyncBootstrap } from '@/components/sync-bootstrap';
import { AuthProvider } from '@/context/AuthContext';
import { loadThemeMode } from '@/hooks/useThemeMode';
import { useTrashCleanup } from '@/hooks/useTrashCleanup';

SplashScreen.preventAutoHideAsync();

export default function TabLayout() {
  const colorScheme = useColorScheme();
  useTrashCleanup();
  useEffect(() => {
    void loadThemeMode();
  }, []);
  return (
    <AuthProvider>
      <SyncBootstrap />
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
        <AnimatedSplashOverlay />
        <AppTabs />
      </ThemeProvider>
    </AuthProvider>
  );
}
