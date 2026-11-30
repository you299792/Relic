import { useEffect } from 'react';
import { AppState } from 'react-native';
import { purgeExpired } from '../services/trash';

/** Clears expired deletions when the app starts and whenever it comes back to the front. */
export function useTrashCleanup() {
  useEffect(() => {
    purgeExpired();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') purgeExpired();
    });
    return () => subscription.remove();
  }, []);
}
