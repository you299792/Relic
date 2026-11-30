import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = '@relic_recent_searches_v1';
const MAX_RECENT = 6;

/** The user's latest searches, newest first. Only the Search screen uses this. */
export function useRecentSearches() {
  const [recent, setRecent] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (!mounted) return;
        if (stored) setRecent(JSON.parse(stored));
        setLoaded(true);
      })
      .catch((err) => console.error('Failed to load recent searches:', err));
    return () => {
      mounted = false;
    };
  }, []);

  // Saved only after loading, so the stored list is never overwritten by the empty one
  useEffect(() => {
    if (!loaded) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(recent)).catch((err) =>
      console.error('Failed to save recent searches:', err)
    );
  }, [recent, loaded]);

  const addRecent = useCallback((query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setRecent((current) =>
      [trimmed, ...current.filter((q) => q.toLowerCase() !== trimmed.toLowerCase())].slice(
        0,
        MAX_RECENT
      )
    );
  }, []);

  const clearRecent = useCallback(() => setRecent([]), []);

  return { recent, addRecent, clearRecent };
}
