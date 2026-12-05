import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { colorScheme } from 'nativewind';

export type ThemeMode = 'system' | 'light' | 'dark';

const STORAGE_KEY = '@relic_theme_mode_v1';
const MODES: ThemeMode[] = ['system', 'light', 'dark'];

let current: ThemeMode = 'system';
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function applyMode(mode: ThemeMode) {
  current = mode;
  colorScheme.set(mode);
  listeners.forEach((listener) => listener());
}

/** Reads the saved choice and applies it. Call once when the app starts. */
export async function loadThemeMode() {
  try {
    const stored = await AsyncStorage.getItem(STORAGE_KEY);
    if (stored && (MODES as string[]).includes(stored)) applyMode(stored as ThemeMode);
  } catch (err) {
    console.error('Failed to load the theme setting:', err);
  }
}

/** Switches the whole app to light, dark, or the phone's own setting, and remembers it. */
export async function setThemeMode(mode: ThemeMode) {
  applyMode(mode);
  try {
    await AsyncStorage.setItem(STORAGE_KEY, mode);
  } catch (err) {
    console.error('Failed to save the theme setting:', err);
  }
}

/** The chosen theme mode and a function to change it. */
export function useThemeMode() {
  const mode = useSyncExternalStore(subscribe, () => current);
  return { mode, setMode: setThemeMode };
}
